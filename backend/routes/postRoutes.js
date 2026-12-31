import { Router } from 'express';
import { body } from 'express-validator';
import * as posts from '../controllers/postController.js';
import * as comments from '../controllers/commentController.js';
import * as bookmarks from '../controllers/bookmarkController.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { uploadPostMedia, enforceImageSize, validateUploadedMedia } from '../middleware/upload.js';

const router = Router();

// --- Feeds (literal path before /:id) ------------------------------------
router.get('/feed', protect, posts.getFeed);

router
  .route('/')
  .get(optionalAuth, posts.listPosts)
  .post(protect, uploadPostMedia, enforceImageSize, validateUploadedMedia('posts'), posts.createPost);

// --- A single post -------------------------------------------------------
router
  .route('/:id')
  .get(optionalAuth, posts.getPost)
  .put(
    protect,
    [body('content').optional().isLength({ max: 2000 }).withMessage('Post is too long')],
    validate,
    posts.updatePost
  )
  .delete(protect, posts.deletePost);

router.route('/:id/like').post(protect, posts.likePost).delete(protect, posts.unlikePost);
router.post('/:id/vote', protect, posts.votePoll);
router.route('/:id/bookmark').post(protect, bookmarks.bookmarkPost).delete(protect, bookmarks.unbookmarkPost);
router.get('/:id/likes', optionalAuth, posts.getPostLikes);
router.post('/:id/view', posts.registerView);

// --- Comments on a post --------------------------------------------------
router
  .route('/:postId/comments')
  .get(optionalAuth, comments.getComments)
  .post(
    protect,
    [body('content').trim().isLength({ min: 1, max: 1000 }).withMessage('Comment must be 1-1000 characters')],
    validate,
    comments.createComment
  );

export default router;
