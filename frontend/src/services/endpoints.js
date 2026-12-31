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
  register: (payload) => api.post('/auth/register', payload),
  login: (payload) => api.post('/auth/login', payload),
  logout: () => api.post('/auth/logout'),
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
};

// --- Posts -----------------------------------------------------------------
export const postsApi = {
  feed: (params) => api.get('/posts/feed', { params }),
  list: (params) => api.get('/posts', { params }),
  get: (id) => api.get(`/posts/${id}`),
  create: (formData) => api.post('/posts', formData),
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

// --- Admin / moderation queue ---------------------------------------------
export const adminApi = {
  stats: () => api.get('/admin/stats'),
  reports: (params) => api.get('/admin/reports', { params }),
  resolveReport: (id, payload) => api.put(`/admin/reports/${id}`, payload),
  posts: (params) => api.get('/admin/posts', { params }),
  setPostVisibility: (id, payload) => api.put(`/admin/posts/${id}/visibility`, payload),
  deletePost: (id, note) => api.delete(`/admin/posts/${id}`, { data: { note } }),
  users: (params) => api.get('/admin/users', { params }),
  suspendUser: (id, payload) => api.put(`/admin/users/${id}/suspend`, payload),
  unsuspendUser: (id) => api.put(`/admin/users/${id}/unsuspend`),
  updateUserRole: (id, payload) => api.put(`/admin/users/${id}/role`, payload),
  squads: (params) => api.get('/admin/squads', { params }),
  closeSquad: (id, note) => api.delete(`/admin/squads/${id}`, { data: { note } }),
  logs: (params) => api.get('/admin/logs', { params }),
};

// --- Squads (LFG) ----------------------------------------------------------
export const squadsApi = {
  list: (params) => api.get('/squads', { params }),
  connections: () => api.get('/squads/connections'),
  create: (payload) => api.post('/squads', payload),
  invite: (id, payload) => api.post(`/squads/${id}/invite`, payload),
  join: (id) => api.post(`/squads/${id}/join`),
  leave: (id) => api.post(`/squads/${id}/leave`),
  close: (id) => api.delete(`/squads/${id}`),
};
