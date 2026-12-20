const router = require('express').Router();
const { StatusEvent } = require('../../models');
const { wrap } = require('../../errors');
const { guard } = require('../../guard');
const S = require('./service');

const body = (req) => req.body || {};

router.post('/', guard('customer'), wrap(async (req, res) => {
  res.status(201).json(await S.book(body(req).requestId, body(req).technicianId, req.user, body(req).recommendation));
}));

// Customer sees their bookings; technician sees the ones sent to them
router.get('/mine', guard('customer', 'technician'), wrap(async (req, res) => {
  res.json(await S.list(await S.scope(req.user)));
}));

// FR-HIS: completed jobs (the customer's service history, the technician's earnings)
router.get('/history', guard('customer', 'technician'), wrap(async (req, res) => {
  res.json(await S.list({ ...(await S.scope(req.user)), status: 'Completed' }));
}));

router.get('/:id', guard(), wrap(async (req, res) => {
  const b = await S.load(req.params.id, req.user);
  res.json({ booking: b, events: await StatusEvent.find({ booking: b._id }).sort({ at: 1 }).lean() });
}));

router.patch('/:id/status', guard('customer', 'technician'), wrap(async (req, res) => {
  res.json(await S.setStatus(req.params.id, String(body(req).to || ''), req.user));
}));
router.patch('/:id/slot', guard('customer'), wrap(async (req, res) => res.json(await S.reschedule(req.params.id, body(req).slot, req.user))));

router.post('/:id/quote', guard('technician'), wrap(async (req, res) => res.json(await S.sendQuote(req.params.id, body(req).items, req.user))));
router.post('/:id/quote/approve', guard('customer'), wrap(async (req, res) => res.json(await S.decideQuote(req.params.id, true, req.user))));
router.post('/:id/quote/reject', guard('customer'), wrap(async (req, res) => res.json(await S.decideQuote(req.params.id, false, req.user))));

router.get('/:id/photos', guard(), wrap(async (req, res) => res.json(await S.photos(req.params.id, req.user))));
router.post('/:id/photos', guard('technician'), wrap(async (req, res) => res.json(await S.addPhoto(req.params.id, body(req).kind, body(req).image, req.user))));

router.post('/:id/pay', guard('customer'), wrap(async (req, res) => res.json(await S.pay(req.params.id, req.user))));
router.post('/:id/review', guard('customer'), wrap(async (req, res) => res.status(201).json(await S.review(req.params.id, body(req), req.user))));

router.get('/:id/messages', guard('customer', 'technician'), wrap(async (req, res) => res.json(await S.messages(req.params.id, req.user))));
router.post('/:id/messages', guard('customer', 'technician'), wrap(async (req, res) => res.status(201).json(await S.say(req.params.id, body(req).text, req.user))));

module.exports = router;
