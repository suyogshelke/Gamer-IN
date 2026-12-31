import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import Avatar from '../components/Avatar.jsx';
import PasswordField from '../components/PasswordField.jsx';
import PhoneInput from '../components/PhoneInput.jsx';
import GoogleSignInButton from '../components/GoogleSignInButton.jsx';
import AccountVerifyPanel from '../components/AccountVerifyPanel.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { authApi, usersApi } from '../services/endpoints.js';
import { useDebounce } from '../hooks/useAsync.js';
import { validatePasswordStrength } from '../utils/passwordPolicy.js';
import { formatPhoneE164 } from '../utils/phone.js';
import { gradientFor } from '../utils/constants.js';
import { mediaUrl } from '../utils/format.js';

const STEPS = [
  { num: 1, key: 'method', label: 'Sign in', required: true },
  { num: 2, key: 'credentials', label: 'Identity', required: true },
  { num: 3, key: 'profile_image', label: 'Photo', required: false },
  { num: 4, key: 'cover_image', label: 'Cover', required: false },
  { num: 5, key: 'verify', label: 'Verify', required: false },
];

function computeInitialStep(user) {
  if (!user) return 1;
  if (!user.onboardingCompleted) return 2;
  if (user.onboardingStep === 'cover_image') return 4;
  if (user.onboardingStep === 'verify') return 5;
  return 3;
}

export default function Onboarding() {
  const { user, isAuthed, register, completeSession, setUser, patchUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(() => computeInitialStep(user));
  const [contactMode, setContactMode] = useState('email'); // 'email' | 'mobile'
  const [pendingEmail, setPendingEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtp, setPhoneOtp] = useState('');
  const [otpNotice, setOtpNotice] = useState('');

  const [accountType, setAccountType] = useState('user');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [usernameState, setUsernameState] = useState(null);
  const debouncedUsername = useDebounce(username, 350);

  const avatarInputRef = useRef(null);
  const bannerInputRef = useRef(null);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAuthed || !user) return;
    if (user.onboardingCompleted && user.onboardingStep === 'completed') {
      navigate('/', { replace: true });
      return;
    }
    if (!user.onboardingCompleted) {
      setStep(2);
      if (user.displayName && !displayName) setDisplayName(user.displayName);
    } else if (step < 3) {
      setStep(computeInitialStep(user));
    }
  }, [isAuthed, user, navigate]);

  useEffect(() => {
    const clean = debouncedUsername.trim().toLowerCase();
    if (clean.length < 3) {
      setUsernameState(null);
      return;
    }
    setUsernameState('checking');
    authApi
      .checkUsername(clean)
      .then((d) => setUsernameState(d.available ? 'ok' : 'taken'))
      .catch(() => setUsernameState(null));
  }, [debouncedUsername]);

  useEffect(() => () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  useEffect(() => () => {
    if (bannerPreview) URL.revokeObjectURL(bannerPreview);
  }, [bannerPreview]);

  const startWithEmail = (e) => {
    e.preventDefault();
    setError('');
    const clean = pendingEmail.trim().toLowerCase();
    if (!clean || !/^\S+@\S+\.\S+$/.test(clean)) {
      return setError('Enter a valid email address');
    }
    setPendingEmail(clean);
    setStep(2);
  };

  const sendMobileSignupOtp = async (e) => {
    e.preventDefault();
    setError('');
    setOtpNotice('');
    if (!formatPhoneE164(phoneInput, countryCode)) {
      return setError('Enter a valid mobile number with country code');
    }
    setBusy(true);
    try {
      const res = await authApi.phoneSendOtp({ phone: phoneInput, countryCode });
      setPhoneOtpSent(true);
      setOtpNotice(res.message || 'Verification code sent');
      toast.success('6-digit SMS OTP sent');
    } catch (err) {
      setError(err.message || 'Could not send OTP');
    } finally {
      setBusy(false);
    }
  };

  const verifyMobileSignupOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(phoneOtp.trim())) {
      return setError('Enter the 6-digit SMS code');
    }
    setBusy(true);
    try {
      const res = await authApi.phoneVerifyOtp({
        phone: phoneInput,
        countryCode,
        otp: phoneOtp.trim(),
      });
      completeSession(res.token, res.user);
      if (res.user?.onboardingCompleted && res.user?.onboardingStep === 'completed') {
        toast.success('Welcome back!');
        navigate('/', { replace: true });
      } else {
        toast.success('Mobile verified — create your username and password next.');
        setStep(computeInitialStep(res.user));
      }
    } catch (err) {
      setError(err.message || 'Invalid verification code');
    } finally {
      setBusy(false);
    }
  };

  const saveMandatoryCredentials = async (e) => {
    e.preventDefault();
    setError('');

    const cleanName = displayName.trim();
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanName) return setError('Profile name is required');
    if (cleanUsername.length < 3) return setError('Username must be at least 3 characters');
    if (usernameState === 'taken') return setError('That username is already taken');

    const pwErr = validatePasswordStrength(password);
    if (pwErr) return setError(pwErr);

    setBusy(true);
    try {
      if (isAuthed && !user?.onboardingCompleted) {
        const res = await authApi.completeOnboardingProfile({
          displayName: cleanName,
          username: cleanUsername,
          password,
          accountType,
        });
        completeSession(res.token, res.user);
        toast.achievement('Identity created & saved to your GameRIN account!');
        setStep(3);
      } else {
        await register({
          displayName: cleanName,
          username: cleanUsername,
          password,
          accountType,
          email: pendingEmail,
        });
        toast.achievement('Account created! Optionally customize your profile below.');
        setStep(3);
      }
    } catch (err) {
      setError(err.message || 'Could not save profile credentials');
    } finally {
      setBusy(false);
    }
  };

  const handleAvatarUpload = async () => {
    if (!avatarFile) return skipToStep('cover_image', 4);
    setBusy(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('avatar', avatarFile);
      const res = await usersApi.updateAvatar(fd);
      patchUser({ avatar: res.avatar, onboardingStep: 'cover_image' });
      toast.success('Profile photo saved');
      setStep(4);
    } catch (err) {
      setError(err.message || 'Could not upload profile photo');
    } finally {
      setBusy(false);
    }
  };

  const handleBannerUpload = async () => {
    if (!bannerFile) return skipToStep('verify', 5);
    setBusy(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('banner', bannerFile);
      const res = await usersApi.updateBanner(fd);
      patchUser({ banner: res.banner, onboardingStep: 'verify' });
      toast.success('Cover image saved');
      setStep(5);
    } catch (err) {
      setError(err.message || 'Could not upload cover image');
    } finally {
      setBusy(false);
    }
  };

  const skipToStep = async (nextBackendStep, nextStepNum) => {
    setBusy(true);
    setError('');
    try {
      const res = await authApi.updateOnboardingStep(nextBackendStep);
      if (res?.user) setUser(res.user);
      if (nextBackendStep === 'completed') {
        toast.achievement('Welcome to GameRIN! Your journey starts now.');
        navigate('/', { replace: true });
      } else {
        setStep(nextStepNum);
      }
    } catch (err) {
      setError(err.message || 'Could not update onboarding progress');
    } finally {
      setBusy(false);
    }
  };

  const finishOnboarding = () => skipToStep('completed', 5);

  const authBadge = user?.googleId || user?.authProviders?.includes('google')
    ? 'Google'
    : user?.phone
    ? user.phone
    : user?.email || pendingEmail;

  return (
    <div className="auth-wrap">
      <div className="auth-hero">
        <div className="brand" style={{ padding: 0, marginBottom: 32 }}>
          <div className="brand-logo">G</div>
          <div className="brand-name" style={{ fontSize: 26 }}>Game<span>RIN</span></div>
        </div>
        <h1>Build your <span className="gradient-text">gamer identity.</span></h1>
        <p>Complete your required credentials once, then optionally add photos and verify your account now or later in Settings.</p>
        <div className="mt-24">
          <div className="auth-feature"><span className="ico"><Icon name="lock" size={18} /></span> Compulsory steps: Sign in, Username, Password &amp; Profile Name</div>
          <div className="auth-feature"><span className="ico"><Icon name="image" size={18} /></span> Optional steps: Avatar, Cover banner &amp; Account verification</div>
          <div className="auth-feature"><span className="ico"><Icon name="sparkles" size={18} /></span> Saved directly to MongoDB at every step</div>
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card fade-in" style={{ maxWidth: 480 }}>
          {/* Progress Stepper */}
          <div className="row gap-6 wrap mb-16" aria-label="Onboarding progress">
            {STEPS.map((s) => {
              const isDone = step > s.num;
              const isCurrent = step === s.num;
              return (
                <div
                  key={s.num}
                  className={`chip ${isCurrent ? 'chip-accent' : ''}`}
                  style={{
                    padding: '4px 9px',
                    fontSize: 11.5,
                    borderColor: isDone ? 'rgba(52, 211, 153, 0.45)' : undefined,
                    color: isDone ? 'var(--success)' : undefined,
                    background: isDone ? 'rgba(52, 211, 153, 0.08)' : undefined,
                  }}
                >
                  {isDone ? <Icon name="check" size={11} /> : <b>{s.num}.</b>}
                  <span>{s.label}</span>
                </div>
              );
            })}
          </div>

          {error && (
            <div className="card card-pad mb-16" style={{ borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 13.5 }}>
              {error}
            </div>
          )}

          {/* STEP 1: Compulsory Auth Method (Google / Email / Mobile) */}
          {step === 1 && (
            <div>
              <div className="spread wrap gap-8 mb-6">
                <h2 style={{ fontSize: 24 }}>Create account</h2>
                <span className="chip chip-accent" style={{ fontSize: 11 }}>Required Step 1 of 2</span>
              </div>
              <p className="muted mb-16">Start with Google, Email, or Mobile number.</p>

              <GoogleSignInButton label="Sign in with Google" onError={setError} />

              <div className="divider">or continue with</div>

              <div className="row gap-8 mb-16">
                <button
                  type="button"
                  className={`chip grow ${contactMode === 'email' ? 'chip-accent' : ''}`}
                  style={{ justifyContent: 'center', padding: '8px 12px' }}
                  onClick={() => { setContactMode('email'); setError(''); }}
                >
                  <Icon name="mail" size={14} /> Email
                </button>
                <button
                  type="button"
                  className={`chip grow ${contactMode === 'mobile' ? 'chip-accent' : ''}`}
                  style={{ justifyContent: 'center', padding: '8px 12px' }}
                  onClick={() => { setContactMode('mobile'); setError(''); }}
                >
                  <Icon name="smartphone" size={14} /> Mobile Number
                </button>
              </div>

              {contactMode === 'email' ? (
                <form onSubmit={startWithEmail}>
                  <div className="field">
                    <label className="label">Email address</label>
                    <input
                      className="input"
                      type="email"
                      autoFocus
                      value={pendingEmail}
                      onChange={(e) => setPendingEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                    />
                  </div>
                  <button className="btn btn-primary btn-lg btn-block">
                    Continue to Username &amp; Password →
                  </button>
                </form>
              ) : (
                <form onSubmit={phoneOtpSent ? verifyMobileSignupOtp : sendMobileSignupOtp}>
                  <div className="field">
                    <label className="label">Mobile number</label>
                    <PhoneInput
                      countryCode={countryCode}
                      onCountryCodeChange={setCountryCode}
                      phone={phoneInput}
                      onPhoneChange={(val) => { setPhoneInput(val); setPhoneOtpSent(false); }}
                      autoFocus
                    />
                  </div>

                  {otpNotice && (
                    <div className="card card-pad mb-12 text-xs muted" style={{ borderColor: 'var(--accent-line)' }}>
                      {otpNotice}
                    </div>
                  )}

                  {phoneOtpSent && (
                    <div className="field fade-in">
                      <div className="spread">
                        <label className="label">6-digit SMS OTP</label>
                        <button type="button" className="btn-ghost text-xs" style={{ color: 'var(--accent-2)' }} onClick={sendMobileSignupOtp} disabled={busy}>
                          Resend
                        </button>
                      </div>
                      <input
                        className="input"
                        inputMode="numeric"
                        maxLength={6}
                        autoFocus
                        value={phoneOtp}
                        onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                      />
                    </div>
                  )}

                  <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
                    {busy ? 'Please wait…' : phoneOtpSent ? 'Verify OTP & Continue →' : 'Send 6-digit OTP'}
                  </button>
                </form>
              )}

              <div className="divider">already a member?</div>
              <Link to="/login" className="btn btn-outline btn-block">Sign in instead</Link>
            </div>
          )}

          {/* STEP 2: Compulsory Username, Password, Profile Name */}
          {step === 2 && (
            <form onSubmit={saveMandatoryCredentials}>
              <div className="spread wrap gap-8 mb-6">
                <h2 style={{ fontSize: 23 }}>Identity &amp; Password</h2>
                <span className="chip chip-accent" style={{ fontSize: 11 }}>Required Step 2 of 2</span>
              </div>
              <p className="muted text-sm mb-16">
                Setting up account for <b>{authBadge}</b>. All fields below are mandatory.
              </p>

              <div className="field">
                <label className="label">Account type</label>
                <div className="row gap-8">
                  {[
                    { key: 'user', label: 'Normal Gamer', icon: 'gamepad' },
                    { key: 'creator', label: 'Creator', icon: 'crown' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={`chip grow ${accountType === opt.key ? 'chip-accent' : ''}`}
                      style={{ justifyContent: 'center', padding: '8px 12px' }}
                      onClick={() => setAccountType(opt.key)}
                    >
                      <Icon name={opt.icon} size={14} /> {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label className="label">Profile name *</label>
                <input
                  className="input"
                  maxLength={40}
                  autoFocus
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your display name"
                />
              </div>

              <div className="field">
                <label className="label">Username *</label>
                <input
                  className="input"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  placeholder="suyogplays"
                  maxLength={20}
                />
                {usernameState === 'checking' && <div className="field-hint">Checking availability…</div>}
                {usernameState === 'ok' && (
                  <div className="field-hint row gap-4" style={{ color: 'var(--success)' }}>
                    <Icon name="check" size={13} /> Available
                  </div>
                )}
                {usernameState === 'taken' && <div className="field-error">That username is already taken</div>}
              </div>

              <PasswordField
                label="Password *"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                showRules
                required
                autoComplete="new-password"
              />

              <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
                {busy ? 'Saving to profile…' : 'Create Profile & Continue →'}
              </button>

              {!isAuthed && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-block mt-8"
                  onClick={() => { setError(''); setStep(1); }}
                >
                  ← Change sign-up method
                </button>
              )}
            </form>
          )}

          {/* STEP 3: Optional Upload Profile Image */}
          {step === 3 && (
            <div>
              <div className="spread wrap gap-8 mb-6">
                <h2 style={{ fontSize: 23 }}>Upload Profile Image</h2>
                <span className="chip" style={{ fontSize: 11 }}>Optional · Skip anytime</span>
              </div>
              <p className="muted text-sm mb-20">
                Add a profile avatar so friends recognize your squad card. You can skip and upload later in Settings.
              </p>

              <div className="center mb-20">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Profile preview"
                    className="avatar avatar-ring"
                    style={{ width: 108, height: 108, borderRadius: '50%', objectFit: 'cover' }}
                  />
                ) : (
                  <Avatar user={user} size={108} link={false} />
                )}
              </div>

              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setAvatarFile(file);
                  setAvatarPreview(URL.createObjectURL(file));
                }}
              />

              <div className="col gap-10">
                <button
                  type="button"
                  className="btn btn-outline btn-block"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={busy}
                >
                  <Icon name="image" size={16} /> {avatarFile ? 'Choose a different image' : 'Choose profile photo'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-lg btn-block"
                  onClick={handleAvatarUpload}
                  disabled={busy}
                >
                  {busy ? 'Uploading…' : avatarFile ? 'Save Photo & Continue →' : 'Continue →'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-block"
                  onClick={() => skipToStep('cover_image', 4)}
                  disabled={busy}
                >
                  Skip for now
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Optional Add Cover Image */}
          {step === 4 && (
            <div>
              <div className="spread wrap gap-8 mb-6">
                <h2 style={{ fontSize: 23 }}>Add Cover Image</h2>
                <span className="chip" style={{ fontSize: 11 }}>Optional · Skip anytime</span>
              </div>
              <p className="muted text-sm mb-16">
                Personalize your profile header banner. You can skip and update this later in Settings.
              </p>

              <div className="card mb-20" style={{ overflow: 'hidden', position: 'relative' }}>
                <div
                  style={{
                    height: 120,
                    background: bannerPreview || user?.banner ? undefined : gradientFor(user?.username),
                    position: 'relative',
                  }}
                >
                  {(bannerPreview || user?.banner) && (
                    <img
                      src={bannerPreview || mediaUrl(user.banner)}
                      alt="Cover preview"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  )}
                </div>
                <div className="row gap-12" style={{ padding: '0 16px 14px', marginTop: -28, position: 'relative', zIndex: 2, alignItems: 'flex-end' }}>
                  <Avatar user={user} size={62} ring link={false} />
                  <div style={{ paddingBottom: 4 }}>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{user?.displayName || user?.username}</div>
                    <div className="text-xs dim">@{user?.username}</div>
                  </div>
                </div>
              </div>

              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setBannerFile(file);
                  setBannerPreview(URL.createObjectURL(file));
                }}
              />

              <div className="col gap-10">
                <button
                  type="button"
                  className="btn btn-outline btn-block"
                  onClick={() => bannerInputRef.current?.click()}
                  disabled={busy}
                >
                  <Icon name="image" size={16} /> {bannerFile ? 'Choose a different cover' : 'Choose cover image'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-lg btn-block"
                  onClick={handleBannerUpload}
                  disabled={busy}
                >
                  {busy ? 'Uploading…' : bannerFile ? 'Save Cover & Continue →' : 'Continue →'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-block"
                  onClick={() => skipToStep('verify', 5)}
                  disabled={busy}
                >
                  Skip for now
                </button>
              </div>
            </div>
          )}

          {/* STEP 5: Optional Verify Account (Email & Mobile) */}
          {step === 5 && (
            <div>
              <div className="spread wrap gap-8 mb-6">
                <h2 style={{ fontSize: 23 }}>Verify Your Account</h2>
                <span className="chip" style={{ fontSize: 11 }}>Optional · Skip anytime</span>
              </div>
              <p className="muted text-sm mb-16">
                Verify your email or mobile number now to protect your account, or skip and verify later in Settings.
              </p>

              <AccountVerifyPanel compact />

              <div className="col gap-10 mt-20">
                <button
                  type="button"
                  className="btn btn-primary btn-lg btn-block"
                  onClick={finishOnboarding}
                  disabled={busy}
                >
                  {busy ? 'Finishing…' : user?.emailVerified || user?.phoneVerified ? 'Complete Setup & Enter GameRIN' : 'Skip & Enter GameRIN'}
                </button>
              </div>
            </div>
          )}

          {step >= 3 && step < 5 && (
            <div className="center mt-12">
              <button
                type="button"
                className="btn-ghost text-xs dim"
                onClick={finishOnboarding}
                disabled={busy}
              >
                Skip remaining steps → Enter GameRIN
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
