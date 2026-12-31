import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Spinner from '../components/Spinner.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { authApi } from '../services/endpoints.js';

export default function GoogleCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { completeSession } = useAuth();
  const toast = useToast();
  const [error, setError] = useState('');

  useEffect(() => {
    const oauthError = params.get('error');
    const code = params.get('code');

    if (oauthError) {
      setError(oauthError);
      return;
    }
    if (!code) {
      setError('Missing Google authentication code. Please try signing in again.');
      return;
    }

    let alive = true;
    authApi
      .googleExchange(code)
      .then((res) => {
        if (!alive) return;
        completeSession(res.token, res.user);
        if (!res.user?.onboardingCompleted || (res.isNewUser && res.user?.onboardingStep !== 'completed')) {
          toast.info('Google signed in — finish creating your GameRIN identity.');
          navigate('/onboarding', { replace: true });
        } else {
          toast.success(`Welcome back, ${res.user.displayName || res.user.username}!`);
          navigate('/', { replace: true });
        }
      })
      .catch((err) => {
        if (alive) setError(err.message || 'Could not complete Google sign-in');
      });

    return () => {
      alive = false;
    };
  }, [params, navigate, completeSession, toast]);

  return (
    <div className="center" style={{ minHeight: '100vh', padding: 24, position: 'relative', zIndex: 1 }}>
      <div className="card card-pad center fade-in" style={{ maxWidth: 420, width: '100%', padding: 32 }}>
        {!error ? (
          <>
            <Spinner />
            <h2 style={{ marginTop: 18, fontSize: 20 }}>Completing Google Sign-In…</h2>
            <p className="muted text-sm mt-8">Securing your session and syncing your GameRIN profile.</p>
          </>
        ) : (
          <>
            <div className="empty-icon-wrap"><Icon name="alert" size={24} /></div>
            <h2 style={{ fontSize: 20, marginBottom: 8 }}>Google Sign-In Issue</h2>
            <p className="muted text-sm mb-20">{error}</p>
            <div className="row gap-8 center wrap">
              <Link to="/login" className="btn btn-primary">Back to Sign In</Link>
              <Link to="/register" className="btn btn-outline">Create Account</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

