import { useState } from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import Avatar from '../components/Avatar.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon, { PlatformIcon } from '../components/Icon.jsx';
import { useAsync, useDebounce } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { adminApi } from '../services/endpoints.js';
import { timeAgo, compactNumber } from '../utils/format.js';

const REASON_LABEL = {
  spam: 'Spam',
  harassment: 'Harassment',
  hate: 'Hate',
  violence: 'Violence',
  sexual: 'Sexual content',
  misinformation: 'Misinformation',
  other: 'Other',
};

const SUSPENSION_REASONS = ['spam', 'harassment', 'hate', 'sexual content', 'other'];

const LOG_ACTION_LABEL = {
  report_dismissed: 'Dismissed report',
  post_hidden: 'Hidden post',
  post_restored: 'Restored post',
  post_deleted: 'Removed post',
  user_suspended: 'Suspended user',
  user_unsuspended: 'Unsuspended user',
  user_role_updated: 'Updated role',
  squad_closed: 'Closed squad',
};

function SuspendInlineForm({ username, busy, onConfirm, onCancel }) {
  const [reason, setReason] = useState('other');
  const [note, setNote] = useState('');

  return (
    <div className="squad-roster mt-12 fade-in">
      <div className="text-xs dim mb-8">Suspend @{username}</div>
      <div className="row gap-8 wrap">
        <select
          className="select"
          style={{ width: 'auto', minWidth: 160, padding: '7px 10px', fontSize: 13 }}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        >
          {SUSPENSION_REASONS.map((r) => (
            <option key={r} value={r} style={{ textTransform: 'capitalize' }}>
              {r}
            </option>
          ))}
        </select>
        <input
          className="input grow"
          style={{ padding: '7px 12px', fontSize: 13 }}
          maxLength={300}
          placeholder="Optional moderation note..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button
          type="button"
          className="btn btn-danger btn-sm"
          disabled={busy}
          onClick={() => onConfirm({ reason, note })}
        >
          {busy ? 'Suspending…' : 'Confirm suspend'}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function ReportsQueue({ onChanged }) {
  const toast = useToast();
  const [status, setStatus] = useState('pending');
  const [reasonFilter, setReasonFilter] = useState('');
  const [notes, setNotes] = useState({});
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, reload } = useAsync(
    () => adminApi.reports({ status, reason: reasonFilter || undefined, limit: 50 }),
    [status, reasonFilter]
  );

  const act = async (id, action) => {
    setBusyId(id);
    try {
      await adminApi.resolveReport(id, { action, note: notes[id] || '' });
      const label = {
        dismiss: 'Report dismissed',
        hide_post: 'Post hidden',
        restore_post: 'Post restored',
        delete_post: 'Post removed',
      }[action];
      toast.success(label || 'Updated');
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const suspendAuthor = async (userId, payload) => {
    setBusyId(userId);
    try {
      await adminApi.suspendUser(userId, payload);
      toast.success('User suspended');
      setSuspendTarget(null);
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Could not suspend user');
    } finally {
      setBusyId(null);
    }
  };

  const items = data?.items || [];
  const pendingCount = data?.pendingCount ?? 0;

  return (
    <div>
      <div className="spread wrap gap-8 mb-16">
        <div className="row gap-8 wrap">
          {['pending', 'resolved', 'dismissed', 'all'].map((s) => (
            <button
              key={s}
              className={`chip ${status === s ? 'chip-accent' : ''}`}
              onClick={() => setStatus(s)}
              style={{ textTransform: 'capitalize' }}
            >
              {s} {s === 'pending' && pendingCount > 0 ? `(${pendingCount})` : ''}
            </button>
          ))}
        </div>

        <select
          className="select"
          style={{ width: 'auto', minWidth: 160, padding: '7px 12px', fontSize: 13 }}
          value={reasonFilter}
          onChange={(e) => setReasonFilter(e.target.value)}
        >
          <option value="">All reasons</option>
          {Object.entries(REASON_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>

      <Loadable
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!items.length}
        emptyIcon="shield"
        emptyTitle="Queue is clear"
        emptyText="No reports match this filter."
      >
        <div className="col gap-12">
          {items.map((r) => {
            const post = r.post;
            const author = post?.author || r.postAuthor || {};
            const isActive = r.status === 'pending';
            const previewText = post?.content || r.contentPreview || '';

            return (
              <div key={r._id} className="card card-pad fade-in">
                <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
                  <span className="chip chip-accent">{REASON_LABEL[r.reason] || r.reason}</span>
                  <span className="text-xs dim">reported by</span>
                  {r.reporter ? (
                    <Link to={`/u/${r.reporter.username}`} className="text-sm" style={{ fontWeight: 600 }}>
                      @{r.reporter.username}
                    </Link>
                  ) : (
                    <span className="text-sm dim">[deleted user]</span>
                  )}
                  <span className="text-xs dim">· {timeAgo(r.createdAt)}</span>
                  <div className="grow" />
                  <span className={`chip ${r.status === 'pending' ? '' : 'chip-accent'}`} style={{ textTransform: 'capitalize' }}>
                    {r.status}
                  </span>
                </div>

                {r.details && <p className="text-sm muted mt-8">“{r.details}”</p>}

                <div className="squad-roster mt-12">
                  <div className="row gap-8 wrap mb-8">
                    {!post && <span className="chip" style={{ color: 'var(--danger)' }}>Deleted post snapshot</span>}
                    {post?.isHidden && (
                      <span className="chip" style={{ color: 'var(--warn)' }}>
                        <Icon name="alert" size={12} /> Hidden
                      </span>
                    )}
                  </div>

                  <div className="row gap-8 mb-8">
                    <Avatar user={author} size={26} link={Boolean(author.username)} />
                    {author.username ? (
                      <Link to={`/u/${author.username}`} className="text-sm" style={{ fontWeight: 600 }}>
                        {author.displayName || author.username}
                      </Link>
                    ) : (
                      <span className="text-sm dim">[deleted user]</span>
                    )}
                    {author.isSuspended && (
                      <span className="chip" style={{ color: 'var(--danger)' }}>Suspended</span>
                    )}
                  </div>

                  {previewText ? (
                    <p style={{ margin: 0, fontSize: 14 }}>
                      {previewText.length > 300 ? `${previewText.slice(0, 300)}…` : previewText}
                    </p>
                  ) : (
                    <span className="text-sm dim">Media-only post</span>
                  )}

                  {post?._id && (
                    <Link to={`/post/${post._id}`} className="tag text-xs" style={{ display: 'inline-block', marginTop: 8 }}>
                      Open post →
                    </Link>
                  )}
                </div>

                {!isActive && (r.resolvedBy || r.resolutionNote) && (
                  <div className="text-xs dim mt-8">
                    {r.resolvedBy && <>Handled by @{r.resolvedBy.username} · </>}
                    {r.resolvedAt && <>{timeAgo(r.resolvedAt)}</>}
                    {r.resolutionNote && <> — “{r.resolutionNote}”</>}
                  </div>
                )}

                {isActive && (
                  <div className="mt-12">
                    <input
                      className="input mb-8"
                      style={{ padding: '8px 12px', fontSize: 13 }}
                      maxLength={500}
                      placeholder="Optional moderator note (recorded in audit log)…"
                      value={notes[r._id] || ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [r._id]: e.target.value }))}
                    />
                    <div className="row gap-8 wrap">
                      <button
                        className="btn btn-outline btn-sm"
                        disabled={busyId === r._id}
                        onClick={() => act(r._id, 'dismiss')}
                      >
                        Dismiss
                      </button>
                      {post && (
                        post.isHidden ? (
                          <button
                            className="btn btn-outline btn-sm"
                            disabled={busyId === r._id}
                            onClick={() => act(r._id, 'restore_post')}
                          >
                            Restore post
                          </button>
                        ) : (
                          <button
                            className="btn btn-outline btn-sm"
                            disabled={busyId === r._id}
                            onClick={() => act(r._id, 'hide_post')}
                          >
                            Hide post
                          </button>
                        )
                      )}
                      {post && (
                        <button
                          className="btn btn-danger btn-sm"
                          disabled={busyId === r._id}
                          onClick={() => act(r._id, 'delete_post')}
                        >
                          Remove post
                        </button>
                      )}
                      {author?._id && !author.isSuspended && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--danger)' }}
                          onClick={() => setSuspendTarget(suspendTarget === r._id ? null : r._id)}
                        >
                          Suspend author
                        </button>
                      )}
                    </div>

                    {suspendTarget === r._id && author?._id && (
                      <SuspendInlineForm
                        username={author.username}
                        busy={busyId === author._id}
                        onConfirm={(payload) => suspendAuthor(author._id, payload)}
                        onCancel={() => setSuspendTarget(null)}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Loadable>
    </div>
  );
}

function ContentModeration({ onChanged }) {
  const toast = useToast();
  const [filter, setFilter] = useState('hidden');
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 250);
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, reload } = useAsync(
    () => adminApi.posts({ filter, q: debouncedQ || undefined, limit: 25 }),
    [filter, debouncedQ]
  );

  const toggleHidden = async (post) => {
    setBusyId(post._id);
    try {
      const nextHidden = !post.isHidden;
      await adminApi.setPostVisibility(post._id, { isHidden: nextHidden });
      toast.success(nextHidden ? 'Post hidden from public feeds' : 'Post restored');
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const removePost = async (postId) => {
    setBusyId(postId);
    try {
      await adminApi.deletePost(postId, 'Removed from content moderation');
      toast.success('Post permanently removed');
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Could not remove post');
    } finally {
      setBusyId(null);
    }
  };

  const items = data?.items || [];

  return (
    <div>
      <div className="spread wrap gap-8 mb-16">
        <div className="row gap-8 wrap">
          {[
            { key: 'hidden', label: 'Hidden' },
            { key: 'reported', label: 'Reported' },
            { key: 'all', label: 'All posts' },
          ].map((f) => (
            <button
              key={f.key}
              className={`chip ${filter === f.key ? 'chip-accent' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <input
          className="input"
          style={{ width: 240, padding: '8px 12px', fontSize: 13 }}
          placeholder="Search post text…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <Loadable
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!items.length}
        emptyIcon="shield"
        emptyTitle="No matching posts"
        emptyText={filter === 'hidden' ? 'No hidden posts right now.' : 'Try another filter or search term.'}
      >
        <div className="col gap-12">
          {items.map((p) => (
            <div key={p._id} className="card card-pad fade-in">
              <div className="row gap-8 wrap mb-8">
                <Avatar user={p.author} size={28} />
                <Link to={`/u/${p.author?.username}`} className="text-sm" style={{ fontWeight: 600 }}>
                  {p.author?.displayName || p.author?.username}
                </Link>
                <span className="text-xs dim">@{p.author?.username} · {timeAgo(p.createdAt)}</span>
                <div className="grow" />
                {p.isHidden && <span className="chip" style={{ color: 'var(--warn)' }}>Hidden</span>}
                {p.reportStats?.total > 0 && (
                  <span className="chip chip-accent">{p.reportStats.total} report(s)</span>
                )}
              </div>

              <p className="text-sm mb-12" style={{ lineHeight: 1.5 }}>
                {p.content ? (p.content.length > 260 ? `${p.content.slice(0, 260)}…` : p.content) : 'Media-only post'}
              </p>

              <div className="row gap-8 wrap">
                <Link to={`/post/${p._id}`} className="btn btn-ghost btn-sm">Open post</Link>
                <button
                  className="btn btn-outline btn-sm"
                  disabled={busyId === p._id}
                  onClick={() => toggleHidden(p)}
                >
                  {p.isHidden ? 'Restore post' : 'Hide post'}
                </button>
                <button
                  className="btn btn-danger btn-sm"
                  disabled={busyId === p._id}
                  onClick={() => removePost(p._id)}
                >
                  Remove post
                </button>
              </div>
            </div>
          ))}
        </div>
      </Loadable>
    </div>
  );
}

function UsersAdmin({ meId, onChanged }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const debouncedQ = useDebounce(q, 250);
  const [suspendingId, setSuspendingId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, reload } = useAsync(
    () => adminApi.users({ q: debouncedQ || undefined, filter, limit: 30 }),
    [debouncedQ, filter]
  );

  const suspend = async (u, payload) => {
    setBusyId(u._id);
    try {
      await adminApi.suspendUser(u._id, payload);
      toast.success(`@${u.username} suspended`);
      setSuspendingId(null);
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const unsuspend = async (u) => {
    setBusyId(u._id);
    try {
      await adminApi.unsuspendUser(u._id);
      toast.success(`@${u.username} reinstated`);
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const toggleCreator = async (u) => {
    setBusyId(u._id);
    try {
      await adminApi.updateUserRole(u._id, { isCreator: !u.isCreator });
      toast.success(`@${u.username} creator badge ${u.isCreator ? 'removed' : 'granted'}`);
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Could not update role');
    } finally {
      setBusyId(null);
    }
  };

  const changeRole = async (u, role) => {
    setBusyId(u._id);
    try {
      await adminApi.updateUserRole(u._id, { role });
      toast.success(`Updated @${u.username} role to ${role}`);
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Could not update role');
    } finally {
      setBusyId(null);
    }
  };

  const items = data?.items || [];

  return (
    <div>
      <div className="row gap-8 wrap mb-16">
        {['all', 'active', 'suspended', 'creators', 'admins'].map((f) => (
          <button
            key={f}
            className={`chip ${filter === f ? 'chip-accent' : ''}`}
            style={{ textTransform: 'capitalize' }}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>

      <input
        className="input mb-16"
        placeholder="Search by username, email or display name…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <Loadable
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!items.length}
        emptyIcon="user"
        emptyTitle="No users found"
        emptyText="Try a different search."
      >
        <div className="col gap-10">
          {items.map((u) => {
            const isSelf = String(u._id) === String(meId);
            return (
              <div key={u._id} className="card card-pad fade-in">
                <div className="row gap-12 wrap">
                  <Avatar user={u} size={40} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row gap-8 wrap">
                      <Link to={`/u/${u.username}`} className="nowrap" style={{ fontWeight: 600, fontSize: 14.5 }}>
                        {u.displayName || u.username}
                      </Link>
                      {u.role === 'admin' && <span className="chip chip-accent">Admin</span>}
                      {u.isCreator && <span className="badge badge-creator">Creator</span>}
                      {u.isSuspended && (
                        <span className="chip" style={{ color: 'var(--danger)' }}>
                          Suspended{u.suspensionReason ? `: ${u.suspensionReason}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="text-xs dim nowrap mt-4">
                      @{u.username} · {u.email} · {compactNumber(u.reputation || 0)} rep · {compactNumber(u.counts?.posts || 0)} posts
                    </div>
                    {u.isSuspended && u.suspensionNote && (
                      <div className="text-xs muted mt-4">Note: “{u.suspensionNote}”</div>
                    )}
                  </div>

                  <div className="row gap-8 wrap">
                    <button
                      type="button"
                      className={`btn btn-sm ${u.isCreator ? 'btn-accent' : 'btn-outline'}`}
                      disabled={busyId === u._id}
                      onClick={() => toggleCreator(u)}
                    >
                      {u.isCreator ? 'Creator ✓' : 'Grant creator'}
                    </button>

                    <select
                      className="select"
                      style={{ width: 'auto', padding: '6px 10px', fontSize: 12.5 }}
                      value={u.role}
                      disabled={busyId === u._id || isSelf}
                      onChange={(e) => changeRole(u, e.target.value)}
                    >
                      <option value="user">user</option>
                      <option value="creator">creator</option>
                      <option value="admin">admin</option>
                    </select>

                    {u.role !== 'admin' && !isSelf && (
                      u.isSuspended ? (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={busyId === u._id}
                          onClick={() => unsuspend(u)}
                        >
                          Unsuspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyId === u._id}
                          onClick={() => setSuspendingId(suspendingId === u._id ? null : u._id)}
                        >
                          Suspend
                        </button>
                      )
                    )}
                  </div>
                </div>

                {suspendingId === u._id && (
                  <SuspendInlineForm
                    username={u.username}
                    busy={busyId === u._id}
                    onConfirm={(payload) => suspend(u, payload)}
                    onCancel={() => setSuspendingId(null)}
                  />
                )}
              </div>
            );
          })}
        </div>
      </Loadable>
    </div>
  );
}

function SquadsAdmin({ onChanged }) {
  const toast = useToast();
  const [status, setStatus] = useState('open');
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, reload } = useAsync(
    () => adminApi.squads({ status, limit: 30 }),
    [status]
  );

  const closeLobby = async (squadId) => {
    setBusyId(squadId);
    try {
      await adminApi.closeSquad(squadId, 'Closed by moderator');
      toast.success('Squad lobby closed');
      reload();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Could not close squad');
    } finally {
      setBusyId(null);
    }
  };

  const items = data?.items || [];

  return (
    <div>
      <div className="row gap-8 mb-16 wrap">
        {['open', 'full', 'closed', 'all'].map((s) => (
          <button
            key={s}
            className={`chip ${status === s ? 'chip-accent' : ''}`}
            style={{ textTransform: 'capitalize' }}
            onClick={() => setStatus(s)}
          >
            {s}
          </button>
        ))}
      </div>

      <Loadable
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!items.length}
        emptyIcon="squad"
        emptyTitle="No squads found"
        emptyText="No lobbies match this status."
      >
        <div className="col gap-12">
          {items.map((s) => (
            <div key={s._id} className="card card-pad fade-in">
              <div className="spread wrap gap-8 mb-8">
                <div className="row gap-8 wrap">
                  <span className="chip chip-accent">
                    <Icon name="gamepad" size={13} /> {s.game?.shortName || s.game?.title || 'Game'}
                  </span>
                  <span className="chip"><PlatformIcon platform={s.platform} size={13} /> {s.platform}</span>
                  <span className="chip" style={{ textTransform: 'capitalize' }}>{s.visibility || 'public'}</span>
                  <span className="chip" style={{ textTransform: 'capitalize' }}>{s.status}</span>
                </div>
                <span className="text-xs dim">
                  {(s.currentPlayers || []).length} / {s.maxPlayers} players · {timeAgo(s.createdAt)}
                </span>
              </div>

              <div className="text-sm mb-8">{s.description}</div>
              <div className="spread wrap gap-8">
                <span className="text-xs dim">Host: @{s.creator?.username || 'unknown'}</span>
                {s.status !== 'closed' && (
                  <button
                    className="btn btn-danger btn-sm"
                    disabled={busyId === s._id}
                    onClick={() => closeLobby(s._id)}
                  >
                    Close lobby
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Loadable>
    </div>
  );
}

function AuditLog() {
  const { data, loading, error, reload } = useAsync(() => adminApi.logs({ limit: 40 }), []);
  const items = data?.items || [];

  return (
    <Loadable
      loading={loading}
      error={error}
      onRetry={reload}
      isEmpty={!items.length}
      emptyIcon="shield"
      emptyTitle="No moderation activity yet"
      emptyText="Actions taken by admins will appear here."
    >
      <div className="card" style={{ overflow: 'hidden' }}>
        {items.map((log) => (
          <div key={log._id} className="notif" style={{ alignItems: 'center' }}>
            <div className="notif-icon">
              <Icon name="shield" size={17} />
            </div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="notif-text">
                <b>@{log.actor?.username || 'admin'}</b>{' '}
                {LOG_ACTION_LABEL[log.action] || log.action}
                {log.targetUser?.username && (
                  <> · <Link to={`/u/${log.targetUser.username}`} className="tag">@{log.targetUser.username}</Link></>
                )}
              </div>
              {(log.reason || log.note || log.snapshot) && (
                <div className="text-xs dim nowrap mt-4">
                  {[log.reason, log.note, log.snapshot].filter(Boolean).join(' — ')}
                </div>
              )}
              <div className="text-xs dim mt-4">{timeAgo(log.createdAt)}</div>
            </div>
          </div>
        ))}
      </div>
    </Loadable>
  );
}

export default function Admin() {
  const { user } = useAuth();
  const [tab, setTab] = useState('reports');
  const [statsTick, setStatsTick] = useState(0);

  const statsRes = useAsync(
    () => (user?.role === 'admin' ? adminApi.stats() : Promise.resolve(null)),
    [user?.role, statsTick]
  );
  const stats = statsRes.data || {};
  const bumpStats = () => setStatsTick((n) => n + 1);

  if (!user || user.role !== 'admin') {
    return (
      <Page title="Admin" noRail>
        <div className="card card-pad center" style={{ padding: 48 }}>
          <div className="empty-icon-wrap"><Icon name="shield" size={26} /></div>
          <h2 style={{ marginBottom: 6 }}>Admins only</h2>
          <p className="muted">You do not have permission to view the moderation panel.</p>
        </div>
      </Page>
    );
  }

  return (
    <Page title="Moderation" noRail>
      <div className="stats-grid mb-20">
        {[
          { label: 'Pending reports', value: stats.pendingReports ?? 0, color: 'var(--warn)' },
          { label: 'Hidden posts', value: stats.hiddenPosts ?? 0, color: 'var(--info)' },
          { label: 'Suspended users', value: stats.suspendedUsers ?? 0, color: 'var(--danger)' },
          { label: 'Open squads', value: stats.openSquads ?? 0, color: 'var(--accent-2)' },
          { label: 'Resolved reports', value: stats.resolvedReports ?? 0, color: 'var(--success)' },
          { label: 'Total users', value: stats.totalUsers ?? 0, color: 'var(--text)' },
        ].map((card) => (
          <div key={card.label} className="stat-card">
            <div className="text-xs dim">{card.label}</div>
            <div className="stat-card-value" style={{ color: card.color }}>
              {compactNumber(card.value)}
            </div>
          </div>
        ))}
      </div>

      <div className="tabs mb-16" style={{ marginTop: 0 }}>
        {[
          { key: 'reports', icon: 'flag', label: `Reports${stats.pendingReports ? ` (${stats.pendingReports})` : ''}` },
          { key: 'content', icon: 'edit', label: 'Content' },
          { key: 'users', icon: 'squad', label: 'Users' },
          { key: 'squads', icon: 'gamepad', label: 'Squads' },
          { key: 'logs', icon: 'shield', label: 'Audit log' },
        ].map((t) => (
          <button
            key={t.key}
            className={`tab ${tab === t.key ? 'active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            <Icon name={t.icon} size={15} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'reports' && <ReportsQueue onChanged={bumpStats} />}
      {tab === 'content' && <ContentModeration onChanged={bumpStats} />}
      {tab === 'users' && <UsersAdmin meId={user._id} onChanged={bumpStats} />}
      {tab === 'squads' && <SquadsAdmin onChanged={bumpStats} />}
      {tab === 'logs' && <AuditLog />}
    </Page>
  );
}
