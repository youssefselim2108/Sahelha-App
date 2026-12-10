// Demo technicians (mock data, SRS C3 / A12). Same people as the clickable prototype.
const bcrypt = require('bcryptjs');
const { Technician, User } = require('./models');

const MAADI = { lat: 29.9602, lng: 31.2569 };

// jobs, rating, on-time %, cancel %, repeat %: as shown in the prototype
const TECHS = [
  { name: 'Ahmed Salah', areas: ['Maadi', 'New Cairo', 'Nasr City'], trades: ['ac'], years: 9, fee: 180, jobs: 412, rating: 4.8, ontime: 96, cancel: 2, repeat: 41, off: [0.012, 0.015] },
  { name: 'Mostafa Hassan', areas: ['Maadi', 'Heliopolis', 'Nasr City'], trades: ['ac'], years: 6, fee: 150, jobs: 238, rating: 4.6, ontime: 91, cancel: 4, repeat: 33, off: [0.010, -0.012] },
  { name: 'Karim Adel', areas: ['Maadi', 'Dokki', 'Sheikh Zayed'], trades: ['ac', 'appliances'], years: 12, fee: 250, jobs: 689, rating: 4.9, ontime: 97, cancel: 1, repeat: 52, off: [-0.030, 0.028] },
  { name: 'Youssef Nabil', areas: ['Maadi'], trades: ['ac'], years: 2, fee: 100, jobs: 3, rating: 5.0, ontime: 100, cancel: 0, repeat: 0, off: [0.008, 0.009] },
  { name: 'Hany Fawzy', areas: ['Maadi', 'Dokki'], trades: ['plumbing'], years: 8, fee: 150, jobs: 301, rating: 4.7, ontime: 93, cancel: 3, repeat: 38, off: [0.005, 0.02] },
  { name: 'Sameh Ali', areas: ['Maadi'], trades: ['electrical'], years: 5, fee: 120, jobs: 140, rating: 4.4, ontime: 85, cancel: 6, repeat: 22, off: [-0.01, -0.01] },
];

function toStats(t) {
  const accepted = Math.round(t.jobs / (1 - t.cancel / 100));
  const ratingCount = Math.round(t.jobs * 0.8);
  return {
    acceptedJobs: accepted,
    completedJobs: t.jobs,
    techCancellations: accepted - t.jobs,
    onTimeArrivals: Math.round((t.jobs * t.ontime) / 100),
    ratingSum: Math.round(t.rating * ratingCount),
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
  const techUsers = await User.insertMany(TECHS.map((t, i) => ({ name: t.name, phone: `0111000000${i}`, role: 'technician', passwordHash })));
  await User.insertMany(PEOPLE.map((p) => ({ ...p, passwordHash })));
  await Technician.insertMany(TECHS.map((t, i) => ({ user: techUsers[i]._id,
    name: t.name, trades: t.trades, years: t.years, areas: t.areas, diagnosticFee: t.fee, radiusKm: 15, verified: true,
    base: { lat: MAADI.lat + t.off[0], lng: MAADI.lng + t.off[1] }, stats: toStats(t),
  })));
  console.log(`Seeded ${TECHS.length} technicians`);
}

module.exports = seed;
module.exports.MAADI = MAADI;
module.exports.DEMO_PASSWORD = DEMO_PASSWORD;
module.exports.PEOPLE = PEOPLE;
