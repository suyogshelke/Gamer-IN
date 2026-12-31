import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { authApi } from '../services/endpoints.js';
import { formatPhoneE164 } from '../utils/phone.js';
import Icon from '../components/Icon.jsx';
import PasswordField from '../components/PasswordField.jsx';
import PhoneInput from '../components/PhoneInput.jsx';
import GoogleSignInButton from '../components/GoogleSignInButton.jsx';

export default function Login() {
  const { login, completeSession } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [mode, setMode] = useState('email'); // 'email' | 'mobile'
  const [mobileAuthType, setMobileAuthType] = useState('otp'); // 'otp' | 'password'
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [phonePassword, setPhonePassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpNotice, setOtpNotice] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const afterLogin = (me) => {
    if (!me?.onboardingCompleted) {
      toast.info('Complete your required profile details to continue.');
      navigate('/onboarding', { replace: true });
      return;
    }
    toast.success('Welcome back!');
    navigate(from, { replace: true });
  };

  const submitEmailLogin = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const me = await login(form);
      afterLogin(me);
    } catch (err) {
      setError(err.message || 'Could not sign in');
    } finally {
      setBusy(false);
    }
  };

  const sendMobileOtp = async (e) => {
    e.preventDefault();
    setError('');
    setOtpNotice('');
    if (!formatPhoneE164(phone, countryCode)) {
      return setError('Enter a valid mobile number with country code');
    }
    setBusy(true);
    try {
      const res = await authApi.phoneSendOtp({ phone, countryCode });
      setOtpSent(true);
      setOtpNotice(res.message || 'Verification code sent');
      toast.success('6-digit login code sent');
    } catch (err) {
      setError(err.message || 'Could not send mobile OTP');
    } finally {
      setBusy(false);
    }
  };

  const submitMobileAuth = async (e) => {
    e.preventDefault();
    setError('');
    const e164 = formatPhoneE164(phone, countryCode);
    if (!e164) return setError('Enter a valid mobile number');

    setBusy(true);
    try {
      if (mobileAuthType === 'otp') {
        if (!/^\d{6}$/.test(otp.trim())) {
          setBusy(false);
          return setError('Enter the 6-digit OTP code');
        }
        const res = await authApi.phoneVerifyOtp({ phone, countryCode, otp: otp.trim() });
        const me = completeSession(res.token, res.user);
        afterLogin(me);
      } else {
        const me = await login({ identifier: e164, password: phonePassword, countryCode });
        afterLogin(me);
      }
    } catch (err) {
      setError(err.message || 'Mobile sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const demo = () => {
    setMode('email');
    setForm({ identifier: 'suyogplays', password: 'GameRIN123' });
  };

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

          <GoogleSignInButton onError={setError} />

          <div className="divider">or sign in with</div>

          <div className="row gap-8 mb-16">
            <button
              type="button"
              className={`chip grow ${mode === 'email' ? 'chip-accent' : ''}`}
              style={{ justifyContent: 'center', padding: '8px 12px' }}
              onClick={() => { setMode('email'); setError(''); }}
            >
              <Icon name="mail" size={14} /> Email / Password
            </button>
            <button
              type="button"
              className={`chip grow ${mode === 'mobile' ? 'chip-accent' : ''}`}
              style={{ justifyContent: 'center', padding: '8px 12px' }}
              onClick={() => { setMode('mobile'); setError(''); }}
            >
              <Icon name="smartphone" size={14} /> Mobile Number
            </button>
          </div>

          {error && (
            <div className="card card-pad mb-16" style={{ borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 13.5 }}>
              {error}
            </div>
          )}

          {mode === 'email' ? (
            <form onSubmit={submitEmailLogin}>
              <div className="field">
                <label className="label">Email, username, or mobile</label>
                <input
                  className="input"
                  autoFocus
                  value={form.identifier}
                  onChange={(e) => setForm({ ...form, identifier: e.target.value })}
                  placeholder="you@example.com or suyogplays"
                  required
                />
              </div>

              <PasswordField
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                showRules={false}
                autoComplete="current-password"
                required
                labelRight={<Link to="/forgot-password" style={{ fontSize: 13, color: 'var(--primary)' }}>Forgot password?</Link>}
              />

              <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
                {busy ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          ) : (
            <form onSubmit={mobileAuthType === 'otp' && !otpSent ? sendMobileOtp : submitMobileAuth}>
              <div className="row gap-8 mb-12">
                <button
                  type="button"
                  className={`chip ${mobileAuthType === 'otp' ? 'chip-accent' : ''}`}
                  onClick={() => { setMobileAuthType('otp'); setError(''); }}
                >
                  Mobile OTP
                </button>
                <button
                  type="button"
                  className={`chip ${mobileAuthType === 'password' ? 'chip-accent' : ''}`}
                  onClick={() => { setMobileAuthType('password'); setError(''); }}
                >
                  Mobile + Password
                </button>
              </div>

              <div className="field">
                <label className="label">Mobile number</label>
                <PhoneInput
                  countryCode={countryCode}
                  onCountryCodeChange={setCountryCode}
                  phone={phone}
                  onPhoneChange={(val) => { setPhone(val); setOtpSent(false); }}
                  autoFocus
                />
              </div>

              {mobileAuthType === 'otp' ? (
                <>
                  {otpNotice && (
                    <div className="card card-pad mb-12 text-xs muted" style={{ borderColor: 'var(--accent-line)' }}>
                      {otpNotice}
                    </div>
                  )}
                  {otpSent && (
                    <div className="field fade-in">
                      <div className="spread">
                        <label className="label">6-digit code</label>
                        <button type="button" className="btn-ghost text-xs" style={{ color: 'var(--accent-2)' }} onClick={sendMobileOtp} disabled={busy}>
                          Resend code
                        </button>
                      </div>
                      <input
                        className="input"
                        inputMode="numeric"
                        maxLength={6}
                        autoFocus
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                      />
                    </div>
                  )}
                  <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
                    {busy
                      ? 'Please wait…'
                      : otpSent
                      ? 'Verify & Sign in'
                      : 'Send 6-digit OTP'}
                  </button>
                </>
              ) : (
                <>
                  <PasswordField
                    value={phonePassword}
                    onChange={(e) => setPhonePassword(e.target.value)}
                    showRules={false}
                    autoComplete="current-password"
                    required
                  />
                  <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
                    {busy ? 'Signing in…' : 'Sign in with Mobile'}
                  </button>
                </>
              )}
            </form>
          )}

          <button type="button" className="btn btn-ghost btn-sm btn-block mt-12" onClick={demo}>
            Use demo account
          </button>

          <div className="divider">new here?</div>
          <Link to="/register" className="btn btn-outline btn-block">Create an account</Link>
        </div>
      </div>
    </div>
  );
}
