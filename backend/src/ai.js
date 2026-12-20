// The Python AI service (ai/server.py). Returns null when it is down, slow or unhappy, so callers can fall back (FR-AI-03).
const C = require('./config');

module.exports = async function askAi(path, body) {
  try {
    const r = await fetch(C.AI_URL + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(C.AI_TIMEOUT_MS),
    });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
};
