import { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import Icon, { PlatformIcon } from './Icon.jsx';
import { postsApi, reportsApi, usersApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useMediaViewer } from '../context/MediaViewerContext.jsx';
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

const INLINE_SPEEDS = [1, 1.25, 1.5, 2, 0.5];

function aspectBadgeLabel(w, h) {
  if (!w || !h) return '';
  const r = w / h;
  if (r < 0.8) return '9:16 Reel';
  if (r >= 0.8 && r <= 1.15) return '1:1';
  if (r > 1.85) return 'Ultrawide';
  return '16:9';
}

function VideoMediaTile({ item, post, index, single, onOpenPlayBox }) {
  const videoRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rateIdx, setRateIdx] = useState(0);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [dims, setDims] = useState({ w: item.width || 0, h: item.height || 0 });
  const [dur, setDur] = useState(item.duration || 0);

  const src = mediaUrl(item.url);
  const speed = INLINE_SPEEDS[rateIdx] || 1;
  const ratio = dims.w && dims.h ? dims.w / dims.h : null;
  const isPortrait = ratio !== null && ratio < 0.85;

  const toggleInlinePlay = async (e) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v || error) return;
    if (v.paused) {
      try {
        await v.play();
      } catch {
        v.muted = true;
        setMuted(true);
        v.play().catch(() => {});
      }
    } else {
      v.pause();
    }
  };

  const toggleInlineMute = (e) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const cycleSpeed = (e) => {
    e.stopPropagation();
    const nextIdx = (rateIdx + 1) % INLINE_SPEEDS.length;
    setRateIdx(nextIdx);
    if (videoRef.current) videoRef.current.playbackRate = INLINE_SPEEDS[nextIdx];
  };

  const launchPlayBox = (e) => {
    e.stopPropagation();
    const v = videoRef.current;
    const t = v ? v.currentTime : 0;
    if (v && !v.paused) v.pause();
    onOpenPlayBox(index, t);
  };

  const badge = aspectBadgeLabel(dims.w, dims.h);
  const fmtSec = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  return (
    <div
      className={`inline-media-wrap ${isPortrait ? 'is-portrait' : ''} ${single ? 'single' : ''}`}
      onClick={launchPlayBox}
      title="Open in adaptive Play Box"
    >
      <video
        key={`${src}-${retryKey}`}
        ref={videoRef}
        src={src}
        playsInline
        preload="metadata"
        muted={muted}
        poster={item.thumbnail ? mediaUrl(item.thumbnail) : undefined}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth && v.videoHeight) setDims({ w: v.videoWidth, h: v.videoHeight });
          if (Number.isFinite(v.duration)) setDur(v.duration);
          v.playbackRate = speed;
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => {
          setError(true);
          setPlaying(false);
        }}
      />

      {error ? (
        <div className="inline-media-fallback" onClick={(e) => e.stopPropagation()}>
          <Icon name="alert" size={22} />
          <span className="text-xs">Video preview unavailable</span>
          <div className="row gap-6">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setError(false);
                setRetryKey((k) => k + 1);
              }}
            >
              Retry
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={launchPlayBox}>
              Open Player
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="inline-media-top" onClick={(e) => e.stopPropagation()}>
            <div className="row gap-6">
              {badge && <span className="tg-pill">{badge}</span>}
              {dur > 0 && <span className="tg-pill">{fmtSec(dur)}</span>}
            </div>
            <button
              type="button"
              className="inline-pill-btn"
              onClick={launchPlayBox}
              title="Open Play Box"
              aria-label="Open adaptive play box"
            >
              <Icon name="maximize" size={14} /> Play Box
            </button>
          </div>

          {!playing && (
            <button
              type="button"
              className="inline-center-play"
              onClick={launchPlayBox}
              aria-label="Play clip in Play Box"
            >
              <Icon name="play" size={24} />
            </button>
          )}

          <div className="inline-media-bar" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="inline-pill-btn"
              onClick={toggleInlinePlay}
              title={playing ? 'Pause' : 'Play inline'}
              aria-label={playing ? 'Pause' : 'Play inline'}
            >
              <Icon name={playing ? 'pause' : 'play'} size={14} />
            </button>
            <button
              type="button"
              className="inline-pill-btn"
              onClick={toggleInlineMute}
              title={muted ? 'Unmute' : 'Mute'}
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              <Icon name={muted ? 'mute' : 'volumeHigh'} size={14} />
            </button>
            <button
              type="button"
              className="inline-pill-btn"
              onClick={cycleSpeed}
              title="Cycle playback speed"
            >
              {speed}x
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function MediaGrid({ media, post, onOpenPlayBox }) {
  // Track image URLs that fail to load so broken images stay hidden cleanly.
  const [failed, setFailed] = useState({});
  const items = (media || []).slice(0, 4);
  const shown = items.filter((_, i) => !failed[i]);
  if (!shown.length) return null;
  const single = shown.length === 1;
  return (
    <div className="post-media" onClick={(e) => e.stopPropagation()}>
      <div className={`post-media-grid ${single ? 'single' : ''}`}>
        {items.map((m, i) => {
          if (failed[i]) return null;
          if (m.type === 'video') {
            return (
              <VideoMediaTile
                key={i}
                item={m}
                post={post}
                index={i}
                single={single}
                onOpenPlayBox={onOpenPlayBox}
              />
            );
          }
          return (
            <button
              key={i}
              type="button"
              className="inline-img-btn"
              onClick={() => onOpenPlayBox(i, 0)}
              aria-label="Open image viewer"
            >
              <img
                src={mediaUrl(m.url)}
                alt={m.alt || ''}
                loading="lazy"
                onError={() => setFailed((f) => ({ ...f, [i]: true }))}
              />
            </button>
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

function PollBlock({ poll, userVote, expired, busy, onVote }) {
  if (!poll?.question || !Array.isArray(poll.options) || poll.options.length < 2) return null;
  const totalVotes = poll.options.reduce((s, o) => s + (o.votes || 0), 0);
  const showResults = userVote !== null && userVote !== undefined || expired;

  return (
    <div className="poll-card mt-12" onClick={(e) => e.stopPropagation()}>
      <div className="spread gap-8 mb-10">
        <b style={{ fontSize: 15 }}>{poll.question}</b>
        <span className="text-xs dim">
          {expired ? 'Final results' : poll.expiresAt ? `Ends ${timeAgo(poll.expiresAt)}` : 'Active'}
        </span>
      </div>
      <div className="col gap-8">
        {poll.options.map((opt, idx) => {
          const votes = opt.votes || 0;
          const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
          const chosen = userVote === idx;
          return (
            <button
              key={idx}
              type="button"
              disabled={showResults || busy}
              onClick={() => onVote(idx)}
              className={`poll-opt ${chosen ? 'chosen' : ''} ${showResults ? 'revealed' : ''}`}
            >
              {showResults && <span className="poll-fill" style={{ width: `${pct}%` }} />}
              <span className="poll-label">
                <span>{opt.text}</span>
                {chosen && <Icon name="check" size={13} />}
              </span>
              {showResults && <span className="poll-pct">{pct}%</span>}
            </button>
          );
        })}
      </div>
      <div className="text-xs dim mt-8">
        {compactNumber(totalVotes)} {totalVotes === 1 ? 'vote' : 'votes'}
      </div>
    </div>
  );
}

export default function PostCard({ post: initial, playlist = null, onDelete, detail = false, canPin = false, onTogglePin }) {
  const { isAuthed, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { openMedia, openShare } = useMediaViewer();
  const [post, setPost] = useState(initial);
  const [liked, setLiked] = useState(Boolean(initial.isLiked));
  const [likes, setLikes] = useState(initial.counts?.likes || 0);
  const [saved, setSaved] = useState(Boolean(initial.isBookmarked));
  const [userVote, setUserVote] = useState(
    initial.userPollVote !== undefined && initial.userPollVote !== null ? initial.userPollVote : null
  );
  const [pollBusy, setPollBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(initial.content || '');
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');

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

  const share = () => {
    openShare(post);
  };

  const openPlayBox = (index = 0, startTime = 0) => {
    openMedia({
      post: { ...post, isBookmarked: saved },
      index,
      startTime,
      playlist,
      onBookmarkSync: (_id, nextSaved) => setSaved(Boolean(nextSaved)),
    });
  };

  const handleVotePoll = async (optionIndex) => {
    if (!isAuthed) return toast.error('Sign in to vote in polls');
    if (pollBusy) return;
    setPollBusy(true);
    try {
      const res = await postsApi.votePoll(post._id, optionIndex);
      if (res?.poll) {
        setPost((prev) => ({ ...prev, poll: res.poll }));
        setUserVote(optionIndex);
      }
    } catch (err) {
      toast.error(err.message || 'Could not record vote');
    } finally {
      setPollBusy(false);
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
            {post.visibility === 'followers' && (
              <span className="chip" style={{ padding: '1px 8px' }} title="Visible to followers only">
                <Icon name="lock" size={11} /> Followers
              </span>
            )}
            {post.isPinned && (
              <span className="chip chip-accent" style={{ padding: '1px 8px' }}>
                <Icon name="pin" size={11} /> Pinned
              </span>
            )}
            {post.kind === 'clip' && (
              <span className="chip-accent chip" style={{ padding: '1px 8px' }}>
                <Icon name="film" size={12} /> Clip
              </span>
            )}
          </div>
        </div>

        {(isOwn || isAuthed || canPin) && (
          <div style={{ position: 'relative' }}>
            <button
              className="btn-icon btn-ghost"
              title="More"
              aria-label="Post options"
              onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); setReporting(false); }}
            >
              <Icon name="dots" size={16} />
            </button>
            {menuOpen && (
              <div
                className="card"
                style={{ position: 'absolute', right: 0, top: 42, zIndex: 20, minWidth: 175, padding: 6 }}
                onClick={(e) => e.stopPropagation()}
              >
                {canPin && onTogglePin && !reporting && (
                  <button
                    className="btn btn-ghost btn-sm btn-block"
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => {
                      setMenuOpen(false);
                      onTogglePin(post);
                    }}
                    disabled={busy}
                  >
                    <Icon name="pin" size={14} /> {post.isPinned ? 'Unpin post' : 'Pin to top'}
                  </button>
                )}
                {isOwn && !editing && (
                  <>
                    <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start' }}
                      onClick={() => { setMenuOpen(false); openShare(post); }}>
                      <Icon name="chat" size={14} /> Share in Chat
                    </button>
                    <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start' }}
                      onClick={() => { setEditing(true); setEditText(post.content || ''); setMenuOpen(false); }}>
                      <Icon name="edit" size={14} /> Edit post
                    </button>
                    <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start', color: 'var(--danger)' }} onClick={remove} disabled={busy}>
                      <Icon name="trash" size={14} /> Delete
                    </button>
                  </>
                )}
                {!isOwn && !reporting && (
                  <>
                    <button className="btn btn-ghost btn-sm btn-block" style={{ justifyContent: 'flex-start' }}
                      onClick={() => { setMenuOpen(false); openShare(post); }}>
                      <Icon name="chat" size={14} /> Share in Chat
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

      <PollBlock
        poll={post.poll}
        userVote={userVote}
        expired={Boolean(post.poll?.expiresAt && new Date(post.poll.expiresAt) <= new Date())}
        busy={pollBusy}
        onVote={handleVotePoll}
      />

      <MediaGrid media={post.media} post={post} onOpenPlayBox={openPlayBox} />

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
