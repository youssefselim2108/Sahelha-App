const router = require('express').Router();
const { Technician } = require('../../models');
const { HttpError, wrap } = require('../../errors');
const { guard } = require('../../guard');

router.use(guard('admin'));

// FR-VER: the verification queue and the approve / reject decision
router.get('/technicians', wrap(async (req, res) => {
  res.json(await Technician.find(req.query.pending ? { verified: false } : {}, '-stats').lean());
}));

router.patch('/technicians/:id/verify', wrap(async (req, res) => {
  const t = await Technician.findByIdAndUpdate(req.params.id, { verified: Boolean((req.body || {}).verified) }, { new: true });
  if (!t) throw new HttpError(404, 'Technician not found');
  res.json(t);
}));

module.exports = router;
