import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import { postsApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { timeAgo, compactNumber, linkifyParts, mediaUrl } from '../utils/format.js';
import { PLATFORM_EMOJI } from '../utils/constants.js';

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

export default function PostCard({ post: initial, onDelete, detail = false }) {
  const { isAuthed, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [post, setPost] = useState(initial);
  const [liked, setLiked] = useState(Boolean(initial.isLiked));
  const [likes, setLikes] = useState(initial.counts?.likes || 0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);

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

  const share = () => {
    const url = `${window.location.origin}/post/${post._id}`;
    navigator.clipboard?.writeText(url);
    toast.success('Link copied');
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
            {post.kind === 'clip' && <span className="chip-accent chip" style={{ padding: '1px 8px' }}>🎬 Clip</span>}
          </div>
        </div>

        {isOwn && (
          <div style={{ position: 'relative' }}>
            <button className="btn-icon btn-ghost" onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}>⋯</button>
            {menuOpen && (
              <div className="card" style={{ position: 'absolute', right: 0, top: 42, zIndex: 20, minWidth: 140, padding: 6 }} onClick={(e) => e.stopPropagation()}>
                <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start', color: 'var(--danger)' }} onClick={remove} disabled={busy}>
                  🗑 Delete
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {(post.game || post.community || post.platform) && (
        <div className="row gap-8 wrap mb-12">
          {post.game && (
            <Link to={`/games/${post.game.slug}`} className="post-context" onClick={(e) => e.stopPropagation()}>
              🎮 {post.game.shortName || post.game.title}
            </Link>
          )}
          {post.community && (
            <Link to={`/communities/${post.community.slug}`} className="post-context" onClick={(e) => e.stopPropagation()}>
              {post.community.emoji || '👥'} {post.community.name}
            </Link>
          )}
          {post.platform && <span className="chip">{PLATFORM_EMOJI[post.platform]} {post.platform}</span>}
        </div>
      )}

      {post.content && <div className="post-body"><PostText content={post.content} /></div>}

      {post.kind === 'achievement' && post.achievement && (
        <div className="achievement-post">
          <span className="achievement-emoji">{post.achievement.emoji || '🏆'}</span>
          <div>
            <div className="text-xs dim" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>Achievement unlocked</div>
            <b style={{ fontSize: 16 }}>{post.achievement.title}</b>
          </div>
        </div>
      )}

      <MediaGrid media={post.media} />

      <div className="post-actions" onClick={(e) => e.stopPropagation()}>
        <button className={`action-btn ${liked ? 'liked' : ''}`} onClick={toggleLike}>
          <span className="ico">{liked ? '❤️' : '🤍'}</span>
          {likes > 0 && compactNumber(likes)}
        </button>
        <button className="action-btn" onClick={() => navigate(`/post/${post._id}`)}>
          <span className="ico">💬</span>
          {post.counts?.comments > 0 && compactNumber(post.counts.comments)}
        </button>
        <button className="action-btn" onClick={share}>
          <span className="ico">🔗</span>
        </button>
      </div>
    </article>
  );
}
