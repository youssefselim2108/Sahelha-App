const router = require('express').Router();
const { Technician, User } = require('../../models');
const { HttpError, wrap } = require('../../errors');
const { guard } = require('../../guard');
const { notify } = require('../notifications/service');
const { list } = require('../bookings/service');

router.use(guard('admin'));

// FR-VER: the verification queue and the approve / reject decision
router.get('/technicians', wrap(async (req, res) => {
  const rows = await Technician.find(req.query.pending ? { verified: false, rejected: { $ne: true } } : {}, '-stats').sort({ createdAt: -1 }).populate('user', 'phone').lean();
  res.json(rows);
}));

router.get('/technicians/:id/documents', wrap(async (req, res) => {
  const t = await Technician.findById(req.params.id, '+documents.front +documents.back').lean();
  if (!t) throw new HttpError(404, 'Technician not found');
  res.json({ front: t.documents?.front || null, back: t.documents?.back || null });
}));

router.patch('/technicians/:id/verify', wrap(async (req, res) => {
  const verified = Boolean((req.body || {}).verified);
  const t = await Technician.findById(req.params.id);
  if (!t) throw new HttpError(404, 'Technician not found');
  if (verified && !t.hasDocuments && t.user) throw new HttpError(409, 'This technician has not sent ID photos yet');
  t.verified = verified;
  t.rejected = !verified;
  await t.save();
  if (t.user) await notify(t.user, verified ? 'Your account is verified. Customers can now book you' : 'Your verification was not approved. Contact support');
  res.json(t);
}));

// FR-ADM: monitor jobs and accounts
router.get('/bookings', wrap(async (req, res) => res.json(await list({}))));
router.get('/stats', wrap(async (req, res) => {
  const [customers, technicians, pending] = await Promise.all([
    User.countDocuments({ role: 'customer' }), Technician.countDocuments({ verified: true }), Technician.countDocuments({ verified: false, rejected: { $ne: true } }),
  ]);
  res.json({ customers, technicians, pending });
}));

module.exports = router;
