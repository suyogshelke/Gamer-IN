import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../services/endpoints.js';
import Icon from '../components/Icon.jsx';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ identifier: '', otp: '', newPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const requestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await authApi.forgotPassword({ identifier: form.identifier });
      // The API deliberately never confirms whether the account exists; it only
      // says whether real email delivery is configured so the user knows where
      // to look for the code.
      setSuccess(
        res.emailConfigured
          ? 'If that account exists, a 6-digit reset code is on its way to the account email.'
          : 'If that account exists, a 6-digit reset code has been generated. SMTP is not configured on this server, so the code is printed in the server console.'
      );
      setStep(2);
    } catch (err) {
      setError(err.message || 'Could not request OTP');
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await authApi.resetPassword({ 
        identifier: form.identifier, 
        otp: form.otp, 
        newPassword: form.newPassword 
      });
      setSuccess('Password reset successfully!');
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      setError(err.message || 'Could not reset password');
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
        <h1>Reset your <span className="gradient-text">password.</span></h1>
        <p>Forgot your password? We'll help you get back into your account securely.</p>
      </div>

      <div className="auth-panel">
        <div className="auth-card fade-in">
          <h2 style={{ fontSize: 26, marginBottom: 6 }}>Forgot Password</h2>
          <p className="muted mb-16">Enter your details to reset your password.</p>

          {error && <div className="card card-pad mb-16" style={{ borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 14 }}>{error}</div>}
          {success && <div className="card card-pad mb-16" style={{ borderColor: 'var(--success)', color: 'var(--success)', fontSize: 14 }}>{success}</div>}

          {step === 1 ? (
            <form onSubmit={requestOtp}>
              <div className="field">
                <label className="label">Username or email</label>
                <input
                  className="input"
                  autoFocus
                  value={form.identifier}
                  onChange={(e) => setForm({ ...form, identifier: e.target.value })}
                  placeholder="you@example.com"
                  required
                />
              </div>
              <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
                {busy ? 'Sending OTP…' : 'Send OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={resetPassword}>
              <div className="field">
                <label className="label">OTP</label>
                <input
                  className="input"
                  autoFocus
                  value={form.otp}
                  onChange={(e) => setForm({ ...form, otp: e.target.value })}
                  placeholder="123456"
                  required
                />
              </div>
              <div className="field">
                <label className="label">New Password</label>
                <div style={{ position: 'relative' }}>
                  <input
                    className="input"
                    type={showPassword ? "text" : "password"}
                    value={form.newPassword}
                    onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                    placeholder="At least 8 characters"
                    required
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
                {busy ? 'Resetting…' : 'Reset Password'}
              </button>
            </form>
          )}

          <div className="divider">remembered it?</div>
          <Link to="/login" className="btn btn-outline btn-block">Back to Sign in</Link>
        </div>
      </div>
    </div>
  );
}
