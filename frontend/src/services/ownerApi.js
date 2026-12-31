import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const OWNER_TOKEN_KEY = 'gamerin_owner_token';

export function getOwnerToken() {
  try {
    return localStorage.getItem(OWNER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setOwnerToken(token) {
  try {
    if (token) localStorage.setItem(OWNER_TOKEN_KEY, token);
    else localStorage.removeItem(OWNER_TOKEN_KEY);
  } catch {
    // Ignore storage errors (e.g., private mode quota).
  }
}

let unauthorizedHandler = null;
export function setOwnerUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

const ownerClient = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
});

ownerClient.interceptors.request.use((config) => {
  const token = getOwnerToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

ownerClient.interceptors.response.use(
  (res) => (res.data && res.data.success !== undefined ? res.data.data : res.data),
  (err) => {
    const res = err.response;
    const message = res?.data?.message || err.message || 'Owner request failed';
    const fields = res?.data?.errors || null;

    if (res?.status === 401 && !err.config?.url?.includes('/owner/login')) {
      setOwnerToken(null);
      unauthorizedHandler?.();
    }

    const normalized = new Error(message);
    normalized.status = res?.status || 0;
    normalized.fields = fields;
    return Promise.reject(normalized);
  }
);

/** Dedicated API surface for the private Owner / Admin moderation console. */
export const ownerApi = {
  login: (payload) => ownerClient.post('/owner/login', payload),
  me: () => ownerClient.get('/owner/me'),
  logout: () => ownerClient.post('/owner/logout'),
  changePassword: (payload) => ownerClient.put('/owner/password', payload),
  stats: () => ownerClient.get('/owner/stats'),
  reports: (params) => ownerClient.get('/owner/reports', { params }),
  resolveReport: (id, payload) => ownerClient.put(`/owner/reports/${id}`, payload),
  posts: (params) => ownerClient.get('/owner/posts', { params }),
  setPostVisibility: (id, payload) => ownerClient.put(`/owner/posts/${id}/visibility`, payload),
  deletePost: (id, note) => ownerClient.delete(`/owner/posts/${id}`, { data: { note } }),
  users: (params) => ownerClient.get('/owner/users', { params }),
  suspendUser: (id, payload) => ownerClient.put(`/owner/users/${id}/suspend`, payload),
  unsuspendUser: (id) => ownerClient.put(`/owner/users/${id}/unsuspend`),
  updateUserRole: (id, payload) => ownerClient.put(`/owner/users/${id}/role`, payload),
  squads: (params) => ownerClient.get('/owner/squads', { params }),
  closeSquad: (id, note) => ownerClient.delete(`/owner/squads/${id}`, { data: { note } }),
  logs: (params) => ownerClient.get('/owner/logs', { params }),
};

export default ownerApi;
