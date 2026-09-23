import { Router } from 'express';
import * as notifications from '../controllers/notificationController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

// Every notification route is private.
router.use(protect);

router.route('/').get(notifications.listNotifications).delete(notifications.clearAll);
router.get('/unread-count', notifications.getUnreadCount);
router.put('/read-all', notifications.markAllRead);
router.put('/:id/read', notifications.markRead);
router.delete('/:id', notifications.deleteNotification);

export default router;
