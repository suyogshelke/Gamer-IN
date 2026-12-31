import api from './api.js';

/**
 * Every API call the app makes, grouped by resource. Each function returns the
 * already-unwrapped payload (see services/api.js), so components can write:
 *   const { items } = await postsApi.feed();
 *
 * FormData bodies (avatar, banner, post media) set their own multipart header;
 * axios fills in the boundary automatically when we hand it a FormData.
 */

// --- Auth ------------------------------------------------------------------
export const authApi = {
  providers: () => api.get('/auth/providers'),
  register: (payload) => api.post('/auth/register', payload),
  login: (payload) => api.post('/auth/login', payload),
  login2fa: (payload) => api.post('/auth/login/2fa', payload),
  googleUrl: (origin) => api.get('/auth/google/url', { params: { origin } }),
  googleExchange: (code) => api.post('/auth/google/exchange', { code }),
  googleToken: (idToken) => api.post('/auth/google', { idToken }),
  completeOnboardingProfile: (payload) => api.put('/auth/onboarding/profile', payload),
  updateOnboardingStep: (step) => api.put('/auth/onboarding/step', { step }),
  sendEmailVerifyOtp: (payload) => api.post('/auth/verify/email/send', payload),
  confirmEmailVerifyOtp: (payload) => api.post('/auth/verify/email/confirm', payload),
  logout: () => api.post('/auth/logout'),
  logoutAll: (payload) => api.post('/auth/logout-all', payload),
  setup2fa: () => api.post('/auth/2fa/setup'),
  enable2fa: (payload) => api.post('/auth/2fa/verify', payload),
  disable2fa: (payload) => api.post('/auth/2fa/disable', payload),
  me: () => api.get('/auth/me'),
  changePassword: (payload) => api.put('/auth/password', payload),
  checkUsername: (username) => api.get('/auth/check-username', { params: { username } }),
  forgotPassword: (payload) => api.post('/auth/forgot-password', payload),
  resetPassword: (payload) => api.post('/auth/reset-password', payload),
};

// --- Users / profiles ------------------------------------------------------
export const usersApi = {
  profile: (username) => api.get(`/users/${username}`),
  posts: (username, params) => api.get(`/users/${username}/posts`, { params }),
  followers: (username, params) => api.get(`/users/${username}/followers`, { params }),
  following: (username, params) => api.get(`/users/${username}/following`, { params }),
  achievements: (username) => api.get(`/users/${username}/achievements`),
  communities: (username) => api.get(`/users/${username}/communities`),
  activity: (username, params) => api.get(`/users/${username}/activity`, { params }),
  suggested: (params) => api.get('/users/suggested', { params }),
  creators: (params) => api.get('/users/creators', { params }),
  presence: (ids) => api.get('/users/presence', { params: { ids: (ids || []).join(',') } }),
  updatePresence: (payload) => api.put('/users/me/presence', payload),

  updateProfile: (payload) => api.put('/users/me', payload),
  updateAvatar: (formData) => api.put('/users/me/avatar', formData),
  updateBanner: (formData) => api.put('/users/me/banner', formData),
  deleteAccount: (payload) => api.delete('/users/me', { data: payload }),
  addFavorite: (gameId) => api.post(`/users/me/favorites/${gameId}`),
  removeFavorite: (gameId) => api.delete(`/users/me/favorites/${gameId}`),
  setCurrentlyPlaying: (payload) => api.put('/users/me/currently-playing', payload),
  clearCurrentlyPlaying: () => api.delete('/users/me/currently-playing'),

  follow: (userId) => api.post(`/users/${userId}/follow`),
  unfollow: (userId) => api.delete(`/users/${userId}/follow`),

  safety: () => api.get('/users/me/safety'),
  creatorAnalytics: (params) => api.get('/users/me/creator-analytics', { params }),
  gamingAccounts: () => api.get('/users/me/gaming-accounts'),
  steamOpenIdUrl: (origin) => api.get('/users/me/gaming-accounts/steam/openid-url', { params: { origin } }),
  linkGamingAccount: (provider, handle) => api.post(`/users/me/gaming-accounts/${provider}/link`, { handle }),
  verifyGamingAccount: (provider, code) => api.post(`/users/me/gaming-accounts/${provider}/verify`, { code }),
  unlinkGamingAccount: (provider) => api.delete(`/users/me/gaming-accounts/${provider}`),
  updateTwitchLive: (payload) => api.post('/users/me/gaming-accounts/twitch/live', payload),
  updateGamingRanks: (ranks) => api.put('/users/me/gaming-accounts/ranks', { ranks }),
  block: (userId) => api.post(`/users/${userId}/block`),
  unblock: (userId) => api.delete(`/users/${userId}/block`),
  mute: (userId) => api.post(`/users/${userId}/mute`),
  unmute: (userId) => api.delete(`/users/${userId}/mute`),
};

// --- Posts -----------------------------------------------------------------
export const postsApi = {
  feed: (params) => api.get('/posts/feed', { params }),
  list: (params) => api.get('/posts', { params }),
  get: (id) => api.get(`/posts/${id}`),
  create: (formData, onUploadProgress) => api.post('/posts', formData, { onUploadProgress }),
  votePoll: (id, optionIndex) => api.post(`/posts/${id}/vote`, { optionIndex }),
  update: (id, payload) => api.put(`/posts/${id}`, payload),
  remove: (id) => api.delete(`/posts/${id}`),
  like: (id) => api.post(`/posts/${id}/like`),
  unlike: (id) => api.delete(`/posts/${id}/like`),
  likes: (id, params) => api.get(`/posts/${id}/likes`, { params }),
  bookmark: (id) => api.post(`/posts/${id}/bookmark`),
  unbookmark: (id) => api.delete(`/posts/${id}/bookmark`),
  bookmarks: (params) => api.get('/users/me/bookmarks', { params }),
  view: (id) => api.post(`/posts/${id}/view`),

  comments: (postId, params) => api.get(`/posts/${postId}/comments`, { params }),
  addComment: (postId, payload) => api.post(`/posts/${postId}/comments`, payload),
};

// --- Comments --------------------------------------------------------------
export const commentsApi = {
  update: (id, payload) => api.put(`/comments/${id}`, payload),
  remove: (id) => api.delete(`/comments/${id}`),
  like: (id) => api.post(`/comments/${id}/like`),
  unlike: (id) => api.delete(`/comments/${id}/like`),
};

// --- Games -----------------------------------------------------------------
export const gamesApi = {
  meta: () => api.get('/games/meta'),
  trending: (params) => api.get('/games/trending', { params }),
  list: (params) => api.get('/games', { params }),
  get: (slug) => api.get(`/games/${slug}`),
  posts: (slug, params) => api.get(`/games/${slug}/posts`, { params }),
  create: (payload) => api.post('/games', payload),
};

// --- Communities -----------------------------------------------------------
export const communitiesApi = {
  list: (params) => api.get('/communities', { params }),
  mine: () => api.get('/communities/mine'),
  get: (slug) => api.get(`/communities/${slug}`),
  posts: (slug, params) => api.get(`/communities/${slug}/posts`, { params }),
  members: (slug, params) => api.get(`/communities/${slug}/members`, { params }),
  create: (payload) => api.post('/communities', payload),
  updateSettings: (slug, payload) => api.put(`/communities/${slug}/settings`, payload),
  updateBanner: (slug, formData) => api.put(`/communities/${slug}/banner`, formData),
  removeBanner: (slug) => api.delete(`/communities/${slug}/banner`),
  pinPost: (slug, postId) => api.put(`/communities/${slug}/pins/${postId}`),
  unpinPost: (slug, postId) => api.delete(`/communities/${slug}/pins/${postId}`),
  join: (id) => api.post(`/communities/${id}/join`),
  leave: (id) => api.delete(`/communities/${id}/join`),
};

// --- Achievements ----------------------------------------------------------
export const achievementsApi = {
  list: (params) => api.get('/achievements', { params }),
  mine: () => api.get('/achievements/me'),
  sync: () => api.post('/achievements/sync'),
  get: (key) => api.get(`/achievements/${key}`),
};

// --- Notifications ---------------------------------------------------------
export const notificationsApi = {
  list: (params) => api.get('/notifications', { params }),
  unreadCount: () => api.get('/notifications/unread-count'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
  remove: (id) => api.delete(`/notifications/${id}`),
  clearAll: () => api.delete('/notifications'),
};

// --- Search / explore ------------------------------------------------------
export const searchApi = {
  query: (q, params) => api.get('/search', { params: { q, ...params } }),
  explore: () => api.get('/search/explore'),
  byTag: (tag, params) => api.get(`/search/tags/${tag}`, { params }),
};

// --- Moderation ------------------------------------------------------------
export const reportsApi = {
  create: (payload) => api.post('/reports', payload),
};

// --- Squads (LFG) ----------------------------------------------------------
export const squadsApi = {
  list: (params) => api.get('/squads', { params }),
  get: (id) => api.get(`/squads/${id}`),
  connections: () => api.get('/squads/connections'),
  create: (payload) => api.post('/squads', payload),
  updateLobby: (id, payload) => api.put(`/squads/${id}/lobby`, payload),
  toggleReady: (id) => api.post(`/squads/${id}/ready`),
  kick: (id, userId) => api.post(`/squads/${id}/kick/${userId}`),
  invite: (id, payload) => api.post(`/squads/${id}/invite`, payload),
  join: (id) => api.post(`/squads/${id}/join`),
  leave: (id) => api.post(`/squads/${id}/leave`),
  close: (id) => api.delete(`/squads/${id}`),
  messages: (id, params) => api.get(`/squads/${id}/messages`, { params }),
  sendMessage: (id, payload, onUploadProgress) => api.post(`/squads/${id}/messages`, payload, { onUploadProgress }),
  reactMessage: (id, messageId, emoji) => api.post(`/squads/${id}/messages/${messageId}/react`, { emoji }),
};

// --- Direct Messages / Chats -----------------------------------------------
export const chatsApi = {
  list: () => api.get('/chats'),
  searchUsers: (q, params, signal) => api.get('/chats/users', { params: { q, ...params }, signal }),
  unreadCount: () => api.get('/chats/unread-count'),
  openWith: (userId) => api.post(`/chats/with/${userId}`),
  messages: (conversationId, params) => api.get(`/chats/${conversationId}/messages`, { params }),
  send: (conversationId, payload, onUploadProgress) => api.post(`/chats/${conversationId}/messages`, payload, { onUploadProgress }),
  reactMessage: (conversationId, messageId, emoji) => api.post(`/chats/${conversationId}/messages/${messageId}/react`, { emoji }),
  markRead: (conversationId) => api.put(`/chats/${conversationId}/read`),
};
