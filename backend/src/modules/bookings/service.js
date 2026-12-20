// Booking state machine (FR-BOK, FR-TRK), quotation rules (FR-QUO), job record (FR-HIS),
// reviews (FR-REV) and chat (FR-MSG). Every change tells the other side through notify() (FR-NOT).
const { Booking, Request, Technician, StatusEvent, Review, Message } = require('../../models');
const { HttpError } = require('../../errors');
const { daysUntil, findCandidates, reliabilityScore } = require('../matching/service');
const { notify } = require('../notifications/service');

const ACTIVE = ['Confirmed', 'Assigned', 'OnTheWay', 'Arrived', 'ServiceStarted'];
const CHAT_OPEN = ['Assigned', 'OnTheWay', 'Arrived', 'ServiceStarted'];
const HOUR = 60 * 60 * 1000;
const ON_TIME_GRACE = 15 * 60 * 1000; // arriving up to 15 min after the slot counts as on time
const WARRANTY_DAYS = 30;

// Who may make which move. The technician drives the job; the customer may only cancel.
const NEXT = {
  Confirmed: { technician: ['Assigned', 'Declined'], customer: ['Cancelled'] },
  Assigned: { technician: ['OnTheWay'], customer: ['Cancelled'] },
  OnTheWay: { technician: ['Arrived'], customer: ['Cancelled'] },
  Arrived: { technician: ['ServiceStarted'], customer: ['Cancelled'] },
  ServiceStarted: { technician: ['Completed'] }, // BR-05: no cancelling once work has started
};

// What the customer is told after each technician move
const TOLD = {
  Assigned: (t) => `${t} accepted your job`,
  OnTheWay: (t) => `${t} is on the way`,
  Arrived: (t) => `${t} has arrived`,
  ServiceStarted: (t) => `${t} started the work`,
  Completed: (t) => `${t} finished the job. Check the work and pay`,
  Declined: (t) => `${t} can't take this job. Choose another technician`,
};

const first = (name) => String(name || '').split(' ')[0];
const when = (d) => new Date(d).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// A booking belongs to its customer and its technician; nobody else may see or touch it
async function load(id, user, extra = '') {
  const b = await Booking.findById(id).select(extra).populate('technician', 'user name diagnosticFee availableInDays')
    .populate('customer', 'name').populate('request');
  if (!b) throw new HttpError(404, 'Booking not found');
  const mine = user.role === 'customer' ? String(b.customer._id) === user.id : String(b.technician.user) === user.id;
  if (!mine && user.role !== 'admin') throw new HttpError(404, 'Booking not found');
  return b;
}

// Bookings as the apps show them: request, both names, the technician's public figures, and the review
async function list(filter) {
  const rows = await Booking.find(filter).sort({ createdAt: -1 }).limit(100)
    .populate('request').populate('customer', 'name area')
    .populate('technician', 'name diagnosticFee availableInDays years areas stats').lean();
  const reviews = await Review.find({ booking: { $in: rows.map((b) => b._id) } }).lean();
  const byBooking = Object.fromEntries(reviews.map((r) => [String(r.booking), r]));
  return rows.map((b) => {
    const s = b.technician.stats;
    const { stats, ...tech } = b.technician;
    return {
      ...b,
      technician: { ...tech, avgRating: s.ratingCount ? Math.round((s.ratingSum / s.ratingCount) * 10) / 10 : null, reliability: reliabilityScore(s) },
      review: byBooking[String(b._id)] || null,
      warrantyUntil: b.completedAt ? new Date(+b.completedAt + WARRANTY_DAYS * 24 * HOUR) : null,
    };
  });
}

const myTechId = async (user) => (await Technician.findOne({ user: user.id }, '_id'))?._id;
const scope = async (user) => (user.role === 'customer' ? { customer: user.id } : { technician: await myTechId(user) });

// A technician cannot hold two active jobs within the same hour
async function clashes(technicianId, slot, exceptBooking) {
  const near = await Request.find({ slot: { $gt: new Date(+slot - HOUR), $lt: new Date(+slot + HOUR) } }).distinct('_id');
  return Booking.exists({ technician: technicianId, status: { $in: ACTIVE }, request: { $in: near }, _id: { $ne: exceptBooking } });
}

// FR-BOK-01: book one of the technicians matching returned for this request
async function book(requestId, technicianId, user, recommendation) {
  const r = await Request.findOne({ _id: requestId, customer: user.id });
  if (!r) throw new HttpError(404, 'Request not found');
  if (await Booking.exists({ request: r._id, status: { $in: ACTIVE } })) throw new HttpError(409, 'This request is already booked');
  if (await Booking.exists({ request: r._id, technician: technicianId, status: 'Declined' })) throw new HttpError(409, 'This technician already declined this request');
  const ok = (await findCandidates(r.category, r.location, 'best', daysUntil(r.slot), Infinity)).some((c) => String(c.id) === String(technicianId));
  if (!ok) throw new HttpError(409, 'This technician is not available for this request');
  if (await clashes(technicianId, r.slot)) throw new HttpError(409, 'This technician is already booked at that time');
  const b = new Booking({ request: r._id, customer: user.id, technician: technicianId, recommendation });
  await b.validate().catch((e) => { throw new HttpError(400, e.message); });
  await b.save();
  await StatusEvent.create({ booking: b._id, to: 'Confirmed', by: user.id });
  const tech = await Technician.findById(technicianId, 'user');
  if (tech.user) await notify(tech.user, 'New job request. Accept or decline it', b._id);
  return b;
}

async function setStatus(id, to, user) {
  const b = await load(id, user);
  const allowed = (NEXT[b.status] || {})[user.role] || [];
  if (!allowed.includes(to)) throw new HttpError(409, `Cannot move from ${b.status} to ${to}`); // BR-01
  if (to === 'ServiceStarted' && !b.quote.approved) throw new HttpError(409, 'The customer has not approved the quotation'); // BR-02
  await StatusEvent.create({ booking: b._id, from: b.status, to, by: user.id });
  b.status = to;
  const inc = {};
  if (to === 'Assigned') inc['stats.acceptedJobs'] = 1;
  if (to === 'Arrived' && Date.now() <= +b.request.slot + ON_TIME_GRACE) inc['stats.onTimeArrivals'] = 1;
  if (to === 'Completed') {
    b.completedAt = new Date();
    inc['stats.completedJobs'] = 1;
    const before = await Booking.exists({ _id: { $ne: b._id }, customer: b.customer._id, technician: b.technician._id, status: 'Completed' });
    if (before) inc['stats.repeatCustomers'] = 1;
  }
  if (Object.keys(inc).length) await Technician.updateOne({ _id: b.technician._id }, { $inc: inc });
  await b.save();
  if (to === 'Cancelled') { if (b.technician.user) await notify(b.technician.user, `${first(b.customer.name)} cancelled the booking`, b._id); }
  else await notify(b.customer._id, TOLD[to](first(b.technician.name)), b._id);
  return b;
}

// FR-BOK: the customer moves the visit to another time before the technician sets off
async function reschedule(id, slot, user) {
  const b = await load(id, user);
  if (user.role !== 'customer') throw new HttpError(403, 'Only the customer changes the time');
  if (!['Confirmed', 'Assigned'].includes(b.status)) throw new HttpError(409, 'The time can only change before the technician sets off');
  const at = new Date(slot);
  if (!(at > new Date())) throw new HttpError(400, 'slot must be a future date');
  if (daysUntil(at) < b.technician.availableInDays) throw new HttpError(409, 'The technician is not available that early');
  if (await clashes(b.technician._id, at, b._id)) throw new HttpError(409, 'The technician is already booked at that time');
  await Request.updateOne({ _id: b.request._id }, { slot: at });
  b.request.slot = at;
  if (b.technician.user) await notify(b.technician.user, `${first(b.customer.name)} moved the visit to ${when(at)}`, b._id);
  return b;
}

// FR-QUO-01: technician sends an itemised quote after inspecting (status Arrived). A new one replaces a rejected one.
async function sendQuote(id, items, user) {
  const b = await load(id, user);
  if (user.role !== 'technician') throw new HttpError(403, 'Only the technician sends a quotation');
  if (b.status !== 'Arrived') throw new HttpError(409, 'Send the quotation after arriving');
  if (b.quote.approved) throw new HttpError(409, 'The quotation is already approved');
  if (!Array.isArray(items) || !items.length || items.length > 20 || !items.every((i) => i && typeof i.label === 'string' && i.label.trim() && Number.isFinite(i.amount) && i.amount >= 0)) {
    throw new HttpError(400, 'items must be a list of {label, amount}');
  }
  const clean = items.map((i) => ({ label: i.label.trim().slice(0, 60), amount: i.amount }));
  b.quote = { items: clean, total: clean.reduce((s, i) => s + i.amount, 0), approved: false, rejected: false, version: (b.quote.version || 0) + 1 };
  await b.save();
  await notify(b.customer._id, `New quotation v${b.quote.version}: ${b.quote.total} EGP. Approve or reject it`, b._id);
  return b;
}

// FR-QUO-02: the customer approves or rejects the quote before work starts
async function decideQuote(id, approve, user) {
  const b = await load(id, user);
  if (user.role !== 'customer') throw new HttpError(403, 'Only the customer decides on the quotation');
  if (!b.quote.items.length || b.quote.approved || b.quote.rejected) throw new HttpError(409, 'No quotation waiting for a decision');
  if (approve) b.quote.approved = true; else b.quote.rejected = true;
  await b.save();
  if (b.technician.user) await notify(b.technician.user, `Quotation v${b.quote.version} ${approve ? 'approved. You can start' : 'rejected. Send a revised one'}`, b._id);
  return b;
}

// FR-HIS: before photo once arrived, after photo while working. Images are small JPEG data URLs.
const IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
async function addPhoto(id, kind, image, user) {
  const b = await load(id, user);
  if (user.role !== 'technician') throw new HttpError(403, 'Only the technician adds job photos');
  const when = { before: ['Arrived', 'ServiceStarted'], after: ['ServiceStarted'] }[kind];
  if (!when) throw new HttpError(400, 'kind must be before or after');
  if (!when.includes(b.status)) throw new HttpError(409, `The ${kind} photo cannot be added now`);
  if (typeof image !== 'string' || image.length > 1.5e6 || !IMAGE.test(image)) throw new HttpError(400, 'image must be a JPEG, PNG or WebP data URL under 1 MB');
  await Booking.updateOne({ _id: b._id }, { [`photos.${kind}`]: image, [`hasPhoto.${kind}`]: true });
  return { ok: true };
}

async function photos(id, user) {
  const b = await load(id, user, '+photos.before +photos.after');
  return { before: b.photos.before || null, after: b.photos.after || null };
}

// FR-QUO-03: cash payment after the job (C4); the invoice number is issued here
async function pay(id, user) {
  const b = await load(id, user);
  if (user.role !== 'customer') throw new HttpError(403, 'Only the customer confirms payment');
  if (b.status !== 'Completed') throw new HttpError(409, 'Pay after the job is completed');
  if (b.paid && b.paid.at) throw new HttpError(409, 'Already paid');
  const now = new Date();
  const n = await Booking.countDocuments({ 'paid.at': { $exists: true } });
  b.paid = { at: now, invoiceNo: `SH-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}-${String(n + 1).padStart(4, '0')}` };
  await b.save();
  if (b.technician.user) await notify(b.technician.user, `${first(b.customer.name)} paid ${b.quote.total} EGP in cash`, b._id);
  return b;
}

// FR-REV: one rating per completed booking; it feeds the technician's rating and reliability score
async function review(id, body, user) {
  const b = await load(id, user);
  if (user.role !== 'customer') throw new HttpError(403, 'Only the customer rates the service');
  if (b.status !== 'Completed') throw new HttpError(409, 'Rate the service after it is completed');
  const { stars, tags = [], comment = '' } = body || {};
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new HttpError(400, 'stars must be a whole number from 1 to 5');
  if (!Array.isArray(tags) || tags.length > 5 || !tags.every((t) => typeof t === 'string')) throw new HttpError(400, 'tags must be up to 5 short labels');
  if (await Review.exists({ booking: b._id })) throw new HttpError(409, 'You already rated this booking');
  const r = await Review.create({ booking: b._id, customer: user.id, technician: b.technician._id, stars, tags, comment: String(comment).slice(0, 500) });
  await Technician.updateOne({ _id: b.technician._id }, { $inc: { 'stats.ratingSum': stars, 'stats.ratingCount': 1 } });
  if (b.technician.user) await notify(b.technician.user, `${first(b.customer.name)} rated you ${stars}/5`, b._id);
  return r;
}

// FR-MSG: chat tied to an active booking
async function messages(id, user) {
  const b = await load(id, user);
  return Message.find({ booking: b._id }).sort({ createdAt: 1 }).lean();
}

async function say(id, text, user) {
  const b = await load(id, user);
  if (!CHAT_OPEN.includes(b.status)) throw new HttpError(409, 'Chat is open only while the job is active');
  text = String(text || '').trim();
  if (!text || text.length > 500) throw new HttpError(400, 'text must be 1 to 500 characters');
  const m = await Message.create({ booking: b._id, from: user.id, text });
  const [to, who] = user.role === 'customer' ? [b.technician.user, b.customer.name] : [b.customer._id, b.technician.name];
  if (to) await notify(to, `New message from ${first(who)}`, b._id);
  return m;
}

module.exports = { NEXT, ACTIVE, load, list, scope, book, setStatus, reschedule, sendQuote, decideQuote, addPhoto, photos, pay, review, messages, say };
