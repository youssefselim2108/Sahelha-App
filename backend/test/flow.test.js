// End-to-end flow of the 40% milestone: sign in → request → match → book → quote → complete
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const seed = require('../src/seed');
const { StatusEvent, Technician } = require('../src/models');

let mongo, cust, ahmed, admin;
const { lat, lng } = seed.MAADI;
const api = (method, url, token) => request(app)[method](url).set('Authorization', `Bearer ${token}`);
const login = async (phone) => (await request(app).post('/api/auth/login').send({ phone, password: seed.DEMO_PASSWORD }).expect(200)).body.token;
const tomorrow = () => new Date(Date.now() + 864e5).toISOString();

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await seed();
  cust = await login('01001234567');
  admin = await login('01000000000');
  ahmed = await login('01110000000'); // Ahmed Salah, AC
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe('D04 authentication', () => {
  test('register, sign in, /me; wrong password and duplicates are refused', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Mona Adel', phone: '01234567890', password: 'longenough' }).expect(201);
    expect(r.body.user.role).toBe('customer');
    expect(r.body.user.passwordHash).toBeUndefined();
    expect((await api('get', '/api/auth/me', r.body.token).expect(200)).body.user.name).toBe('Mona Adel');
    await request(app).post('/api/auth/register').send({ name: 'X', phone: '01234567890', password: 'longenough' }).expect(409);
    await request(app).post('/api/auth/login').send({ phone: '01234567890', password: 'wrong-pass' }).expect(401);
  });

  test('admin cannot self-register; bad phone and short password rejected', async () => {
    await request(app).post('/api/auth/register').send({ name: 'X', phone: '01234567891', password: 'longenough', role: 'admin' }).expect(400);
    await request(app).post('/api/auth/register').send({ name: 'X', phone: '12345', password: 'longenough' }).expect(400);
    await request(app).post('/api/auth/register').send({ name: 'X', phone: '01234567892', password: 'short' }).expect(400);
  });

  test('role guard: no token → 401, wrong role → 403', async () => {
    await request(app).get('/api/requests/mine').expect(401);
    await api('get', '/api/requests/mine', ahmed).expect(403);
    await api('get', '/api/admin/technicians', cust).expect(403);
  });
});

describe('FR-VER: a new technician is hidden until the admin verifies them', () => {
  test('register technician → not matched → verified → matched', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Tarek Fathy', phone: '01555555555', password: 'longenough', role: 'technician',
      technician: { trades: ['painting'], years: 4, lat, lng, radiusKm: 10, diagnosticFee: 120 } }).expect(201);
    const tarek = (await request(app).post('/api/auth/login').send({ phone: '01555555555', password: 'longenough' })).body.token;
    const before = (await request(app).get('/api/matches').query({ category: 'painting', lat, lng })).body.candidates;
    expect(before).toEqual([]);
    const queue = (await api('get', '/api/admin/technicians?pending=1', admin).expect(200)).body;
    await api('patch', `/api/admin/technicians/${queue[0]._id}/verify`, admin).send({ verified: true }).expect(409); // no ID photos yet
    const id = 'data:image/png;base64,iVBORw0KGgo=';
    await api('post', '/api/technicians/me/documents', tarek).send({ front: id, back: 'nope' }).expect(400);
    await api('post', '/api/technicians/me/documents', tarek).send({ front: id, back: id }).expect(200);
    expect((await api('get', `/api/admin/technicians/${queue[0]._id}/documents`, admin).expect(200)).body.back).toBe(id);
    await api('patch', `/api/admin/technicians/${queue[0]._id}/verify`, admin).send({ verified: true }).expect(200);
    const after = (await request(app).get('/api/matches').query({ category: 'painting', lat, lng })).body.candidates;
    expect(after.map((c) => c.name)).toEqual(['Tarek Fathy']);
  });
});

describe('D05 booking with the status machine and quotation rule', () => {
  let req, booking;

  test('AI classify falls back to manual choice when the classifier is down (FR-AI-03)', async () => {
    const r = await api('post', '/api/requests/classify', cust).send({ text: 'My AC is not cooling' }).expect(200);
    expect(r.body).toHaveProperty('category'); // null when the Python service is not running
  });

  test('create a request; past slots and unknown categories are refused', async () => {
    await api('post', '/api/requests', cust).send({ category: 'cleaning', description: 'x', lat, lng, slot: tomorrow() }).expect(400);
    await api('post', '/api/requests', cust).send({ category: 'ac', description: 'x', lat, lng, slot: '2020-01-01' }).expect(400);
    req = (await api('post', '/api/requests', cust).send({ category: 'ac', description: 'AC not cooling', lat, lng, slot: tomorrow() }).expect(201)).body;
    expect((await api('get', '/api/requests/mine', cust)).body).toHaveLength(1);
  });

  test('book a matched technician; a plumber or a second booking is refused', async () => {
    const { candidates } = (await request(app).get('/api/matches').query({ category: 'ac', lat, lng })).body;
    const id = candidates.find((c) => c.name === 'Ahmed Salah').id;
    const plumber = await Technician.findOne({ name: 'Hany Fawzy' });
    await api('post', '/api/bookings', cust).send({ requestId: req._id, technicianId: plumber._id }).expect(409);
    booking = (await api('post', '/api/bookings', cust).send({ requestId: req._id, technicianId: id }).expect(201)).body;
    expect(booking.status).toBe('Confirmed');
    await api('post', '/api/bookings', cust).send({ requestId: req._id, technicianId: id }).expect(409);
    expect((await api('get', '/api/bookings/mine', ahmed)).body).toHaveLength(1);
  });

  test('BR-01: illegal jumps are refused; BR-02: no start without an approved quote', async () => {
    const move = (token, to) => api('patch', `/api/bookings/${booking._id}/status`, token).send({ to });
    await move(ahmed, 'Completed').expect(409); // jump
    await move(cust, 'Assigned').expect(409); // customer cannot accept for the technician
    await move(ahmed, 'Assigned').expect(200);
    await move(ahmed, 'OnTheWay').expect(200);
    await move(ahmed, 'Arrived').expect(200);
    await move(ahmed, 'ServiceStarted').expect(409); // BR-02
    const q = await api('post', `/api/bookings/${booking._id}/quote`, ahmed).send({ items: [{ label: 'Diagnostic fee', amount: 180 }, { label: 'Gas refill', amount: 350 }] }).expect(200);
    expect(q.body.quote.total).toBe(530); // server computes the total
    await api('post', `/api/bookings/${booking._id}/quote/approve`, cust).expect(200);
    await move(ahmed, 'ServiceStarted').expect(200);
    await move(cust, 'Cancelled').expect(409); // BR-05
    await move(ahmed, 'Completed').expect(200);
    const events = await StatusEvent.find({ booking: booking._id }).sort({ at: 1 });
    expect(events.map((e) => e.to)).toEqual(['Confirmed', 'Assigned', 'OnTheWay', 'Arrived', 'ServiceStarted', 'Completed']);
  });

  test('another customer cannot see the booking; bad ids are 400 not 500', async () => {
    const other = (await request(app).post('/api/auth/register').send({ name: 'Omar', phone: '01099999999', password: 'longenough' })).body.token;
    await api('get', `/api/bookings/${booking._id}`, other).expect(404);
    await api('get', '/api/bookings/not-an-id', cust).expect(400);
  });
});
