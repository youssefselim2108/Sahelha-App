// Demo technicians (mock data, SRS C3 / A12): the 24 simulated profiles in ai/data/technicians.csv, so the app and
// the AI evaluation use the same people. Names and job history are added here; the CSV carries neither.
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Technician, User } = require('./models');

const DATA = path.join(__dirname, '..', '..', 'ai', 'data');
const PLACES = JSON.parse(fs.readFileSync(path.join(DATA, 'districts.json'), 'utf8'));
const MAADI = PLACES.Maadi;
const DAYS = { today: 0, tomorrow: 1, this_week: 3 };
const NAMES = ['Ahmed Salah', 'Mostafa Hassan', 'Karim Adel', 'Youssef Nabil', 'Hany Fawzy', 'Sameh Ali', 'Tamer Lotfy', 'Wael Samir',
  'Ibrahim Zaki', 'Ashraf Galal', 'Ramy Nasser', 'Hossam Eid', 'Magdy Anwar', 'Sherif Kamal', 'Nader Fouad', 'Khaled Sobhy',
  'Amr Shawky', 'Gamal Reda', 'Fathy Mansour', 'Bassem Younis', 'Adel Morsy', 'Samy Habib', 'Medhat Aziz', 'Walid Rostom'];
// Mock job history for the main demo accounts. Everyone else is "New": no reliability score is invented for them.
const HISTORY = {
  T01: { jobs: 412, ontime: 96, cancel: 2, repeat: 41 }, T02: { jobs: 238, ontime: 91, cancel: 4, repeat: 33 },
  T03: { jobs: 689, ontime: 97, cancel: 1, repeat: 52 }, T05: { jobs: 301, ontime: 93, cancel: 3, repeat: 38 },
  T06: { jobs: 140, ontime: 85, cancel: 6, repeat: 22 },
};
const NO_JOBS = { jobs: 0, ontime: 0, cancel: 0, repeat: 0 }; // not verified yet, so never booked
const NEW_JOBS = { jobs: 3, ontime: 100, cancel: 0, repeat: 0 }; // under 5 jobs, so shown as "New"

// The CSV has no quoted fields: lists use ";" and "|"
function readCsv(file) {
  const [head, ...rows] = fs.readFileSync(path.join(DATA, file), 'utf8').trim().split(/\r?\n/).map((l) => l.split(','));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

function toStats(t) {
  const accepted = Math.round(t.jobs / (1 - t.cancel / 100));
  const ratingCount = Math.ceil(t.jobs * 0.8);
  return {
    acceptedJobs: accepted,
    completedJobs: t.jobs,
    techCancellations: accepted - t.jobs,
    onTimeArrivals: Math.round((t.jobs * t.ontime) / 100),
    ratingSum: t.rating * ratingCount,
    ratingCount,
    repeatCustomers: Math.round((t.jobs * t.repeat) / 100),
  };
}

// Demo logins (mock data). Every demo account uses the password below.
const DEMO_PASSWORD = 'sahelha123';
const PEOPLE = [
  { name: 'Nour Hassan', phone: '01001234567', role: 'customer', area: 'Maadi' },
  { name: 'Platform Admin', phone: '01000000000', role: 'admin' },
];

async function seed() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const techs = readCsv('technicians.csv');
  const phone = (i) => `0111${String(i).padStart(7, '0')}`;
  const techUsers = await User.insertMany(techs.map((t, i) => ({ name: NAMES[i], phone: phone(i), role: 'technician', passwordHash })));
  await User.insertMany(PEOPLE.map((p) => ({ ...p, passwordHash })));
  await Technician.insertMany(techs.map((t, i) => ({
    user: techUsers[i]._id, name: NAMES[i], trades: t.trade.split('|'), skills: t.skills.split(';'), years: Number(t.experience),
    areas: [t.district], diagnosticFee: Number(t.fee), radiusKm: 20, availableInDays: DAYS[t.availability], verified: t.verified === 'yes',
    base: { lat: PLACES[t.district].lat + (i % 3) * 0.006, lng: PLACES[t.district].lng + (i % 4) * 0.005 }, // not all on one spot
    stats: toStats({ ...(t.verified === 'yes' ? HISTORY[t.technician_id] || NEW_JOBS : NO_JOBS), rating: Number(t.rating) }),
  })));
  console.log(`Seeded ${techs.length} technicians`);
}

module.exports = seed;
module.exports.MAADI = MAADI;
module.exports.DEMO_PASSWORD = DEMO_PASSWORD;
module.exports.PEOPLE = PEOPLE;
