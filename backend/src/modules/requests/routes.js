const router = require('express').Router();
const { Request } = require('../../models');
const { HttpError, wrap } = require('../../errors');
const { guard } = require('../../guard');
const C = require('../../config');
const askAi = require('../../ai');

// FR-AI: category is null when the AI is unsure or down; `options` holds its two best guesses when it is unsure
async function classify(text) {
  const r = await askAi('/classify', { text });
  const known = (c) => C.CATEGORIES.includes(c);
  return { category: known(r?.category) ? r.category : null, options: (r?.options || []).filter(known), available: Boolean(r) };
}

// POST /api/requests/classify {text} → {category|null, options, available}
router.post('/classify', guard('customer'), wrap(async (req, res) => {
  const text = String((req.body || {}).text || '').trim();
  if (!text) throw new HttpError(400, 'text is required');
  res.json(await classify(text.slice(0, 1000)));
}));

// POST /api/requests {category, description, lat, lng, slot, budget?, urgency?, ai?}: the customer has confirmed the category (FR-AI-02)
router.post('/', guard('customer'), wrap(async (req, res) => {
  const { category, description, lat, lng, slot, budget, urgency, ai } = req.body || {};
  if (!C.CATEGORIES.includes(category)) throw new HttpError(400, `category must be one of ${C.CATEGORIES.join(', ')}`);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new HttpError(400, 'lat and lng are required numbers');
  const when = new Date(slot);
  if (!(when > new Date())) throw new HttpError(400, 'slot must be a future date');
  const doc = new Request({ customer: req.user.id, category, description, location: { lat, lng }, slot: when, budget, urgency,
    ai: ai && { category: ai.category } });
  await doc.validate().catch((e) => { throw new HttpError(400, e.message); });
  res.status(201).json(await doc.save());
}));

router.get('/mine', guard('customer'), wrap(async (req, res) => {
  res.json(await Request.find({ customer: req.user.id }).sort({ createdAt: -1 }).lean());
}));

module.exports = router;
