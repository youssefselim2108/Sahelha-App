const { Schema, model, Types } = require('mongoose');
const { CATEGORIES } = require('../config');

const ROLES = ['customer', 'technician', 'admin']; // FR-AUTH: one role per account
// FR-TRK: the six job statuses, plus the two ways a booking ends early
const STATUSES = ['Confirmed', 'Assigned', 'OnTheWay', 'Arrived', 'ServiceStarted', 'Completed', 'Declined', 'Cancelled'];
const point = { lat: { type: Number, required: true }, lng: { type: Number, required: true } };

const User = model('User', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  phone: { type: String, required: true, unique: true, match: /^01[0125]\d{8}$/ }, // Egyptian mobile
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ROLES, required: true },
  area: { type: String, trim: true, maxlength: 40 }, // customer's home area (shortcut for FR-LOC address)
}, { timestamps: true }));

// The technicians that matching ranks. `user` links the profile to its login (USER 1–0..1 TECHNICIAN).
const Technician = model('Technician', new Schema({
  user: { type: Types.ObjectId, ref: 'User', unique: true, sparse: true },
  name: { type: String, required: true, trim: true },
  trades: { type: [{ type: String, enum: CATEGORIES }], validate: (v) => v.length > 0 },
  skills: { type: [{ type: String, trim: true, maxlength: 80 }], validate: (v) => v.length <= 20 }, // compared with the request text
  years: { type: Number, min: 0, default: 0 },
  base: point, // service area centre
  areas: [{ type: String, trim: true, maxlength: 40 }], // area names shown on the profile
  radiusKm: { type: Number, min: 1, max: 30, default: 10 }, // FR-LOC-03
  diagnosticFee: { type: Number, min: 0, default: 150 }, // EGP
  verified: { type: Boolean, default: false }, // FR-VER-05: only verified technicians are matched
  // FR-VER: national ID photos the admin checks; large, so never loaded by default
  documents: { front: { type: String, select: false }, back: { type: String, select: false } },
  hasDocuments: { type: Boolean, default: false },
  rejected: { type: Boolean, default: false }, // the admin turned the application down
  online: { type: Boolean, default: true },
  availableInDays: { type: Number, min: 0, max: 30, default: 0 }, // 0 = can come today
  // The five reliability inputs are counted from these (FR-REL-01)
  stats: {
    acceptedJobs: { type: Number, default: 0 },
    completedJobs: { type: Number, default: 0 },
    techCancellations: { type: Number, default: 0 },
    onTimeArrivals: { type: Number, default: 0 },
    ratingSum: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    repeatCustomers: { type: Number, default: 0 },
  },
}, { timestamps: true }));

// FR-REQ: what the customer needs, where and when
const Request = model('Request', new Schema({
  customer: { type: Types.ObjectId, ref: 'User', required: true },
  category: { type: String, enum: CATEGORIES, required: true },
  description: { type: String, required: true, trim: true, maxlength: 1000 },
  location: point,
  slot: { type: Date, required: true },
  budget: { type: Number, min: 1 }, // EGP, for the diagnostic fee
  urgency: { type: String, enum: ['standard', 'urgent'], default: 'standard' },
  ai: { category: String }, // FR-AI: what the classifier suggested, kept for evaluation
}, { timestamps: true }));

// FR-BOK / FR-QUO: one booking per technician asked; a decline frees the request for another
const Booking = model('Booking', new Schema({
  request: { type: Types.ObjectId, ref: 'Request', required: true },
  customer: { type: Types.ObjectId, ref: 'User', required: true },
  technician: { type: Types.ObjectId, ref: 'Technician', required: true },
  status: { type: String, enum: STATUSES, default: 'Confirmed' },
  quote: {
    items: [{ label: { type: String, required: true }, amount: { type: Number, min: 0, required: true } }],
    total: Number, // computed by the server, never sent by the client
    approved: { type: Boolean, default: false },
    rejected: { type: Boolean, default: false }, // FR-QUO: the customer can reject; the technician then revises
    version: { type: Number, default: 0 },
  },
  // FR-HIS: before and after photos, kept out of list queries because they are large
  photos: { before: { type: String, select: false }, after: { type: String, select: false } },
  hasPhoto: { before: { type: Boolean, default: false }, after: { type: Boolean, default: false } },
  // what the customer was shown when they booked; with the review, this is data for a learned ranking later
  recommendation: { position: { type: Number, min: 1, max: 10 }, score: { type: Number, min: 0, max: 100 }, context: { type: String, maxlength: 20 }, method: { type: String, maxlength: 20 } },
  paid: { at: Date, invoiceNo: String }, // cash after the job (C4); the invoice number is set when paid
  completedAt: Date,
}, { timestamps: true }));

// FR-REV: one rating per completed booking (unique index on booking)
const Review = model('Review', new Schema({
  booking: { type: Types.ObjectId, ref: 'Booking', required: true, unique: true },
  customer: { type: Types.ObjectId, ref: 'User', required: true },
  technician: { type: Types.ObjectId, ref: 'Technician', required: true, index: true },
  stars: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
  tags: [{ type: String, maxlength: 30 }],
  comment: { type: String, trim: true, maxlength: 500 },
}, { timestamps: true }));

// FR-MSG: chat tied to one booking
const Message = model('Message', new Schema({
  booking: { type: Types.ObjectId, ref: 'Booking', required: true, index: true },
  from: { type: Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, trim: true, maxlength: 500 },
}, { timestamps: true }));

// FR-NOT: in-app alerts, read by polling
const Notification = model('Notification', new Schema({
  user: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  text: { type: String, required: true },
  booking: { type: Types.ObjectId, ref: 'Booking' },
  read: { type: Boolean, default: false },
}, { timestamps: true }));

// Append-only audit trail of status changes (BOOKING 1–1..* STATUS_EVENT)
const StatusEvent = model('StatusEvent', new Schema({
  booking: { type: Types.ObjectId, ref: 'Booking', required: true, index: true },
  from: String,
  to: { type: String, enum: STATUSES, required: true },
  by: { type: Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: 'at', updatedAt: false } }));

module.exports = { User, Technician, Request, Booking, StatusEvent, Review, Message, Notification, ROLES, STATUSES };
