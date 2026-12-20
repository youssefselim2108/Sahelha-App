// Full job from request to review: FR-QUO (reject, revise, invoice), FR-HIS (photos, history),
// FR-REV (one rating per booking), FR-NOT (alerts), FR-MSG (chat), reschedule and the technician profile.
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const seed = require('../src/seed');

let mongo, cust, ahmed, admin, booking;
const { lat, lng } = seed.MAADI;
const api = (method, url, token) => request(app)[method](url).set('Authorization', `Bearer ${token}`);
const login = async (phone) => (await request(app).post('/api/auth/login').send({ phone, password: seed.DEMO_PASSWORD }).expect(200)).body.token;
const inDays = (d) => new Date(Date.now() + d * 864e5).toISOString();
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const move = (token, to) => api('patch', `/api/bookings/${booking._id}/status`, token).send({ to });
const alerts = async (token) => (await api('get', '/api/notifications', token).expect(200)).body;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await seed();
  [cust, ahmed, admin] = await Promise.all([login('01001234567'), login('01110000000'), login('01000000000')]);
  const req = (await api('post', '/api/requests', cust).send({ category: 'ac', description: 'Water leaking from the indoor unit', lat, lng, slot: inDays(1) }).expect(201)).body;
  const ahmedId = (await request(app).get('/api/matches').query({ category: 'ac', lat, lng })).body.candidates.find((c) => c.name === 'Ahmed Salah').id;
  booking = (await api('post', '/api/bookings', cust).send({ requestId: req._id, technicianId: ahmedId }).expect(201)).body;
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

test('FR-NOT: the technician is alerted about the new request; reading clears the badge', async () => {
  const a = await alerts(ahmed);
  expect(a.unread).toBe(1);
  expect(a.items[0].text).toMatch(/New job request/);
  await api('post', '/api/notifications/read', ahmed).expect(200);
  expect((await alerts(ahmed)).unread).toBe(0);
});

test('mine lists the booking with both names and the technician figures', async () => {
  const [b] = (await api('get', '/api/bookings/mine', ahmed).expect(200)).body;
  expect(b.customer.name).toBe('Nour Hassan');
  expect(b.technician.name).toBe('Ahmed Salah');
  expect(b.technician.stats).toBeUndefined();
  expect(b.request.description).toMatch(/leaking/);
});

test('FR-BOK: the customer can reschedule before the technician sets off, not into the past', async () => {
  await api('patch', `/api/bookings/${booking._id}/slot`, cust).send({ slot: '2020-01-01' }).expect(400);
  const slot = inDays(2);
  const r = await api('patch', `/api/bookings/${booking._id}/slot`, cust).send({ slot }).expect(200);
  expect(r.body.request.slot).toBe(slot);
  await api('patch', `/api/bookings/${booking._id}/slot`, ahmed).send({ slot: inDays(3) }).expect(403);
});

test('FR-MSG: chat opens once the job is accepted, and the other side is alerted', async () => {
  await api('post', `/api/bookings/${booking._id}/messages`, cust).send({ text: 'Hi' }).expect(409);
  await move(ahmed, 'Assigned').expect(200);
  await api('post', `/api/bookings/${booking._id}/messages`, cust).send({ text: 'The gate code is 12' }).expect(201);
  await api('post', `/api/bookings/${booking._id}/messages`, ahmed).send({ text: '' }).expect(400);
  const msgs = (await api('get', `/api/bookings/${booking._id}/messages`, ahmed).expect(200)).body;
  expect(msgs.map((m) => m.text)).toEqual(['The gate code is 12']);
  expect((await alerts(ahmed)).items[0].text).toMatch(/New message from Nour/);
  expect((await alerts(cust)).items.some((n) => /accepted your job/.test(n.text))).toBe(true);
});

test('FR-QUO: reject then a revised quote; FR-HIS: photos only at the right step', async () => {
  await move(ahmed, 'OnTheWay').expect(200);
  await api('post', `/api/bookings/${booking._id}/photos`, ahmed).send({ kind: 'before', image: PNG }).expect(409); // not arrived yet
  await move(ahmed, 'Arrived').expect(200);
  await api('post', `/api/bookings/${booking._id}/photos`, ahmed).send({ kind: 'before', image: 'not an image' }).expect(400);
  await api('post', `/api/bookings/${booking._id}/photos`, ahmed).send({ kind: 'before', image: PNG }).expect(200);
  await api('post', `/api/bookings/${booking._id}/photos`, ahmed).send({ kind: 'after', image: PNG }).expect(409);

  const items = [{ label: 'Diagnostic fee', amount: 180 }, { label: 'Parts', amount: 300 }];
  await api('post', `/api/bookings/${booking._id}/quote`, ahmed).send({ items }).expect(200);
  await api('post', `/api/bookings/${booking._id}/quote/reject`, cust).expect(200);
  await api('post', `/api/bookings/${booking._id}/quote/approve`, cust).expect(409); // nothing waiting now
  await move(ahmed, 'ServiceStarted').expect(409); // BR-02 still holds
  const v2 = await api('post', `/api/bookings/${booking._id}/quote`, ahmed).send({ items: [items[0], { label: 'Parts', amount: 200 }] }).expect(200);
  expect(v2.body.quote).toMatchObject({ version: 2, total: 380, rejected: false });
  await api('post', `/api/bookings/${booking._id}/quote/approve`, cust).expect(200);
  await api('post', `/api/bookings/${booking._id}/quote`, ahmed).send({ items }).expect(409); // approved quotes are final
  await move(ahmed, 'ServiceStarted').expect(200);
  await api('post', `/api/bookings/${booking._id}/photos`, ahmed).send({ kind: 'after', image: PNG }).expect(200);
  const p = (await api('get', `/api/bookings/${booking._id}/photos`, cust).expect(200)).body;
  expect(p.before).toBe(PNG);
  expect(p.after).toBe(PNG);
});

test('FR-REV: no rating before completion; one rating per booking; it updates the technician', async () => {
  await api('post', `/api/bookings/${booking._id}/review`, cust).send({ stars: 5 }).expect(409);
  const before = (await api('get', '/api/technicians/me', ahmed).expect(200)).body;
  await move(ahmed, 'Completed').expect(200);
  expect((await alerts(cust)).items[0].text).toMatch(/finished the job/);

  await api('post', `/api/bookings/${booking._id}/review`, cust).send({ stars: 6 }).expect(400);
  await api('post', `/api/bookings/${booking._id}/review`, ahmed).send({ stars: 5 }).expect(403);
  await api('post', `/api/bookings/${booking._id}/review`, cust).send({ stars: 4, tags: ['On time'], comment: 'Fixed the leak fast' }).expect(201);
  await api('post', `/api/bookings/${booking._id}/review`, cust).send({ stars: 5 }).expect(409);

  const after = (await api('get', '/api/technicians/me', ahmed).expect(200)).body;
  expect(after.ratingCount).toBe(before.ratingCount + 1);
  expect(after.completedJobs).toBe(before.completedJobs + 1);
  expect(after.reviews[0]).toMatchObject({ stars: 4, by: 'Nour', comment: 'Fixed the leak fast' });
  const pub = (await request(app).get(`/api/technicians/${after.id}`).expect(200)).body;
  expect(pub.reviews).toHaveLength(1);
});

test('FR-QUO invoice: cash payment once; FR-HIS: history for both sides', async () => {
  const paid = (await api('post', `/api/bookings/${booking._id}/pay`, cust).expect(200)).body;
  expect(paid.paid.invoiceNo).toMatch(/^SH-\d{4}-0001$/);
  await api('post', `/api/bookings/${booking._id}/pay`, cust).expect(409);
  const [h] = (await api('get', '/api/bookings/history', cust).expect(200)).body;
  expect(h).toMatchObject({ status: 'Completed', quote: { total: 380 }, hasPhoto: { before: true, after: true }, review: { stars: 4 } });
  expect(new Date(h.warrantyUntil) > new Date()).toBe(true);
  const earn = (await api('get', '/api/bookings/history', ahmed).expect(200)).body;
  expect(earn[0].paid.invoiceNo).toBe(paid.paid.invoiceNo);
  expect((await alerts(ahmed)).items.map((n) => n.text)).toEqual(expect.arrayContaining(['Nour paid 380 EGP in cash', 'Nour rated you 4/5']));
});

test('FR-BOK: after a decline the same request can go to another technician, not back to the one who declined', async () => {
  const req = (await api('post', '/api/requests', cust).send({ category: 'ac', description: 'AC making noise', lat, lng, slot: inDays(4) }).expect(201)).body;
  const cands = (await request(app).get('/api/matches').query({ category: 'ac', lat, lng })).body.candidates;
  const [first, second] = [cands.find((c) => c.name === 'Ahmed Salah').id, cands.find((c) => c.name === 'Mostafa Hassan').id];
  const b = (await api('post', '/api/bookings', cust).send({ requestId: req._id, technicianId: first }).expect(201)).body;
  await api('patch', `/api/bookings/${b._id}/status`, ahmed).send({ to: 'Declined' }).expect(200);
  await api('post', '/api/bookings', cust).send({ requestId: req._id, technicianId: first }).expect(409);
  await api('post', '/api/bookings', cust).send({ requestId: req._id, technicianId: second }).expect(201);
  expect((await alerts(ahmed)).items.find((n) => /moved the visit/.test(n.text)).text).toMatch(/moved the visit to \w{3} \d+ \w{3}/);
});

test('technician can go offline and drops out of matching; admin sees every booking', async () => {
  await api('patch', '/api/technicians/me', ahmed).send({ online: false }).expect(200);
  const names = (await request(app).get('/api/matches').query({ category: 'ac', lat, lng })).body.candidates.map((c) => c.name);
  expect(names).not.toContain('Ahmed Salah');
  await api('patch', '/api/technicians/me', ahmed).send({ online: true }).expect(200);
  expect((await api('get', '/api/admin/bookings', admin).expect(200)).body).toHaveLength(3);
  expect((await api('get', '/api/admin/stats', admin).expect(200)).body).toMatchObject({ technicians: 23, pending: 1 });
  await api('get', '/api/admin/bookings', cust).expect(403);
});
