import axios from 'axios';

/**
 * One axios instance for the whole app.
 *
 * - baseURL is /api, which the Vite dev server proxies to the Express backend,
 *   so the browser only ever talks to one origin (no CORS in development).
 * - A request interceptor attaches the JWT from localStorage.
 * - A response interceptor unwraps the { success, data } envelope so callers
 *   receive the payload directly, and normalises errors to a thrown Error with
 *   a readable .message plus the raw .response for anything that needs it.
 */
// In production the client can be built against any API origin via
// VITE_API_URL (e.g. https://api.gamerin.app/api). When unset it uses the
// same-origin "/api" path, which the Vite dev server proxies to :5000 and a
// single-service deployment serves directly.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

const TOKEN_KEY = 'gamerin_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;

  // File uploads (avatar, banner, post media) are sent as FormData. We must
  // NOT force application/json on them: in axios 1.x a FormData body with a
  // JSON content-type gets JSON-serialized, which silently drops the File.
  // Clearing the header lets axios/the browser set multipart/form-data with
  // the correct boundary. Plain object bodies still get application/json
  // applied automatically by axios.
  const isFormData = typeof FormData !== 'undefined' && config.data instanceof FormData;
  if (isFormData && config.headers) {
    if (typeof config.headers.delete === 'function') config.headers.delete('Content-Type');
    else delete config.headers['Content-Type'];
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    // Unwrap { success, data } -> data. Endpoints that (rarely) don't follow
    // the envelope fall back to the raw body.
    const body = response.data;
    if (body && typeof body === 'object' && 'success' in body) {
      return body.data;
    }
    return body;
  },
  (error) => {
    if (error.response) {
      const { status, data } = error.response;
      const fieldDetail = data?.fields ? Object.values(data.fields).find(Boolean) : null;
      const message =
        (data?.message === 'Please check the highlighted fields' && fieldDetail) ||
        (data && (data.message || data.error)) ||
        (status === 401 ? 'Please sign in to continue' : 'Something went wrong');

      // An expired/invalid token on a protected call: clear it so the app
      // returns the user to a signed-out state cleanly.
      if (status === 401 && getToken()) {
        // Don't nuke the token during an explicit login attempt.
        const isAuthCall = error.config?.url?.includes('/auth/login') ||
          error.config?.url?.includes('/auth/register');
        if (!isAuthCall) setToken(null);
      }

      const err = new Error(message);
      err.status = status;
      err.fields = data?.fields;
      err.response = error.response;
      return Promise.reject(err);
    }
    const err = new Error('Cannot reach the server. Is the backend running on port 5000?');
    err.status = 0;
    return Promise.reject(err);
  }
);

export default api;
