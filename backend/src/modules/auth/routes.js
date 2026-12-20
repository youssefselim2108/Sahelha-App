const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { User, Technician } = require('../../models');
const { HttpError, wrap } = require('../../errors');
const { sign, guard } = require('../../guard');
const C = require('../../config');

const pub = (u) => ({ id: u._id, name: u.name, phone: u.phone, role: u.role, area: u.area });

// POST /api/auth/register {name, phone, password, role, area?, technician?: {trades, skills, years, areas, lat, lng, radiusKm, diagnosticFee}}
router.post('/register', wrap(async (req, res) => {
  const { name, phone, password, role = 'customer', area, technician: t } = req.body || {};
  if (!['customer', 'technician'].includes(role)) throw new HttpError(400, 'role must be customer or technician'); // admins are created by the platform
  if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'password must be at least 8 characters');
  if (await User.exists({ phone })) throw new HttpError(409, 'This number already has an account');
  if (role === 'technician' && !(t && Array.isArray(t.trades) && Number.isFinite(t.lat) && Number.isFinite(t.lng))) {
    throw new HttpError(400, 'technician needs trades, lat and lng');
  }

  const user = new User({ name, phone, role, area: typeof area === 'string' ? area : undefined, passwordHash: await bcrypt.hash(password, 10) });
  await user.validate().catch((e) => { throw new HttpError(400, e.message); });
  if (role === 'technician') {
    const tech = new Technician({ user: user._id, name, trades: t.trades.filter((x) => C.CATEGORIES.includes(x)), years: t.years,
      skills: Array.isArray(t.skills) ? t.skills.filter((s) => typeof s === 'string' && s.trim()) : [],
      areas: Array.isArray(t.areas) ? t.areas.filter((a) => typeof a === 'string').slice(0, 10) : [],
      base: { lat: t.lat, lng: t.lng }, radiusKm: t.radiusKm, diagnosticFee: t.diagnosticFee }); // verified stays false (FR-VER)
    await tech.validate().catch((e) => { throw new HttpError(400, e.message); });
    await user.save();
    await tech.save();
  } else {
    await user.save();
  }
  res.status(201).json({ token: sign(user), user: pub(user) });
}));

// POST /api/auth/login {phone, password}
router.post('/login', wrap(async (req, res) => {
  const { phone, password } = req.body || {};
  const user = await User.findOne({ phone: String(phone || '') });
  if (!user || !(await bcrypt.compare(String(password || ''), user.passwordHash))) throw new HttpError(401, 'Wrong number or password');
  res.json({ token: sign(user), user: pub(user) });
}));

router.get('/me', guard(), wrap(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new HttpError(404, 'Account not found');
  res.json({ user: pub(user) });
}));

module.exports = router;
