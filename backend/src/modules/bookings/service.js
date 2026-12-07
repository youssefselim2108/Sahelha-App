// Booking state machine (FR-BOK, FR-TRK) and quotation rules (FR-QUO)
const { Booking, Request, Technician, StatusEvent } = require('../../models');
const { HttpError } = require('../../errors');
const { findCandidates } = require('../matching/service');

const ACTIVE = ['Confirmed', 'Assigned', 'OnTheWay', 'Arrived', 'ServiceStarted'];

// Who may make which move. The technician drives the job; the customer may only cancel.
const NEXT = {
  Confirmed: { technician: ['Assigned', 'Declined'], customer: ['Cancelled'] },
  Assigned: { technician: ['OnTheWay'], customer: ['Cancelled'] },
  OnTheWay: { technician: ['Arrived'], customer: ['Cancelled'] },
  Arrived: { technician: ['ServiceStarted'], customer: ['Cancelled'] },
  ServiceStarted: { technician: ['Completed'] }, // BR-05: no cancelling once work has started
};

// A booking belongs to its customer and its technician; nobody else may see or touch it
async function load(id, user) {
  const b = await Booking.findById(id).populate('technician', 'user name');
  if (!b) throw new HttpError(404, 'Booking not found');
  const mine = user.role === 'customer' ? String(b.customer) === user.id : String(b.technician.user) === user.id;
  if (!mine && user.role !== 'admin') throw new HttpError(404, 'Booking not found');
  return b;
}

// FR-BOK-01: book one of the technicians matching returned for this request
async function book(requestId, technicianId, user) {
  const r = await Request.findOne({ _id: requestId, customer: user.id });
  if (!r) throw new HttpError(404, 'Request not found');
  if (await Booking.exists({ request: r._id, status: { $in: ACTIVE } })) throw new HttpError(409, 'This request is already booked');
  const ok = (await findCandidates(r.category, r.location)).some((c) => String(c.id) === String(technicianId));
  if (!ok) throw new HttpError(409, 'This technician is not available for this request');
  // No double booking: one technician, one active job in the same slot hour
  const hour = 60 * 60 * 1000;
  const clash = await Request.find({ slot: { $gt: new Date(+r.slot - hour), $lt: new Date(+r.slot + hour) } }).distinct('_id');
  if (await Booking.exists({ technician: technicianId, status: { $in: ACTIVE }, request: { $in: clash } })) {
    throw new HttpError(409, 'This technician is already booked at that time');
  }
  const b = await Booking.create({ request: r._id, customer: user.id, technician: technicianId });
  await StatusEvent.create({ booking: b._id, to: 'Confirmed', by: user.id });
  return b;
}

async function setStatus(id, to, user) {
  const b = await load(id, user);
  const allowed = (NEXT[b.status] || {})[user.role] || [];
  if (!allowed.includes(to)) throw new HttpError(409, `Cannot move from ${b.status} to ${to}`); // BR-01
  if (to === 'ServiceStarted' && !b.quote.approved) throw new HttpError(409, 'The customer has not approved the quotation'); // BR-02
  await StatusEvent.create({ booking: b._id, from: b.status, to, by: user.id });
  b.status = to;
  if (to === 'Assigned') await Technician.updateOne({ _id: b.technician._id }, { $inc: { 'stats.acceptedJobs': 1 } });
  if (to === 'Completed') await Technician.updateOne({ _id: b.technician._id }, { $inc: { 'stats.completedJobs': 1 } });
  return b.save();
}

// FR-QUO-01: technician sends an itemised quote after inspecting (status Arrived)
async function sendQuote(id, items, user) {
  const b = await load(id, user);
  if (user.role !== 'technician') throw new HttpError(403, 'Only the technician sends a quotation');
  if (b.status !== 'Arrived') throw new HttpError(409, 'Send the quotation after arriving');
  if (!Array.isArray(items) || !items.length || !items.every((i) => i && typeof i.label === 'string' && Number.isFinite(i.amount) && i.amount >= 0)) {
    throw new HttpError(400, 'items must be a list of {label, amount}');
  }
  b.quote = { items, total: items.reduce((s, i) => s + i.amount, 0), approved: false };
  return b.save();
}

// FR-QUO-02: the customer approves the quote before work starts
async function approveQuote(id, user) {
  const b = await load(id, user);
  if (user.role !== 'customer') throw new HttpError(403, 'Only the customer approves the quotation');
  if (!b.quote.items.length) throw new HttpError(409, 'No quotation to approve yet');
  b.quote.approved = true;
  return b.save();
}

module.exports = { NEXT, ACTIVE, load, book, setStatus, sendQuote, approveQuote };
