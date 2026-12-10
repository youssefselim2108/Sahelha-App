const router = require('express').Router();
const { Notification } = require('../../models');
const { wrap } = require('../../errors');
const { guard } = require('../../guard');

router.use(guard());

// Latest 30 alerts plus the unread count (the bell badge)
router.get('/', wrap(async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ user: req.user.id }).sort({ createdAt: -1 }).limit(30).lean(),
    Notification.countDocuments({ user: req.user.id, read: false }),
  ]);
  res.json({ items, unread });
}));

router.post('/read', wrap(async (req, res) => {
  await Notification.updateMany({ user: req.user.id, read: false }, { read: true });
  res.json({ unread: 0 });
}));

module.exports = router;
