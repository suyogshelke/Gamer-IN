import { useState } from 'react';
import { authApi } from '../services/endpoints.js';

export default function GoogleSignInButton({ label = 'Continue with Google', onError }) {
  const [busy, setBusy] = useState(false);

  const startGoogleOAuth = async () => {
    setBusy(true);
    onError?.('');
    try {
      const { url } = await authApi.googleUrl(window.location.origin);
      window.location.assign(url);
    } catch (err) {
      setBusy(false);
      onError?.(err.message || 'Could not start Google Sign-In');
    }
  };

  return (
    <button
      type="button"
      className="btn btn-outline btn-lg btn-block"
      onClick={startGoogleOAuth}
      disabled={busy}
      style={{ gap: 10, justifyContent: 'center', fontWeight: 600 }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#EA4335"
          d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12Z"
        />
        <path
          fill="#34A853"
          d="M3.6 7.5 6.8 9.9C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 5Z"
        />
        <path
          fill="#FBBC05"
          d="M12 21.5c2.5 0 4.6-.8 6.1-2.3l-2.9-2.4c-.8.6-1.8 1-3.2 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5c1.5 3.1 4.8 5.3 8.8 5.3Z"
        />
        <path
          fill="#4285F4"
          d="M21.1 14.2c.1-.5.1-1 .1-1.5 0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.5-2.2 3.3l2.9 2.4c1.7-1.6 3-4 3-6.5Z"
        />
      </svg>
      <span>{busy ? 'Redirecting to Google…' : label}</span>
    </button>
  );
}

