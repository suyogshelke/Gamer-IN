import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import Icon, { PlatformIcon } from './Icon.jsx';
import { postsApi, reportsApi, usersApi, chatsApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { timeAgo, compactNumber, linkifyParts, mediaUrl } from '../utils/format.js';

/** Render post text with #tags and @mentions turned into links. */
function PostText({ content }) {
  const parts = linkifyParts(content || '');
  return (
    <span>
      {parts.map((p, i) => {
        if (p.type === 'tag') return <Link key={i} to={`/tags/${p.value}`} className="tag">{p.raw}</Link>;
        if (p.type === 'mention') return <Link key={i} to={`/u/${p.value}`} className="tag">{p.raw}</Link>;
        return <span key={i}>{p.value}</span>;
      })}
    </span>
  );
}

function MediaGrid({ media }) {
  // Track any item whose URL fails to load so we can hide it instead of showing
  // a broken-image icon. Covers both external demo art and deleted uploads.
  const [failed, setFailed] = useState({});
  const items = (media || []).slice(0, 4);
  const shown = items.filter((_, i) => !failed[i]);
  if (!shown.length) return null;
  const single = shown.length === 1;
  return (
    <div className={`post-media`}>
      <div className={`post-media-grid ${single ? 'single' : ''}`}>
        {items.map((m, i) => {
          if (failed[i]) return null;
          const markFailed = () => setFailed((f) => ({ ...f, [i]: true }));
          return m.type === 'video' ? (
            <video
              key={i}
              src={mediaUrl(m.url)}
              controls
              preload="metadata"
              poster={m.thumbnail ? mediaUrl(m.thumbnail) : undefined}
              onError={markFailed}
            />
          ) : (
            <img key={i} src={mediaUrl(m.url)} alt={m.alt || ''} loading="lazy" onError={markFailed} />
          );
        })}
      </div>
    </div>
  );
}

const REPORT_REASONS = [
  { key: 'spam', label: 'Spam or scam' },
  { key: 'harassment', label: 'Harassment or bullying' },
  { key: 'hate', label: 'Hate speech' },
  { key: 'violence', label: 'Violence or threats' },
  { key: 'sexual', label: 'Sexual content' },
  { key: 'misinformation', label: 'Misinformation' },
  { key: 'other', label: 'Something else' },
];

export default function PostCard({ post: initial, onDelete, detail = false }) {
  const { isAuthed, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [post, setPost] = useState(initial);
  const [liked, setLiked] = useState(Boolean(initial.isLiked));
  const [likes, setLikes] = useState(initial.counts?.likes || 0);
  const [saved, setSaved] = useState(Boolean(initial.isBookmarked));
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(initial.content || '');
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [sharingToFriend, setSharingToFriend] = useState(false);
  const [dmFriends, setDmFriends] = useState(null);

  const author = post.author || {};
  const isOwn = post.isOwn || (user && String(author._id) === String(user._id));

  const toggleLike = async () => {
    if (!isAuthed) return toast.error('Sign in to like posts');
    const next = !liked;
    setLiked(next);
    setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
    try {
      const res = next ? await postsApi.like(post._id) : await postsApi.unlike(post._id);
      if (res?.likes != null) setLikes(res.likes);
    } catch (err) {
      setLiked(!next);
      setLikes((n) => Math.max(0, n + (next ? -1 : 1)));
      toast.error(err.message || 'Could not like');
    }
  };

  const toggleSave = async () => {
    if (!isAuthed) return toast.error('Sign in to save posts');
    const next = !saved;
    setSaved(next);
    try {
      if (next) await postsApi.bookmark(post._id);
      else await postsApi.unbookmark(post._id);
      toast.success(next ? 'Saved' : 'Removed from saved');
    } catch (err) {
      setSaved(!next);
      toast.error(err.message || 'Could not save');
    }
  };

  const share = async () => {
    const url = `${window.location.origin}/post/${post._id}`;
    try {
      // Native share sheet on phones; clipboard fallback everywhere else.
      if (navigator.share) {
        await navigator.share({ title: author.displayName || 'GameRIN', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success('Link copied');
    } catch {
      /* user dismissed the share sheet - nothing to do */
    }
  };

  const remove = async () => {
    if (!confirm('Delete this post?')) return;
    setBusy(true);
    try {
      await postsApi.remove(post._id);
      toast.success('Post deleted');
      onDelete?.(post._id);
    } catch (err) {
      toast.error(err.message || 'Could not delete');
    } finally {
      setBusy(false);
      setMenuOpen(false);
    }
  };

  const saveEdit = async () => {
    const text = editText.trim();
    if (!text && !post.media?.length) return toast.error('A post needs text or media');
    setBusy(true);
    try {
      const { post: updated } = await postsApi.update(post._id, { content: text });
      setPost((p) => ({ ...p, ...updated, isOwn: true }));
      setEditing(false);
      toast.success('Post updated');
    } catch (err) {
      toast.error(err.message || 'Could not update');
    } finally {
      setBusy(false);
      setMenuOpen(false);
    }
  };

  const submitReport = async (e) => {
    e.preventDefault();
    if (!reportReason) return;
    setBusy(true);
    try {
      await reportsApi.create({ postId: post._id, reason: reportReason, details: reportDetails });
      toast.success('Report sent. Moderators will take a look.');
      setReporting(false);
      setReportReason('');
      setReportDetails('');
    } catch (err) {
      toast.error(err.message || 'Could not send report');
    } finally {
      setBusy(false);
      setMenuOpen(false);
    }
  };

  const openShareToFriend = async () => {
    setSharingToFriend(true);
    setReporting(false);
    if (!dmFriends) {
      try {
        const res = await chatsApi.list();
        setDmFriends(res.friends || []);
      } catch {
        setDmFriends([]);
      }
    }
  };

  const sendPostToFriend = async (friend) => {
    setBusy(true);
    try {
      const { conversation } = await chatsApi.openWith(friend._id);
      await chatsApi.send(conversation._id, { sharedPostId: post._id });
      toast.success(`Sent to @${friend.username}`);
      setSharingToFriend(false);
      setMenuOpen(false);
    } catch (err) {
      toast.error(err.message || 'Could not send post');
    } finally {
      setBusy(false);
    }
  };

  const muteAuthor = async () => {
    if (!author._id) return;
    setBusy(true);
    try {
      await usersApi.mute(author._id);
      toast.info(`Muted @${author.username}`);
      setMenuOpen(false);
      onDelete?.(post._id);
    } catch (err) {
      toast.error(err.message || 'Could not mute user');
    } finally {
      setBusy(false);
    }
  };

  const blockAuthor = async () => {
    if (!author._id) return;
    if (!confirm(`Block @${author.username}? You won't see each other's posts or interact.`)) return;
    setBusy(true);
    try {
      await usersApi.block(author._id);
      toast.info(`Blocked @${author.username}`);
      setMenuOpen(false);
      onDelete?.(post._id);
    } catch (err) {
      toast.error(err.message || 'Could not block user');
    } finally {
      setBusy(false);
    }
  };

  const goToPost = (e) => {
    if (detail) return;
    // Don't hijack clicks on links, buttons, media.
    if (e.target.closest('a, button, video, .post-actions')) return;
    navigate(`/post/${post._id}`);
  };

  return (
    <article className="post fade-in" onClick={goToPost} style={{ cursor: detail ? 'default' : 'pointer' }}>
      <div className="post-head">
        <Avatar user={author} size={44} />
        <div className="grow" style={{ minWidth: 0 }}>
          <Link to={`/u/${author.username}`} className="post-author-name" onClick={(e) => e.stopPropagation()}>
            {author.displayName || author.username}
            {author.isCreator && <span className="badge badge-creator">Creator</span>}
          </Link>
          <div className="post-meta">
            <span>@{author.username}</span>
            <span className="dot-sep">{timeAgo(post.createdAt)}</span>
            {post.isEdited && <span className="dot-sep">edited</span>}
            {post.kind === 'clip' && (
              <span className="chip-accent chip" style={{ padding: '1px 8px' }}>
                <Icon name="film" size={12} /> Clip
              </span>
            )}
          </div>
        </div>

        {(isOwn || isAuthed) && (
          <div style={{ position: 'relative' }}>
            <button
              className="btn-icon btn-ghost"
              title="More"
              aria-label="Post options"
              onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); setReporting(false); setSharingToFriend(false); }}
            >
              <Icon name="dots" size={16} />
            </button>
            {menuOpen && (
              <div
                className="card"
                style={{ position: 'absolute', right: 0, top: 42, zIndex: 20, minWidth: 175, padding: 6 }}
                onClick={(e) => e.stopPropagation()}
              >
                {isOwn && !editing && (
                  <>
                    <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start' }}
                      onClick={() => { setEditing(true); setEditText(post.content || ''); setMenuOpen(false); }}>
                      <Icon name="edit" size={14} /> Edit post
                    </button>
                    <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start', color: 'var(--danger)' }} onClick={remove} disabled={busy}>
                      <Icon name="trash" size={14} /> Delete
                    </button>
                  </>
                )}
                {!isOwn && !reporting && !sharingToFriend && (
                  <>
                    <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start' }}
                      onClick={openShareToFriend}>
                      <Icon name="chat" size={14} /> Send to friend
                    </button>
                    <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start' }}
                      onClick={muteAuthor} disabled={busy}>
                      <Icon name="mute" size={14} /> Mute @{author.username}
                    </button>
                    <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start', color: 'var(--danger)' }}
                      onClick={blockAuthor} disabled={busy}>
                      <Icon name="ban" size={14} /> Block @{author.username}
                    </button>
                    <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start' }}
                      onClick={() => setReporting(true)}>
                      <Icon name="flag" size={14} /> Report
                    </button>
                  </>
                )}
                {sharingToFriend && (
                  <div style={{ padding: 6, minWidth: 205 }}>
                    <div className="spread mb-6">
                      <span className="text-xs dim">Send to mutual friend</span>
                      <button type="button" className="btn-ghost text-xs" onClick={() => setSharingToFriend(false)}>Back</button>
                    </div>
                    {!dmFriends ? (
                      <div className="text-xs dim" style={{ padding: 8 }}>Loading…</div>
                    ) : dmFriends.length === 0 ? (
                      <div className="text-xs dim" style={{ padding: 6 }}>No mutual friends yet.</div>
                    ) : (
                      <div className="col gap-4" style={{ maxHeight: 160, overflowY: 'auto' }}>
                        {dmFriends.map((f) => (
                          <button
                            key={f._id}
                            type="button"
                            className="btn btn-ghost btn-sm btn-block"
                            style={{ justifyContent: 'flex-start', gap: 8 }}
                            disabled={busy}
                            onClick={() => sendPostToFriend(f)}
                          >
                            <Avatar user={f} size={22} link={false} />
                            <span className="truncate">{f.displayName || f.username}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {reporting && (
                  <form onSubmit={submitReport} style={{ padding: 4, minWidth: 210 }}>
                    <div className="text-xs dim" style={{ marginBottom: 6 }}>Why are you reporting this?</div>
                    {REPORT_REASONS.map((r) => (
                      <label key={r.key} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, padding: '3px 2px', cursor: 'pointer' }}>
                        <input type="radio" name="report-reason" value={r.key}
                          checked={reportReason === r.key}
                          onChange={() => setReportReason(r.key)} required />
                        {r.label}
                      </label>
                    ))}
                    <textarea
                      className="textarea"
                      style={{ minHeight: 44, fontSize: 13, marginTop: 6 }}
                      maxLength={500}
                      placeholder="Details (optional)"
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                    />
                    <div className="row gap-8" style={{ marginTop: 6 }}>
                      <button type="submit" className="btn btn-primary btn-sm grow" disabled={busy || !reportReason}>
                        Send
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setReporting(false); setMenuOpen(false); }}>
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {editing && (
        <div className="card card-pad mb-12" onClick={(e) => e.stopPropagation()}>
          <textarea
            className="textarea"
            autoFocus
            maxLength={2000}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
          />
          <div className="row gap-8" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)} disabled={busy}>Cancel</button>
            <button className="btn btn-primary btn-sm" onClick={saveEdit} disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      )}

      {(post.game || post.community || post.platform) && (
        <div className="row gap-8 wrap mb-12">
          {post.game && (
            <Link to={`/games/${post.game.slug}`} className="post-context" onClick={(e) => e.stopPropagation()}>
              <Icon name="gamepad" size={14} /> {post.game.shortName || post.game.title}
            </Link>
          )}
          {post.community && (
            <Link to={`/communities/${post.community.slug}`} className="post-context" onClick={(e) => e.stopPropagation()}>
              <Icon name="community" size={14} /> {post.community.name}
            </Link>
          )}
          {post.platform && (
            <span className="chip">
              <PlatformIcon platform={post.platform} size={13} /> {post.platform}
            </span>
          )}
        </div>
      )}

      {post.content && !editing && <div className="post-body"><PostText content={post.content} /></div>}

      {post.kind === 'achievement' && post.achievement && (
        <div className="achievement-post">
          <div className="achievement-icon-box">
            <Icon name="trophy" size={24} />
          </div>
          <div>
            <div className="text-xs dim" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>Achievement unlocked</div>
            <b style={{ fontSize: 16 }}>{post.achievement.title}</b>
          </div>
        </div>
      )}

      <MediaGrid media={post.media} />

      <div className="post-actions" onClick={(e) => e.stopPropagation()}>
        <button className={`action-btn ${liked ? 'liked' : ''}`} onClick={toggleLike} aria-label="Like">
          <span className="ico"><Icon name={liked ? 'heartFilled' : 'heart'} size={17} /></span>
          {likes > 0 && compactNumber(likes)}
        </button>
        <button className="action-btn" onClick={() => navigate(`/post/${post._id}`)} aria-label="Comment">
          <span className="ico"><Icon name="comment" size={17} /></span>
          {post.counts?.comments > 0 && compactNumber(post.counts.comments)}
        </button>
        <button className="action-btn" onClick={share} title="Share" aria-label="Share">
          <span className="ico"><Icon name="share" size={17} /></span>
        </button>
        <button className={`action-btn ${saved ? 'liked' : ''}`} onClick={toggleSave} title={saved ? 'Remove from saved' : 'Save post'} aria-label="Save">
          <span className="ico"><Icon name={saved ? 'bookmarkFilled' : 'bookmark'} size={17} /></span>
        </button>
      </div>
    </article>
  );
}
