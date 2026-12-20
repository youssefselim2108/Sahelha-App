module.exports = {
  PORT: Number(process.env.PORT) || 4000,
  MONGO_URI: process.env.MONGO_URI, // unset → an in-memory MongoDB is started (demo only)
  CATEGORIES: ['plumbing', 'electrical', 'ac', 'carpentry', 'painting', 'appliances'], // FR-REQ-01
  MAX_RADIUS_KM: 30, // FR-LOC-03
  MAX_CANDIDATES: 10, // FR-MAT-06
  TOP_RECOMMENDATIONS: 3,
  MIN_JOBS_FOR_SCORE: 5, // FR-REL-06: fewer jobs → shown as "New"
  RELIABILITY_WEIGHTS: { onTime: 0.3, fewCancellations: 0.2, rating: 0.2, completedJobs: 0.15, repeatCustomers: 0.15 }, // FR-REL-02
  JWT_SECRET: process.env.JWT_SECRET || require('crypto').randomBytes(32).toString('hex'), // unset → tokens die on restart (demo)
  TOKEN_TTL: '7d',
  AI_URL: process.env.AI_URL || 'http://127.0.0.1:5001', // ai/server.py
  AI_TIMEOUT_MS: 3000, // FR-AI-03: after 3 s the customer picks the category by hand and ranking uses MATCH_WEIGHTS
  MATCH_WEIGHTS: { reliability: 0.3, rating: 0.2, distance: 0.2, price: 0.15, experience: 0.15 }, // FR-MAT-03
};
