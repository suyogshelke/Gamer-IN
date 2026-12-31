import { useState, useEffect } from 'react';
import Icon from './Icon.jsx';
import PhoneInput from './PhoneInput.jsx';
import { authApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatPhoneE164 } from '../utils/phone.js';

/**
 * Reusable Email & Mobile Number OTP verification controls.
 * Used during onboarding Step 5 (optional) and later inside Settings.
 */
export default function AccountVerifyPanel({ compact = false }) {
  const { user, setUser } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState(user?.email || '');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtp, setEmailOtp] = useState('');
  const [emailInfo, setEmailInfo] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);

  const [countryCode, setCountryCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState(user?.phone || '');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneInfo, setPhoneInfo] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);

  useEffect(() => {
    if (user?.email) setEmail(user.email);
    if (user?.phone) setPhoneInput(user.phone);
  }, [user?.email, user?.phone]);

  const sendEmailCode = async () => {
    const clean = email.trim().toLowerCase();
    if (!clean || !/^\S+@\S+\.\S+$/.test(clean)) {
      return toast.error('Enter a valid email address');
    }
    setEmailBusy(true);
    setEmailInfo('');
    try {
      const res = await authApi.sendEmailVerifyOtp({ email: clean });
      setEmailOtpSent(true);
      setEmailInfo(res.message || 'Verification code sent');
      toast.success('Email verification code sent');
    } catch (err) {
      toast.error(err.message || 'Could not send email code');
    } finally {
      setEmailBusy(false);
    }
  };

  const confirmEmailCode = async () => {
    if (!/^\d{6}$/.test(emailOtp.trim())) {
      return toast.error('Enter the 6-digit verification code');
    }
    setEmailBusy(true);
    try {
      const res = await authApi.confirmEmailVerifyOtp({
        email: email.trim().toLowerCase(),
        otp: emailOtp.trim(),
      });
      if (res?.user) setUser(res.user);
      setEmailOtp('');
      setEmailOtpSent(false);
      setEmailInfo('');
      toast.success('Email verified');
    } catch (err) {
      toast.error(err.message || 'Invalid code');
    } finally {
      setEmailBusy(false);
    }
  };

  const sendPhoneCode = async () => {
    const e164 = formatPhoneE164(phoneInput, countryCode);
    if (!e164) {
      return toast.error('Enter a valid mobile number with country code');
    }
    setPhoneBusy(true);
    setPhoneInfo('');
    try {
      const res = await authApi.sendPhoneVerifyOtp({ phone: phoneInput, countryCode });
      setPhoneInput(res.phone || e164);
      setPhoneOtpSent(true);
      setPhoneInfo(res.message || 'SMS verification code sent');
      toast.success('SMS verification code sent');
    } catch (err) {
      toast.error(err.message || 'Could not send SMS code');
    } finally {
      setPhoneBusy(false);
    }
  };

  const confirmPhoneCode = async () => {
    if (!/^\d{6}$/.test(phoneOtp.trim())) {
      return toast.error('Enter the 6-digit SMS code');
    }
    setPhoneBusy(true);
    try {
      const res = await authApi.confirmPhoneVerifyOtp({
        phone: phoneInput,
        countryCode,
        otp: phoneOtp.trim(),
      });
      if (res?.user) setUser(res.user);
      setPhoneOtp('');
      setPhoneOtpSent(false);
      setPhoneInfo('');
      toast.success('Mobile number verified');
    } catch (err) {
      toast.error(err.message || 'Invalid SMS code');
    } finally {
      setPhoneBusy(false);
    }
  };

  const boxStyle = { padding: compact ? 14 : 16, borderRadius: 'var(--r)', background: 'var(--surface-2)', border: '1px solid var(--glass-border)' };

  return (
    <div className="col gap-12">
      <div style={boxStyle}>
        <div className="spread wrap gap-8 mb-8">
          <div className="row gap-8">
            <Icon name="mail" size={16} />
            <span style={{ fontWeight: 600, fontSize: 14 }}>Email Address</span>
          </div>
          {user?.emailVerified ? (
            <span className="chip" style={{ color: 'var(--success)', borderColor: 'rgba(52, 211, 153, 0.4)', background: 'rgba(52, 211, 153, 0.1)' }}>
              <Icon name="check" size={12} /> Verified
            </span>
          ) : (
            <span className="chip">Unverified</span>
          )}
        </div>

        {user?.emailVerified ? (
          <div className="text-sm dim">{user.email}</div>
        ) : (
          <div className="col gap-8">
            <div className="row gap-8 wrap">
              <input
                className="input grow"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button type="button" className="btn btn-outline btn-sm" onClick={sendEmailCode} disabled={emailBusy}>
                {emailBusy ? 'Sending…' : emailOtpSent ? 'Resend' : 'Send OTP'}
              </button>
            </div>
            {emailInfo && <div className="text-xs muted">{emailInfo}</div>}
            {emailOtpSent && (
              <div className="row gap-8 wrap fade-in">
                <input
                  className="input grow"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter 6-digit OTP"
                  value={emailOtp}
                  onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={confirmEmailCode} disabled={emailBusy}>
                  Verify Email
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div style={boxStyle}>
        <div className="spread wrap gap-8 mb-8">
          <div className="row gap-8">
            <Icon name="smartphone" size={16} />
            <span style={{ fontWeight: 600, fontSize: 14 }}>Mobile Number</span>
          </div>
          {user?.phoneVerified ? (
            <span className="chip" style={{ color: 'var(--success)', borderColor: 'rgba(52, 211, 153, 0.4)', background: 'rgba(52, 211, 153, 0.1)' }}>
              <Icon name="check" size={12} /> Verified
            </span>
          ) : (
            <span className="chip">Unverified</span>
          )}
        </div>

        {user?.phoneVerified ? (
          <div className="text-sm dim">{user.phone}</div>
        ) : (
          <div className="col gap-8">
            <div className="row gap-8 wrap">
              <div className="grow" style={{ minWidth: 220 }}>
                <PhoneInput
                  countryCode={countryCode}
                  onCountryCodeChange={setCountryCode}
                  phone={phoneInput}
                  onPhoneChange={setPhoneInput}
                />
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={sendPhoneCode} disabled={phoneBusy}>
                {phoneBusy ? 'Sending…' : phoneOtpSent ? 'Resend' : 'Send OTP'}
              </button>
            </div>
            {phoneInfo && <div className="text-xs muted">{phoneInfo}</div>}
            {phoneOtpSent && (
              <div className="row gap-8 wrap fade-in">
                <input
                  className="input grow"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter 6-digit SMS code"
                  value={phoneOtp}
                  onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={confirmPhoneCode} disabled={phoneBusy}>
                  Verify Mobile
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
