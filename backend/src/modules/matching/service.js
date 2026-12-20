// Reliability score (FR-REL) and match score (FR-MAT).
const { Technician } = require('../../models');
const C = require('../../config');
const askAi = require('../../ai');

const clamp01 = (x) => Math.max(0, Math.min(1, x));

// FR-REL-01: five inputs, each turned into 0–100
function reliabilityInputs(s) {
  const done = s.completedJobs;
  return {
    onTime: done ? (100 * s.onTimeArrivals) / done : 100,
    fewCancellations: s.acceptedJobs ? 100 * (1 - s.techCancellations / s.acceptedJobs) : 100,
    rating: s.ratingCount ? (100 * s.ratingSum) / s.ratingCount / 5 : 0,
    completedJobs: 100 * clamp01(done / 50), // 50+ jobs = full marks
    repeatCustomers: done ? (100 * s.repeatCustomers) / done : 0,
  };
}

// R = Σ wᵢ·sᵢ. Fewer than 5 completed jobs → null, shown as "New" (FR-REL-06)
function reliabilityScore(stats) {
  if (stats.completedJobs < C.MIN_JOBS_FOR_SCORE) return null;
  const inputs = reliabilityInputs(stats);
  const w = C.RELIABILITY_WEIGHTS;
  return Math.round(Object.keys(w).reduce((sum, k) => sum + w[k] * inputs[k], 0));
}

// Straight-line distance in km (haversine)
function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// FR-MAT-02: weighted match score, 0–100. `fees` is the cheapest and dearest fee in this list.
function matchScore(t, fees) {
  const w = C.MATCH_WEIGHTS;
  const rel = (t.reliability ?? 70) / 100; // "New" technicians get an average-ish value
  const rating = t.stats.ratingCount ? t.stats.ratingSum / t.stats.ratingCount / 5 : 0.8;
  const distance = 1 - clamp01(t.distanceKm / C.MAX_RADIUS_KM);
  const price = fees.max === fees.min ? 1 : 1 - (t.diagnosticFee - fees.min) / (fees.max - fees.min);
  const experience = clamp01(t.years / 15);
  return Math.round(100 * (w.reliability * rel + w.rating * rating + w.distance * distance + w.price * price + w.experience * experience));
}

const SORTS = {
  best: (a, b) => b.matchScore - a.matchScore,
  nearest: (a, b) => a.distanceKm - b.distanceKm,
  cheapest: (a, b) => a.diagnosticFee - b.diagnosticFee,
  rating: (a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0),
};

// Whole days from today to `slot`, counted on the Cairo calendar
function daysUntil(slot) {
  const day = (d) => Date.parse(new Date(d).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }));
  return Math.round((day(slot) - day(Date.now())) / 864e5);
}

// FR-MAT-01: verified, online, right trade, covering the location and free within `days`. Ranking never overrides this.
async function eligible(category, location, days) {
  const pool = await Technician.find({ verified: true, online: true, trades: category, availableInDays: { $lte: days } }).lean();
  return pool
    .map((t) => ({ ...t, distanceKm: distanceKm(location, t.base), reliability: reliabilityScore(t.stats) }))
    .filter((t) => t.distanceKm <= t.radiusKm);
}

function withScores(near) {
  const fees = { min: Math.min(...near.map((t) => t.diagnosticFee)), max: Math.max(...near.map((t) => t.diagnosticFee)) };
  return near.map((t) => ({
    id: t._id,
    name: t.name,
    trades: t.trades,
    skills: t.skills,
    years: t.years,
    diagnosticFee: t.diagnosticFee,
    availableInDays: t.availableInDays,
    completedJobs: t.stats.completedJobs,
    avgRating: t.stats.ratingCount ? Math.round((t.stats.ratingSum / t.stats.ratingCount) * 10) / 10 : null,
    reliability: t.reliability, // null → "New"
    reliabilityInputs: reliabilityInputs(t.stats),
    distanceKm: Math.round(t.distanceKm * 10) / 10,
    matchScore: matchScore(t, fees),
  }));
}

// Everyone who qualifies, best match first, at most 10
async function findCandidates(category, location, sort = 'best', days = 7, limit = C.MAX_CANDIDATES) {
  return withScores(await eligible(category, location, days)).sort(SORTS[sort] || SORTS.best).slice(0, limit);
}

// The top three for this customer's problem, budget and urgency, each with reasons.
// If the AI service does not answer, the fixed weights above still give a ranking.
async function recommend({ category, location, text, budget, urgency, exclude = [] }) {
  const near = (await eligible(category, location, urgency === 'urgent' ? 0 : 7)).filter((t) => !exclude.includes(String(t._id)));
  const all = withScores(near).sort(SORTS.best);
  if (!all.length) return { candidates: [], context: null, method: null };

  const radius = Object.fromEntries(near.map((t) => [t._id, t.radiusKm]));
  const ai = await askAi('/rank', {
    text, category, urgency, budget, top: C.TOP_RECOMMENDATIONS,
    candidates: all.map((c) => ({
      id: String(c.id), trades: c.trades, skills: c.skills, fee: c.diagnosticFee, distance_km: c.distanceKm, radius_km: radius[c.id] + 0.1,
      available_in_days: c.availableInDays, verified: true, rating: c.avgRating, experience: c.years, reliability: c.reliability,
    })),
  });
  if (ai) {
    const byId = Object.fromEntries(all.map((c) => [String(c.id), c]));
    return {
      context: ai.context, method: ai.method,
      candidates: ai.results.map((r) => ({ ...byId[r.id], matchScore: Math.round(r.score), reasons: r.reasons, warnings: r.warnings, contributions: r.contributions })),
    };
  }
  return {
    context: 'standard', method: 'fixed',
    candidates: all.slice(0, C.TOP_RECOMMENDATIONS).map((c) => ({
      ...c,
      reasons: [`${c.distanceKm} km from you`, c.availableInDays === 0 && 'Available today', budget && c.diagnosticFee <= budget && 'Fee is within your budget'].filter(Boolean),
      warnings: budget && c.diagnosticFee > budget ? [`Fee ${c.diagnosticFee} EGP is above your ${budget} EGP budget`] : [],
    })),
  };
}

module.exports = { reliabilityInputs, reliabilityScore, distanceKm, matchScore, daysUntil, findCandidates, recommend };
