const router = require('express').Router();
const { auth } = require('../../shared/middleware/auth');
const notificationController = require('./notification.controller');

router.get('/', auth, notificationController.getNotifications);
router.put('/read-all', auth, notificationController.markAllAsRead);
router.put('/:id/read', auth, notificationController.markAsRead);

module.exports = router;
