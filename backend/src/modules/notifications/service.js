// FR-NOT: in-app alerts. Clients poll GET /api/notifications (web push is future work).
const { Notification } = require('../../models');

const notify = (user, text, booking) => Notification.create({ user, text, booking });

module.exports = { notify };
