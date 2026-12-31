import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Page from '../components/Page.jsx';
import Avatar from '../components/Avatar.jsx';
import Icon, { PlatformIcon } from '../components/Icon.jsx';
import PasswordField from '../components/PasswordField.jsx';
import AccountVerifyPanel from '../components/AccountVerifyPanel.jsx';
import GamingAccountsPanel from '../components/GamingAccountsPanel.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { usersApi, authApi } from '../services/endpoints.js';
import { setToken } from '../services/api.js';
import { PLATFORMS, GENRES, ACCENTS, gradientFor } from '../utils/constants.js';
import { mediaUrl } from '../utils/format.js';
import { validatePasswordStrength } from '../utils/passwordPolicy.js';

function Section({ title, desc, children }) {
  return (
    <div className="card card-pad mb-16">
      <h3 style={{ fontSize: 16 }}>{title}</h3>
      {desc && <p className="text-sm dim mb-16" style={{ marginTop: 2 }}>{desc}</p>}
      {children}
    </div>
  );
}

export default function Settings() {
  const { user, setUser, patchUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();
  const avatarRef = useRef(null);
  const bannerRef = useRef(null);

  const [form, setForm] = useState({
    displayName: user.displayName || '',
    bio: user.bio || '',
    location: user.location || '',
    platforms: user.platforms || [],
    genres: user.genres || [],
    accent: user.accent || 'violet',
    links: { youtube: '', twitch: '', discord: '', steam: '', ...(user.links || {}) },
  });
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [safety, setSafety] = useState({ blocked: [], muted: [] });
  const [safetyLoading, setSafetyLoading] = useState(true);

  useEffect(() => {
    usersApi
      .safety()
      .then((res) => setSafety({ blocked: res.blocked || [], muted: res.muted || [] }))
      .catch(() => {})
      .finally(() => setSafetyLoading(false));
  }, []);

  const unblock = async (u) => {
    try {
      await usersApi.unblock(u._id);
      setSafety((s) => ({ ...s, blocked: s.blocked.filter((x) => x._id !== u._id) }));
      toast.info(`Unblocked @${u.username}`);
    } catch (err) {
      toast.error(err.message || 'Could not unblock');
    }
  };

  const unmute = async (u) => {
    try {
      await usersApi.unmute(u._id);
      setSafety((s) => ({ ...s, muted: s.muted.filter((x) => x._id !== u._id) }));
      toast.info(`Unmuted @${u.username}`);
    } catch (err) {
      toast.error(err.message || 'Could not unmute');
    }
  };

  const toggle = (key, val) => setForm((f) => ({
    ...f,
    [key]: f[key].includes(val) ? f[key].filter((x) => x !== val) : [...f[key], val],
  }));

  const save = async () => {
    setSaving(true);
    try {
      const { user: updated } = await usersApi.updateProfile(form);
      setUser(updated);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.message || 'Could not save');
    } finally { setSaving(false); }
  };

  const upload = async (kind, file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append(kind, file);
    try {
      const res = kind === 'avatar' ? await usersApi.updateAvatar(fd) : await usersApi.updateBanner(fd);
      patchUser({ [kind]: res[kind] });
      toast.success(`${kind === 'avatar' ? 'Avatar' : 'Banner'} updated`);
    } catch (err) {
      toast.error(err.message || 'Upload failed');
    }
  };

  const changePassword = async () => {
    const pwErr = validatePasswordStrength(pw.newPassword);
    if (pwErr) return toast.error(pwErr);
    setPwBusy(true);
    try {
      const res = await authApi.changePassword(pw);
      if (res?.token) setToken(res.token);
      setPw({ currentPassword: '', newPassword: '' });
      toast.success('Password changed');
    } catch (err) {
      toast.error(err.message || 'Could not change password');
    } finally { setPwBusy(false); }
  };

  const setAccent = (accent) => {
    setForm((f) => ({ ...f, accent }));
    patchUser({ accent }); // live-preview the accent on the shell
  };

  const selectTheme = (next) => {
    if (next === theme) return;
    setTheme(next);
    toast.success(`Switched to ${next === 'light' ? 'Light' : 'Dark'} theme`);
  };

  const deleteAccount = async () => {
    if (!deletePassword) return toast.error('Enter your password to confirm');
    setDeleteBusy(true);
    try {
      await usersApi.deleteAccount({ password: deletePassword });
      toast.success('Your account has been deleted');
      await logout();
      navigate('/register');
    } catch (err) {
      toast.error(err.message || 'Could not delete account');
    } finally {
      setDeleteBusy(false);
      setDeleteOpen(false);
    }
  };

  return (
    <Page title="Settings" noRail>
      <div style={{ maxWidth: 680 }}>
        <Section title="Appearance" desc="Switch between Dark and Light theme across the app.">
          <div className="theme-grid" role="radiogroup" aria-label="Color theme">
            {[
              { key: 'dark', label: 'Dark', icon: 'moon', desc: 'Deep slate surfaces for low-light gaming' },
              { key: 'light', label: 'Light', icon: 'sun', desc: 'Bright, clean surfaces for daytime reading' },
            ].map((opt) => {
              const active = theme === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`theme-card ${active ? 'active' : ''}`}
                  onClick={() => selectTheme(opt.key)}
                >
                  <div className={`theme-preview ${opt.key}`}>
                    <div className="theme-preview-bar" />
                    <div className="theme-preview-card">
                      <span className="theme-preview-dot" />
                      <span className="theme-preview-line" />
                    </div>
                  </div>
                  <div className="spread" style={{ width: '100%' }}>
                    <span className="row gap-6" style={{ fontWeight: 700, fontSize: 14.5 }}>
                      <Icon name={opt.icon} size={15} /> {opt.label}
                    </span>
                    {active && <span className="chip chip-accent" style={{ padding: '2px 9px', fontSize: 11.5 }}>Active</span>}
                  </div>
                  <span className="text-xs dim">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        </Section>

        <Section title="Profile picture & banner">
          <div
            className="profile-banner"
            style={{
              height: 140, borderRadius: 'var(--r-lg)', marginBottom: 16,
              background: user.banner ? undefined : gradientFor(user.username),
            }}
          >
            {user.banner && <img src={mediaUrl(user.banner)} alt="" />}
          </div>
          <div className="row gap-16" style={{ alignItems: 'center' }}>
            <Avatar user={user} size={72} link={false} />
            <div className="row gap-8">
              <button className="btn btn-outline btn-sm" onClick={() => avatarRef.current?.click()}>Change avatar</button>
              <button className="btn btn-outline btn-sm" onClick={() => bannerRef.current?.click()}>Change banner</button>
            </div>
          </div>
          <input ref={avatarRef} type="file" accept="image/*" hidden onChange={(e) => { upload('avatar', e.target.files[0]); e.target.value = ''; }} />
          <input ref={bannerRef} type="file" accept="image/*" hidden onChange={(e) => { upload('banner', e.target.files[0]); e.target.value = ''; }} />
        </Section>

        <Section title="About you">
          <div className="field">
            <label className="label">Display name</label>
            <input className="input" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
          </div>
          <div className="field">
            <label className="label">Bio</label>
            <textarea className="textarea" maxLength={280} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="Tell other gamers about yourself…" />
          </div>
          <div className="field">
            <label className="label">Location</label>
            <input className="input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Mumbai, India" />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label">Gamer ID</label>
            <input className="input" value={user.gamerId || ''} disabled />
            <div className="text-xs dim mt-4">Your public handle — it can't be changed.</div>
          </div>
        </Section>

        <Section title="Platforms" desc="Which platforms do you play on?">
          <div className="row gap-8 wrap">
            {PLATFORMS.map((p) => (
              <button key={p} className={`chip ${form.platforms.includes(p) ? 'chip-accent' : ''}`} onClick={() => toggle('platforms', p)}>
                <PlatformIcon platform={p} size={13} /> {p}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Favorite genres">
          <div className="row gap-8 wrap">
            {GENRES.map((g) => (
              <button key={g} className={`chip ${form.genres.includes(g) ? 'chip-accent' : ''}`} onClick={() => toggle('genres', g)}>{g}</button>
            ))}
          </div>
        </Section>

        <Section title="Accent color" desc="Personalize your GameRIN theme.">
          <div className="row gap-8 wrap">
            {ACCENTS.map((a) => (
              <button
                key={a.key}
                onClick={() => setAccent(a.key)}
                title={a.label}
                style={{
                  width: 34, height: 34, borderRadius: 10, background: a.color,
                  border: form.accent === a.key ? '3px solid var(--text)' : '3px solid transparent',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
        </Section>

        <Section
          title="Verified Gaming Accounts & Ranks"
          desc="Verify Steam, Discord, and Twitch ownership, show LIVE Twitch status, and display competitive ranks."
        >
          <GamingAccountsPanel />
        </Section>

        <Section title="Links">
          <div className="row gap-8 wrap" style={{ marginBottom: 16 }}>
            {['youtube', 'twitch', 'discord', 'steam'].map((k) => (
              <input
                key={k}
                className="input"
                style={{ flex: '1 1 140px', textTransform: 'none' }}
                value={form.links[k] || ''}
                onChange={(e) => setForm({ ...form, links: { ...form.links, [k]: e.target.value } })}
                placeholder={`${k} username or URL`}
              />
            ))}
          </div>
          <button className="btn btn-primary" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </Section>

        <Section title="Account & verification" desc="Verify your email address anytime to secure your account.">
          <div className="row gap-8 wrap mb-12">
            <span className="chip chip-accent">
              <Icon name={user.isCreator ? 'crown' : 'gamepad'} size={13} />
              {user.isCreator ? 'Creator account' : 'Normal Gamer'}
            </span>
            {user.authProviders?.map((p) => (
              <span key={p} className="chip" style={{ textTransform: 'capitalize' }}>
                {p === 'local' ? 'Password enabled' : `${p} linked`}
              </span>
            ))}
          </div>
          <AccountVerifyPanel compact />
        </Section>

        <Section title="Blocked & muted accounts" desc="Manage accounts you have blocked or muted from your feeds.">
          {safetyLoading ? (
            <div className="text-sm dim">Loading…</div>
          ) : (
            <div className="col gap-12">
              <div>
                <div className="text-xs dim mb-6" style={{ fontWeight: 600 }}>Blocked ({safety.blocked.length})</div>
                {safety.blocked.length === 0 ? (
                  <div className="text-xs dim">No blocked accounts.</div>
                ) : (
                  <div className="col gap-8">
                    {safety.blocked.map((u) => (
                      <div key={u._id} className="spread gap-8">
                        <div className="row gap-8">
                          <Avatar user={u} size={30} />
                          <div>
                            <div className="text-sm" style={{ fontWeight: 600 }}>{u.displayName || u.username}</div>
                            <div className="text-xs dim">@{u.username}</div>
                          </div>
                        </div>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => unblock(u)}>
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="text-xs dim mb-6" style={{ fontWeight: 600 }}>Muted ({safety.muted.length})</div>
                {safety.muted.length === 0 ? (
                  <div className="text-xs dim">No muted accounts.</div>
                ) : (
                  <div className="col gap-8">
                    {safety.muted.map((u) => (
                      <div key={u._id} className="spread gap-8">
                        <div className="row gap-8">
                          <Avatar user={u} size={30} />
                          <div>
                            <div className="text-sm" style={{ fontWeight: 600 }}>{u.displayName || u.username}</div>
                            <div className="text-xs dim">@{u.username}</div>
                          </div>
                        </div>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => unmute(u)}>
                          Unmute
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </Section>

        <Section title="Change password">
          <PasswordField
            label="Current password"
            value={pw.currentPassword}
            onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
            showRules={false}
            autoComplete="current-password"
          />
          <PasswordField
            label="New password"
            value={pw.newPassword}
            onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
            showRules
            autoComplete="new-password"
          />
          <button className="btn btn-outline" onClick={changePassword} disabled={pwBusy}>
            {pwBusy ? 'Updating…' : 'Change password'}
          </button>
        </Section>

        <Section title="Account">
          <button className="btn btn-outline mb-16" onClick={logout}>Sign out</button>
          {!deleteOpen ? (
            <div>
              <button className="btn btn-outline" style={{ color: 'var(--danger)' }} onClick={() => setDeleteOpen(true)}>
                Delete account
              </button>
              <p className="text-xs dim mt-8" style={{ marginBottom: 0 }}>
                Permanently removes your profile, posts, comments and likes. This cannot be undone.
              </p>
              <div className="text-xs dim mt-12">
                <Link to="/privacy" className="tag">Privacy Policy</Link> ·{' '}
                <Link to="/terms" className="tag">Terms of Service</Link>
              </div>
            </div>
          ) : (
            <div className="card card-pad" style={{ borderColor: 'var(--danger)' }}>
              <p className="text-sm" style={{ marginTop: 0 }}>
                This deletes <b>everything</b> — your profile, {user.counts?.posts || 0} posts, comments, likes and follows.
                Enter your password to confirm.
              </p>
              <input
                className="input mb-8"
                type="password"
                placeholder="Your password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
              />
              <div className="row gap-8">
                <button className="btn btn-primary btn-sm" disabled={deleteBusy} onClick={deleteAccount}
                  style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }}>
                  {deleteBusy ? 'Deleting…' : 'Permanently delete'}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => { setDeleteOpen(false); setDeletePassword(''); }}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </Section>
      </div>
    </Page>
  );
}
