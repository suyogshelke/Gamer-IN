import { Router } from 'express';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';
import * as chat from '../controllers/chatController.js';
import { protect } from '../middleware/auth.js';
import { uploadChatMedia, enforceImageSize, validateUploadedMedia } from '../middleware/upload.js';
import validate from '../middleware/validate.js';

const router = Router();

const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Slow down a little - message rate limit reached' },
});

router.use(protect);

router.get('/', chat.listChats);
router.get('/users', chat.searchChatUsers);
router.get('/unread-count', chat.getUnreadChatCount);
router.post('/with/:userId', chat.openConversation);
router.get('/:id/messages', chat.getConversationMessages);
router.post(
  '/:id/messages',
  messageLimiter,
  uploadChatMedia,
  enforceImageSize,
  validateUploadedMedia('posts'),
  chat.sendDirectMessage
);
router.post(
  '/:id/messages/:messageId/react',
  messageLimiter,
  chat.reactToDirectMessage
);
router.put('/:id/read', chat.markConversationRead);

export default router;

