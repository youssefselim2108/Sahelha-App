const router = require('express').Router();
const { Booking, Technician, StatusEvent } = require('../../models');
const { wrap } = require('../../errors');
const { guard } = require('../../guard');
const S = require('./service');

router.post('/', guard('customer'), wrap(async (req, res) => {
  const { requestId, technicianId } = req.body || {};
  res.status(201).json(await S.book(requestId, technicianId, req.user));
}));

// Customer sees their bookings; technician sees the ones sent to them
router.get('/mine', guard('customer', 'technician'), wrap(async (req, res) => {
  const who = req.user.role === 'customer'
    ? { customer: req.user.id }
    : { technician: (await Technician.findOne({ user: req.user.id }, '_id'))?._id };
  res.json(await Booking.find(who).populate('request').populate('technician', 'name').sort({ createdAt: -1 }).lean());
}));

router.get('/:id', guard(), wrap(async (req, res) => {
  const b = await S.load(req.params.id, req.user);
  res.json({ booking: b, events: await StatusEvent.find({ booking: b._id }).sort({ at: 1 }).lean() });
}));

router.patch('/:id/status', guard('customer', 'technician'), wrap(async (req, res) => {
  res.json(await S.setStatus(req.params.id, String((req.body || {}).to || ''), req.user));
}));

router.post('/:id/quote', guard('technician'), wrap(async (req, res) => {
  res.json(await S.sendQuote(req.params.id, (req.body || {}).items, req.user));
}));

router.post('/:id/quote/approve', guard('customer'), wrap(async (req, res) => {
  res.json(await S.approveQuote(req.params.id, req.user));
}));

module.exports = router;
