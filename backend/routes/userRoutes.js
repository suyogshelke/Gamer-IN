import { Router } from 'express';
import { body } from 'express-validator';
import * as users from '../controllers/userController.js';
import * as follows from '../controllers/followController.js';
import * as safety from '../controllers/safetyController.js';
import * as gamingAccounts from '../controllers/gamingAccountController.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { uploadAvatar, uploadBanner, validateUploadedMedia } from '../middleware/upload.js';

const router = Router();

const profileRules = [
  body('displayName').optional().trim().isLength({ max: 40 }).withMessage('Display name is too long'),
  body('bio').optional().trim().isLength({ max: 300 }).withMessage('Bio must be 300 characters or fewer'),
  body('location').optional().trim().isLength({ max: 60 }).withMessage('Location is too long'),
  body('platforms').optional().isArray().withMessage('Platforms must be a list'),
  body('genres').optional().isArray().withMessage('Genres must be a list'),
];

// --- Discovery (literal paths must be declared before /:username) ---------
router.get('/suggested', optionalAuth, users.getSuggestedUsers);
router.get('/creators', optionalAuth, users.getCreators);
router.get('/presence', optionalAuth, users.getPresence);

// --- The signed-in user's own profile ------------------------------------
router.put('/me', protect, profileRules, validate, users.updateProfile);
router.put('/me/presence', protect, users.updatePresence);
router.put('/me/avatar', protect, uploadAvatar, validateUploadedMedia('avatars'), users.updateAvatar);
router.put('/me/banner', protect, uploadBanner, validateUploadedMedia('banners'), users.updateBanner);
router.get('/me/bookmarks', protect, users.getMySavedPosts);
router.get('/me/safety', protect, safety.getMySafety);
router.get('/me/creator-analytics', protect, users.getCreatorAnalytics);
router.get('/me/gaming-accounts', protect, gamingAccounts.getMyGamingAccounts);
router.get('/me/gaming-accounts/steam/openid-url', protect, gamingAccounts.getSteamOpenIdUrl);
router.put('/me/gaming-accounts/ranks', protect, gamingAccounts.updateGamingRanks);
router.post('/me/gaming-accounts/:provider/link', protect, gamingAccounts.linkGamingAccount);
router.post('/me/gaming-accounts/:provider/verify', protect, gamingAccounts.verifyGamingAccount);
router.post('/me/gaming-accounts/twitch/live', protect, gamingAccounts.updateTwitchLiveStatus);
router.delete('/me/gaming-accounts/:provider', protect, gamingAccounts.unlinkGamingAccount);
router.delete('/me', protect, users.deleteMyAccount);

// Gaming identity
router.post('/me/favorites/:gameId', protect, users.addFavoriteGame);
router.delete('/me/favorites/:gameId', protect, users.removeFavoriteGame);
router.put('/me/currently-playing', protect, users.setCurrentlyPlaying);
router.delete('/me/currently-playing', protect, users.clearCurrentlyPlaying);

// --- Follow & safety graph (by id) --------------------------------------
router.post('/:id/follow', protect, follows.followUser);
router.delete('/:id/follow', protect, follows.unfollowUser);
router.post('/:id/block', protect, safety.blockUser);
router.delete('/:id/block', protect, safety.unblockUser);
router.post('/:id/mute', protect, safety.muteUser);
router.delete('/:id/mute', protect, safety.unmuteUser);

// --- Public profile reads (by username, because that's what URLs show) ---
router.get('/:username', optionalAuth, users.getProfile);
router.get('/:username/posts', optionalAuth, users.getUserPosts);
router.get('/:username/followers', optionalAuth, follows.getFollowers);
router.get('/:username/following', optionalAuth, follows.getFollowing);
router.get('/:username/achievements', optionalAuth, users.getUserAchievements);
router.get('/:username/communities', optionalAuth, users.getUserCommunities);
router.get('/:username/activity', optionalAuth, users.getUserActivity);

export default router;
