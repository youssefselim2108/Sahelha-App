const router = require('express').Router();
const { Request } = require('../../models');
const { HttpError, wrap } = require('../../errors');
const { guard } = require('../../guard');
const C = require('../../config');

// FR-AI: ask the Python classifier; if it is down or slow, return no suggestion so the customer picks by hand
async function classify(text) {
  try {
    const r = await fetch(C.CLASSIFIER_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }), signal: AbortSignal.timeout(C.AI_TIMEOUT_MS),
    });
    if (!r.ok) return { category: null, confidence: null };
    const { category, confidence } = await r.json();
    return { category: C.CATEGORIES.includes(category) ? category : null, confidence: confidence ?? null };
  } catch {
    return { category: null, confidence: null }; // FR-AI-03: fail safely
  }
}

// POST /api/requests/classify {text} → {category|null, confidence}
router.post('/classify', guard('customer'), wrap(async (req, res) => {
  const text = String((req.body || {}).text || '').trim();
  if (!text) throw new HttpError(400, 'text is required');
  res.json(await classify(text.slice(0, 1000)));
}));

// POST /api/requests {category, description, lat, lng, slot, ai?}: the customer has confirmed the category (FR-AI-02)
router.post('/', guard('customer'), wrap(async (req, res) => {
  const { category, description, lat, lng, slot, ai } = req.body || {};
  if (!C.CATEGORIES.includes(category)) throw new HttpError(400, `category must be one of ${C.CATEGORIES.join(', ')}`);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new HttpError(400, 'lat and lng are required numbers');
  const when = new Date(slot);
  if (!(when > new Date())) throw new HttpError(400, 'slot must be a future date');
  const doc = new Request({ customer: req.user.id, category, description, location: { lat, lng }, slot: when,
    ai: ai && { category: ai.category, confidence: ai.confidence } });
  await doc.validate().catch((e) => { throw new HttpError(400, e.message); });
  res.status(201).json(await doc.save());
}));

router.get('/mine', guard('customer'), wrap(async (req, res) => {
  res.json(await Request.find({ customer: req.user.id }).sort({ createdAt: -1 }).lean());
}));

module.exports = router;
module.exports.classify = classify;
