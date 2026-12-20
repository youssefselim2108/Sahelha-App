// Top-three recommendations: hard rules, the AI path, and the fallback when the AI is down, slow or failing
const http = require('http');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const C = require('../src/config');
const app = require('../src/app');
const seed = require('../src/seed');
const { Booking } = require('../src/models');

let mongo, ai, answer, seen, token;
const { lat, lng } = seed.MAADI;
const recommend = (body) => request(app).post('/api/matches/recommend').set('Authorization', `Bearer ${token}`)
  .send({ category: 'ac', text: 'AC leaking water', lat, lng, ...body });
const post = (url, body) => request(app).post(url).set('Authorization', `Bearer ${token}`).send(body);
const names = (r) => r.body.candidates.map((c) => c.name);
// Stand-in for ai/server.py: reverses the list it is given, so the test can tell it was used
const reversed = (body, res) => res.end(JSON.stringify({
  context: 'urgent', method: 'sbert',
  results: [...body.candidates].reverse().slice(0, body.top).map((c) => ({ id: c.id, score: 81.4, reasons: ['Relevant skill: x'], warnings: [], contributions: { skills: 40 } })),
}));

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await seed();
  token = (await request(app).post('/api/auth/login').send({ phone: '01001234567', password: seed.DEMO_PASSWORD })).body.token;
  ai = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; }).on('end', () => { seen = JSON.parse(raw); answer(seen, res); });
  });
  await new Promise((ok) => ai.listen(0, '127.0.0.1', ok));
  C.AI_URL = `http://127.0.0.1:${ai.address().port}`;
  C.AI_TIMEOUT_MS = 200;
});
afterAll(async () => {
  ai.closeAllConnections();
  await new Promise((ok) => ai.close(ok));
  await mongoose.disconnect();
  await mongo.stop();
});

test('the AI ranks only eligible technicians and returns three with reasons', async () => {
  answer = reversed;
  const r = await recommend({ urgency: 'urgent', budget: 300 }).expect(200);
  expect(r.body).toMatchObject({ method: 'sbert', context: 'urgent' });
  expect(r.body.candidates).toHaveLength(3);
  expect(r.body.candidates[0]).toMatchObject({ matchScore: 81, reasons: ['Relevant skill: x'] });
  expect(seen).toMatchObject({ budget: 300, urgency: 'urgent' });
  expect(seen.candidates).toHaveLength(4); // Youssef Nabil is free tomorrow, Ramy Nasser is not verified
  expect(seen.candidates.every((c) => c.available_in_days === 0 && c.verified)).toBe(true);
});

test.each([
  ['answers too late', () => {}],
  ['returns an error', (_, res) => { res.statusCode = 500; res.end('{}'); }],
  ['returns rubbish', (_, res) => res.end('<html>')],
])('fixed-weight ranking takes over when the AI %s', async (_, behaviour) => {
  answer = behaviour;
  const r = await recommend({ budget: 160 }).expect(200);
  expect(r.body.method).toBe('fixed');
  const scores = r.body.candidates.map((c) => c.matchScore);
  expect(scores).toHaveLength(3);
  expect(scores).toEqual([...scores].sort((a, b) => b - a));
  for (const c of r.body.candidates) expect(c.warnings.length > 0).toBe(c.diagnosticFee > 160);
});

test('nobody eligible: empty list with a message, and the AI is not asked', async () => {
  seen = null;
  const r = await recommend({ lat: 24.09, lng: 32.9 }).expect(200); // Aswan
  expect(r.body.candidates).toEqual([]);
  expect(r.body.message).toMatch(/No technician/);
  expect(seen).toBeNull();
});

test('a technician who declined can be left out', async () => {
  answer = reversed;
  const all = await recommend({});
  const r = await recommend({ exclude: [all.body.candidates[0].id] });
  expect(names(r)).not.toContain(names(all)[0]);
});

test('bad input is refused', async () => {
  await recommend({ text: ' ' }).expect(400);
  await recommend({ budget: -5 }).expect(400);
  await recommend({ urgency: 'now' }).expect(400);
  await recommend({ lat: null }).expect(400);
  await request(app).post('/api/matches/recommend').send({}).expect(401);
});

test('booking respects availability and records what was recommended', async () => {
  const at = (days) => new Date(Date.now() + days * 864e5).toISOString();
  const order = async (slot) => (await post('/api/requests', { category: 'carpentry', description: 'Build custom shelves', lat, lng, slot, budget: 250, urgency: 'standard' }).expect(201)).body._id;
  const { candidates } = (await request(app).get('/api/matches').query({ category: 'carpentry', lat, lng })).body;
  const fathy = candidates.find((c) => c.name === 'Fathy Mansour'); // free in three days
  expect(fathy.availableInDays).toBe(3);
  await post('/api/bookings', { requestId: await order(at(1)), technicianId: fathy.id }).expect(409);
  const requestId = await order(at(4));
  await post('/api/bookings', { requestId, technicianId: fathy.id, recommendation: { position: 99, score: 80 } }).expect(400);
  const b = (await post('/api/bookings', { requestId, technicianId: fathy.id, recommendation: { position: 1, score: 80, context: 'standard', method: 'sbert' } }).expect(201)).body;
  expect((await Booking.findById(b._id)).recommendation).toMatchObject({ position: 1, score: 80 });
  await request(app).patch(`/api/bookings/${b._id}/slot`).set('Authorization', `Bearer ${token}`).send({ slot: at(1) }).expect(409);
});
