import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Icon from '../components/Icon.jsx';

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [form, setForm] = useState({ identifier: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(form);
      toast.success('Welcome back!');
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Could not sign in');
    } finally {
      setBusy(false);
    }
  };

  const demo = () => setForm({ identifier: 'suyogplays', password: 'GameRIN123' });

  return (
    <div className="auth-wrap">
      <div className="auth-hero">
        <div className="brand" style={{ padding: 0, marginBottom: 32 }}>
          <div className="brand-logo">G</div>
          <div className="brand-name" style={{ fontSize: 26 }}>Game<span>RIN</span></div>
        </div>
        <h1>Where gamers <span className="gradient-text">belong.</span></h1>
        <p>Share your best plays, track achievements, and find your squad across PC, PlayStation, Xbox, Nintendo and mobile.</p>
        <div className="mt-24">
          <div className="auth-feature"><span className="ico"><Icon name="trophy" size={18} /></span> Level up your gamer reputation</div>
          <div className="auth-feature"><span className="ico"><Icon name="film" size={18} /></span> Post clips, screenshots and achievements</div>
          <div className="auth-feature"><span className="ico"><Icon name="community" size={18} /></span> Join communities for every game you love</div>
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card fade-in">
          <h2 style={{ fontSize: 26, marginBottom: 6 }}>Sign in</h2>
          <p className="muted mb-16">Good to see you again.</p>

          {error && <div className="card card-pad mb-16" style={{ borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 14 }}>{error}</div>}

          <form onSubmit={submit}>
            <div className="field">
              <label className="label">Username or email</label>
              <input
                className="input"
                autoFocus
                value={form.identifier}
                onChange={(e) => setForm({ ...form, identifier: e.target.value })}
                placeholder="suyogplays"
              />
            </div>
            <div className="field">
              <div className="spread">
                <label className="label">Password</label>
                <Link to="/forgot-password" style={{ fontSize: 13, color: 'var(--primary)' }}>Forgot password?</Link>
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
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
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <button className="btn btn-ghost btn-sm btn-block mt-12" onClick={demo}>
            Use demo account
          </button>

          <div className="divider">new here?</div>
          <Link to="/register" className="btn btn-outline btn-block">Create an account</Link>
        </div>
      </div>
    </div>
  );
}
