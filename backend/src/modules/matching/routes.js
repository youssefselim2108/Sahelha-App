const router = require('express').Router();
const { HttpError, wrap } = require('../../errors');
const { guard } = require('../../guard');
const { findCandidates, recommend } = require('./service');
const { CATEGORIES } = require('../../config');

const NOBODY = 'No technician found. Try another time or area.'; // FR-MAT-07

function place(source) {
  const category = String(source.category || '');
  const lat = Number(source.lat ?? NaN), lng = Number(source.lng ?? NaN);
  if (!CATEGORIES.includes(category)) throw new HttpError(400, `category must be one of ${CATEGORIES.join(', ')}`);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new HttpError(400, 'lat and lng are required numbers');
  return { category, location: { lat, lng } };
}

// GET /api/matches?category=ac&lat=29.96&lng=31.25&sort=best|nearest|cheapest|rating&urgency=urgent: everyone who qualifies
router.get('/', wrap(async (req, res) => {
  const { category, location } = place(req.query);
  const candidates = await findCandidates(category, location, String(req.query.sort || 'best'), req.query.urgency === 'urgent' ? 0 : 7);
  res.json({ candidates, message: candidates.length ? undefined : NOBODY });
}));

// POST /api/matches/recommend {category, lat, lng, text, budget?, urgency?, exclude?}: the top three, with reasons
router.post('/recommend', guard('customer'), wrap(async (req, res) => {
  const body = req.body || {};
  const { category, location } = place(body);
  const text = String(body.text || '').trim().slice(0, 1000);
  const budget = body.budget == null ? undefined : Number(body.budget);
  const urgency = body.urgency ?? 'standard';
  if (!text) throw new HttpError(400, 'text is required');
  if (budget !== undefined && !(budget > 0 && budget < 1e6)) throw new HttpError(400, 'budget must be a positive number');
  if (!['standard', 'urgent'].includes(urgency)) throw new HttpError(400, 'urgency must be standard or urgent');
  const exclude = Array.isArray(body.exclude) ? body.exclude.map(String) : [];
  const r = await recommend({ category, location, text, budget, urgency, exclude });
  res.json({ ...r, message: r.candidates.length ? undefined : NOBODY });
}));

module.exports = router;
