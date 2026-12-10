const path = require('path');
const express = require('express');
const { errorHandler } = require('./errors');

const app = express();

// The prototype UI, served from the same origin so it can call /api without CORS.
const UI = path.join(__dirname, '..', '..');
app.get('/', (req, res) => res.sendFile(path.join(UI, 'index.html')));
app.use('/css', express.static(path.join(UI, 'css')));
app.use('/js', express.static(path.join(UI, 'js')));

// Job photos are small data URLs; every other body stays under 50 kB
app.post(['/api/bookings/:id/photos', '/api/technicians/me/documents'], express.json({ limit: '4mb' }));
app.use(express.json({ limit: '50kb' }));
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./modules/auth/routes'));
app.use('/api/requests', require('./modules/requests/routes'));
app.use('/api/matches', require('./modules/matching/routes'));
app.use('/api/bookings', require('./modules/bookings/routes'));
app.use('/api/admin', require('./modules/admin/routes'));
app.use('/api/technicians', require('./modules/technicians/routes'));
app.use('/api/notifications', require('./modules/notifications/routes'));
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

module.exports = app;
