// Technician profiles: the technician's own (home, pending screen) and the public one customers see
const router = require('express').Router();
const { Technician, Review } = require('../../models');
const { HttpError, wrap } = require('../../errors');
const { guard } = require('../../guard');
const { reliabilityScore, reliabilityInputs } = require('../matching/service');

function profile(t) {
  const s = t.stats;
  return {
    id: t._id, name: t.name, trades: t.trades, skills: t.skills || [], availableInDays: t.availableInDays, years: t.years, areas: t.areas || [], diagnosticFee: t.diagnosticFee,
    radiusKm: t.radiusKm, verified: t.verified, rejected: t.rejected, hasDocuments: t.hasDocuments, online: t.online, completedJobs: s.completedJobs,
    avgRating: s.ratingCount ? Math.round((s.ratingSum / s.ratingCount) * 10) / 10 : null, ratingCount: s.ratingCount,
    reliability: reliabilityScore(s), reliabilityInputs: reliabilityInputs(s),
  };
}

const recentReviews = async (id) => (await Review.find({ technician: id }).sort({ createdAt: -1 }).limit(5).populate('customer', 'name').lean())
  .map((r) => ({ stars: r.stars, tags: r.tags, comment: r.comment, at: r.createdAt, by: String(r.customer?.name || '').split(' ')[0] }));

router.get('/me', guard('technician'), wrap(async (req, res) => {
  const t = await Technician.findOne({ user: req.user.id }).lean();
  if (!t) throw new HttpError(404, 'No technician profile');
  res.json({ ...profile(t), reviews: await recentReviews(t._id) });
}));

// Available for new jobs or not (matching only lists online technicians)
router.patch('/me', guard('technician'), wrap(async (req, res) => {
  const t = await Technician.findOneAndUpdate({ user: req.user.id }, { online: Boolean((req.body || {}).online) }, { new: true }).lean();
  if (!t) throw new HttpError(404, 'No technician profile');
  res.json(profile(t));
}));

// FR-VER: the technician uploads both sides of the national ID while waiting for verification
const IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
router.post('/me/documents', guard('technician'), wrap(async (req, res) => {
  const { front, back } = req.body || {};
  if (![front, back].every((x) => typeof x === 'string' && x.length <= 1.5e6 && IMAGE.test(x))) throw new HttpError(400, 'front and back must be JPEG, PNG or WebP data URLs under 1 MB');
  const t = await Technician.findOneAndUpdate({ user: req.user.id, verified: false }, { documents: { front, back }, hasDocuments: true }, { new: true }).lean();
  if (!t) throw new HttpError(409, 'Documents can only be sent while waiting for verification');
  res.json(profile(t));
}));

router.get('/:id', wrap(async (req, res) => {
  const t = await Technician.findOne({ _id: req.params.id, verified: true }).lean();
  if (!t) throw new HttpError(404, 'Technician not found');
  res.json({ ...profile(t), reviews: await recentReviews(t._id) });
}));

module.exports = router;
