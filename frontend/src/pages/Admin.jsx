import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import Avatar from '../components/Avatar.jsx';
import Spinner from '../components/Spinner.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon from '../components/Icon.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { adminApi } from '../services/endpoints.js';
import { timeAgo } from '../utils/format.js';

const REASON_LABEL = {
  spam: 'Spam',
  harassment: 'Harassment',
  hate: 'Hate',
  violence: 'Violence',
  sexual: 'Sexual content',
  misinformation: 'Misinformation',
  other: 'Other',
};

function ReportsQueue() {
  const toast = useToast();
  const [status, setStatus] = useState('pending');
  const { data, loading, error, reload } = useAsync(() => adminApi.reports({ status, limit: 50 }), [status]);
  const [busyId, setBusyId] = useState(null);

  const act = async (id, action) => {
    setBusyId(id);
    try {
      await adminApi.resolveReport(id, { action });
      toast.success(
        action === 'dismiss' ? 'Report dismissed' : action === 'restore_post' ? 'Post restored' : 'Post removed'
      );
      reload();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const items = data?.items || [];
  const pendingCount = data?.pendingCount ?? 0;

  return (
    <div>
      <div className="row gap-8 mb-16 wrap">
        {['pending', 'resolved', 'dismissed'].map((s) => (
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

      <Loadable loading={loading} error={error} onRetry={reload} isEmpty={!items.length}
        emptyIcon="shield" emptyTitle="Queue is clear" emptyText="No reports with this status.">
        <div className="col gap-12">
          {items.map((r) => {
            const post = r.post || {};
            const author = post.author || {};
            const isActive = r.status === 'pending';
            return (
              <div key={r._id} className="card card-pad">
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

                {r.details && <p className="text-sm muted mt-8" style={{ marginBottom: 0 }}>“{r.details}”</p>}

                <div className="card card-pad mt-12" style={{ background: 'var(--surface-2)' }}>
                  {post.isHidden && <div className="text-xs row gap-4" style={{ color: 'var(--warn)', marginBottom: 6 }}><Icon name="alert" size={13} /> This post is currently hidden</div>}
                  <div className="row gap-8" style={{ alignItems: 'center', marginBottom: 8 }}>
                    <Avatar user={author} size={26} link={false} />
                    <span className="text-sm" style={{ fontWeight: 600 }}>{author.displayName || author.username || 'unknown'}</span>
                    {author.isSuspended && <span className="chip" style={{ color: 'var(--danger)' }}>suspended</span>}
                  </div>
                  {post.content
                    ? <p style={{ margin: 0, fontSize: 14 }}>{post.content.length > 300 ? `${post.content.slice(0, 300)}…` : post.content}</p>
                    : <span className="text-sm dim">Media-only post</span>}
                  {post._id && (
                    <Link to={`/post/${post._id}`} className="text-xs dim" style={{ display: 'inline-block', marginTop: 8 }}>
                      Open post →
                    </Link>
                  )}
                </div>

                {isActive && (
                  <div className="row gap-8 mt-12 wrap">
                    <button className="btn btn-outline btn-sm" disabled={busyId === r._id} onClick={() => act(r._id, 'dismiss')}>
                      Dismiss report
                    </button>
                    {post.isHidden && (
                      <button className="btn btn-outline btn-sm" disabled={busyId === r._id} onClick={() => act(r._id, 'restore_post')}>
                        Restore post
                      </button>
                    )}
                    <button className="btn btn-primary btn-sm" disabled={busyId === r._id} onClick={() => act(r._id, 'delete_post')}
                      style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }}>
                      Remove post
                    </button>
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

function UsersAdmin() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useAsync(() => adminApi.users({ q, limit: 30 }), [q]);
  const [busyId, setBusyId] = useState(null);

  const toggleSuspend = async (u) => {
    const suspending = !u.isSuspended;
    const note = suspending ? prompt(suspending ? `Reason for suspending @${u.username}?` : '') : null;
    if (suspending && note === null) return; // cancelled
    setBusyId(u._id);
    try {
      if (suspending) await adminApi.suspendUser(u._id, { reason: 'other', note: note || '' });
      else await adminApi.unsuspendUser(u._id);
      toast.success(`@${u.username} ${suspending ? 'suspended' : 'reinstated'}`);
      reload();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const items = data?.items || [];

  return (
    <div>
      <input
        className="input mb-16"
        placeholder="Search by username, email or display name…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <Loadable loading={loading} error={error} onRetry={reload} isEmpty={!items.length}
        emptyIcon="user" emptyTitle="No users found" emptyText="Try a different search.">
        <div className="card" style={{ overflow: 'hidden' }}>
          {items.map((u) => (
            <div key={u._id} className="widget-row" style={{ padding: '10px 14px' }}>
              <Avatar user={u} size={36} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="row gap-8" style={{ alignItems: 'center' }}>
                  <Link to={`/u/${u.username}`} className="nowrap" style={{ fontWeight: 600, fontSize: 14 }}>
                    {u.displayName || u.username}
                  </Link>
                  {u.role === 'admin' && <span className="chip chip-accent">admin</span>}
                  {u.isSuspended && <span className="chip" style={{ color: 'var(--danger)' }}>suspended</span>}
                </div>
                <div className="text-xs dim nowrap">@{u.username} · {u.email} · Lv from rep {u.reputation}</div>
              </div>
              {u.role !== 'admin' && (
                <button
                  className={`btn btn-sm ${u.isSuspended ? 'btn-outline' : 'btn-outline'}`}
                  style={u.isSuspended ? {} : { color: 'var(--danger)' }}
                  disabled={busyId === u._id}
                  onClick={() => toggleSuspend(u)}
                >
                  {u.isSuspended ? 'Unsuspend' : 'Suspend'}
                </button>
              )}
            </div>
          ))}
        </div>
      </Loadable>
    </div>
  );
}

export default function Admin() {
  const { user } = useAuth();
  const [tab, setTab] = useState('reports');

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
      <div className="row gap-8 mb-16">
        <button className={`chip ${tab === 'reports' ? 'chip-accent' : ''}`} onClick={() => setTab('reports')}><Icon name="flag" size={13} /> Reports</button>
        <button className={`chip ${tab === 'users' ? 'chip-accent' : ''}`} onClick={() => setTab('users')}><Icon name="squad" size={13} /> Users</button>
      </div>
      {tab === 'reports' ? <ReportsQueue /> : <UsersAdmin />}
    </Page>
  );
}
