import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { authApi } from '../services/endpoints.js';
import { useDebounce } from '../hooks/useAsync.js';
import Icon from '../components/Icon.jsx';

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({ displayName: '', username: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [usernameState, setUsernameState] = useState(null); // null | 'checking' | 'ok' | 'taken'
  const debouncedUsername = useDebounce(form.username, 400);

  useEffect(() => {
    const u = debouncedUsername.trim().toLowerCase();
    if (u.length < 3) { setUsernameState(null); return; }
    setUsernameState('checking');
    authApi.checkUsername(u)
      .then((d) => setUsernameState(d.available ? 'ok' : 'taken'))
      .catch(() => setUsernameState(null));
  }, [debouncedUsername]);

  const update = (key) => (e) => {
    let val = e.target.value;
    if (key === 'username') val = val.toLowerCase().replace(/[^a-z0-9_]/g, '');
    setForm((f) => ({ ...f, [key]: val }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.username.length < 3) return setError('Username must be at least 3 characters');
    if (form.password.length < 8) return setError('Password must be at least 8 characters');
    if (!/[a-zA-Z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      return setError('Password must contain at least one letter and one number');
    }
    if (usernameState === 'taken') return setError('That username is taken');
    setBusy(true);
    try {
      await register(form);
      toast.achievement('Welcome to GameRIN! Your journey starts now.');
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not create account');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-hero">
        <div className="brand" style={{ padding: 0, marginBottom: 32 }}>
          <div className="brand-logo">G</div>
          <div className="brand-name" style={{ fontSize: 26 }}>Game<span>RIN</span></div>
        </div>
        <h1>Build your <span className="gradient-text">gamer identity.</span></h1>
        <p>One profile for every platform you play on. Your achievements, your clips, your reputation — all in one place.</p>
        <div className="mt-24">
          <div className="auth-feature"><span className="ico"><Icon name="sparkles" size={18} /></span> Earn reputation and climb the levels</div>
          <div className="auth-feature"><span className="ico"><Icon name="gamepad" size={18} /></span> Show off your favorite games and current play</div>
          <div className="auth-feature"><span className="ico"><Icon name="flame" size={18} /></span> Get discovered on Explore and Creators</div>
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card fade-in">
          <h2 style={{ fontSize: 26, marginBottom: 6 }}>Create account</h2>
          <p className="muted mb-16">Join thousands of gamers.</p>

          {error && <div className="card card-pad mb-16" style={{ borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 14 }}>{error}</div>}

          <form onSubmit={submit}>
            <div className="field">
              <label className="label">Display name</label>
              <input className="input" value={form.displayName} onChange={update('displayName')} placeholder="Suyog" autoFocus />
            </div>
            <div className="field">
              <label className="label">Username</label>
              <input className="input" value={form.username} onChange={update('username')} placeholder="suyogplays" />
              {usernameState === 'checking' && <div className="field-hint">Checking availability…</div>}
              {usernameState === 'ok' && <div className="field-hint row gap-4" style={{ color: 'var(--success)' }}><Icon name="check" size={13} /> Available</div>}
              {usernameState === 'taken' && <div className="field-error">Already taken</div>}
            </div>
            <div className="field">
              <label className="label">Email</label>
              <input className="input" type="email" value={form.email} onChange={update('email')} placeholder="you@example.com" />
            </div>
            <div className="field">
              <label className="label">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={update('password')}
                  placeholder="At least 8 characters with a letter and a number"
                  style={{ paddingRight: '40px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-3)', display: 'grid', placeItems: 'center'
                  }}
                >
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
                </button>
              </div>
            </div>
            <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
              {busy ? 'Creating…' : 'Create account'}
            </button>
          </form>

          <div className="divider">already a member?</div>
          <Link to="/login" className="btn btn-outline btn-block">Sign in instead</Link>
        </div>
      </div>
    </div>
  );
}
