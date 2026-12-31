/**
 * Community moderation vocabulary. Mirrored in frontend/src/utils/constants.js -
 * keep the two in sync.
 */

export const PLATFORMS = ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'];

export const GENRES = [
  'FPS',
  'Racing',
  'RPG',
  'Open World',
  'Horror',
  'Simulation',
  'Battle Royale',
  'Sports',
  'Strategy',
  'Fighting',
  'MOBA',
  'Sandbox',
  'Adventure',
  'Survival',
];

/** post = text/image update, clip = short gameplay video (reel), achievement = unlock brag */
export const POST_KINDS = ['post', 'clip', 'achievement'];

export const VISIBILITY = ['public', 'followers', 'community'];

export const COMMUNITY_TYPES = ['game', 'platform', 'genre'];

export const COMMUNITY_ROLES = ['member', 'moderator', 'owner'];

export const NOTIFICATION_TYPES = [
  'like',
  'comment',
  'reply',
  'follow',
  'achievement',
  'community_post',
  'mention',
  'squad_invite',
  'squad_join',
  'squad_kicked',
  'system',
];

export const SQUAD_VISIBILITY = ['public', 'friends', 'followers'];

export const SQUAD_REGIONS = [
  'Any Region',
  'India / Mumbai',
  'SEA / Singapore',
  'EU West',
  'NA East',
  'NA West',
  'Middle East',
  'East Asia',
];

export const SQUAD_RANK_TIERS = [
  'Any Rank',
  'Bronze+',
  'Silver+',
  'Gold+',
  'Platinum+',
  'Diamond+',
  'Ascendant+',
  'Immortal+',
  'Global Elite',
  'Conqueror',
];

export const SQUAD_ROLES = [
  'Entry',
  'IGL',
  'Support',
  'Sniper',
  'Controller',
  'Duelist',
  'Flex',
  'Tank',
  'Healer',
];

export const CHAT_REACTIONS = ['👍', '🔥', '😂', '❤️', '🎯', '🎮'];

export const ACHIEVEMENT_CATEGORIES = ['social', 'content', 'community', 'gaming', 'milestone'];

export const ACHIEVEMENT_RARITIES = ['common', 'rare', 'epic', 'legendary'];

/** Why a post might be reported. */
export const REPORT_REASONS = [
  'spam',
  'harassment',
  'hate',
  'violence',
  'sexual',
  'misinformation',
  'other',
];

/** Triage states for the moderation queue. */
export const REPORT_STATUSES = ['pending', 'resolved', 'dismissed'];

/** Number of distinct-user reports before a post is auto-hidden pending review. */
export const AUTO_HIDE_REPORT_THRESHOLD = 3;

/** Suspensions carry a reason for the audit trail and the banned screen. */
export const SUSPENSION_REASONS = [
  'spam',
  'harassment',
  'hate',
  'sexual content',
  'other',
];

/** Reputation awarded for each action. Tuned so posting beats spam-liking. */
export const REPUTATION = {
  POST_CREATED: 5,
  CLIP_CREATED: 8,
  LIKE_RECEIVED: 2,
  COMMENT_RECEIVED: 3,
  FOLLOWER_GAINED: 10,
  ACHIEVEMENT_UNLOCKED: 25,
  COMMUNITY_JOINED: 2,
};

export const USER_ROLES = ['user', 'creator', 'admin'];

export default {
  PLATFORMS,
  GENRES,
  POST_KINDS,
  VISIBILITY,
  COMMUNITY_TYPES,
  COMMUNITY_ROLES,
  NOTIFICATION_TYPES,
  SQUAD_VISIBILITY,
  SQUAD_REGIONS,
  SQUAD_RANK_TIERS,
  SQUAD_ROLES,
  CHAT_REACTIONS,
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_RARITIES,
  REPORT_REASONS,
  REPORT_STATUSES,
  AUTO_HIDE_REPORT_THRESHOLD,
  SUSPENSION_REASONS,
  REPUTATION,
  USER_ROLES,
};
