import { useState } from 'react';
import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';
import { postsApi, commentsApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { usePaginated } from '../hooks/useAsync.js';
import { timeAgo, compactNumber, linkifyParts } from '../utils/format.js';
import Spinner from './Spinner.jsx';

function CommentText({ content }) {
  const parts = linkifyParts(content || '');
  return (
    <>
      {parts.map((p, i) => {
        if (p.type === 'tag') return <Link key={i} to={`/tags/${p.value}`} className="tag">{p.raw}</Link>;
        if (p.type === 'mention') return <Link key={i} to={`/u/${p.value}`} className="tag">{p.raw}</Link>;
        return <span key={i}>{p.value}</span>;
      })}
    </>
  );
}

function CommentItem({ comment, onDelete }) {
  const { user, isAuthed } = useAuth();
  const toast = useToast();
  const [liked, setLiked] = useState(Boolean(comment.isLiked));
  const [likes, setLikes] = useState(comment.counts?.likes || 0);
  const isOwn = comment.isOwn || (user && String(comment.author?._id) === String(user._id));

  const toggleLike = async () => {
    if (!isAuthed) return toast.error('Sign in to like');
    const next = !liked;
    setLiked(next);
    setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
    try {
      const res = next ? await commentsApi.like(comment._id) : await commentsApi.unlike(comment._id);
      if (res?.likes != null) setLikes(res.likes);
    } catch {
      setLiked(!next);
      setLikes((n) => Math.max(0, n + (next ? -1 : 1)));
    }
  };

  const remove = async () => {
    if (!confirm('Delete this comment?')) return;
    try {
      await commentsApi.remove(comment._id);
      onDelete?.(comment._id);
    } catch (err) {
      toast.error(err.message || 'Could not delete');
    }
  };

  return (
    <div className="comment fade-in">
      <Avatar user={comment.author} size={38} />
      <div className="comment-bubble">
        <div className="row gap-8">
          <Link to={`/u/${comment.author?.username}`} className="post-author-name" style={{ fontSize: 14 }}>
            {comment.author?.displayName || comment.author?.username}
          </Link>
          <span className="text-xs dim">{timeAgo(comment.createdAt)}</span>
        </div>
        <div className="comment-body"><CommentText content={comment.content} /></div>
        <div className="comment-actions">
          <button className={liked ? 'liked' : ''} onClick={toggleLike}>
            <Icon name={liked ? 'heartFilled' : 'heart'} size={14} /> {likes > 0 && compactNumber(likes)}
          </button>
          {isOwn && <button onClick={remove}>Delete</button>}
        </div>
      </div>
    </div>
  );
}

/** Comment list + composer for a post. */
export default function CommentThread({ postId, onCountChange }) {
  const { user, isAuthed } = useAuth();
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [extra, setExtra] = useState([]); // locally-added comments
  const [removed, setRemoved] = useState(new Set());

  const { items, loading, loadingMore, hasMore, loadMore } = usePaginated(
    (page) => postsApi.comments(postId, { page, limit: 20 }),
    [postId]
  );

  const submit = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const { comment } = await postsApi.addComment(postId, { content: text.trim() });
      setExtra((prev) => [{ ...comment, isOwn: true }, ...prev]);
      setText('');
      onCountChange?.(1);
    } catch (err) {
      toast.error(err.message || 'Could not comment');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = (id) => {
    setRemoved((prev) => new Set(prev).add(id));
    setExtra((prev) => prev.filter((c) => c._id !== id));
    onCountChange?.(-1);
  };

  const all = [...extra, ...items].filter((c) => !removed.has(c._id));

  return (
    <div>
      {isAuthed ? (
        <div className="row gap-12 mb-16" style={{ alignItems: 'flex-start' }}>
          <Avatar user={user} size={38} link={false} />
          <div className="grow">
            <textarea
              className="textarea"
              style={{ minHeight: 60 }}
              placeholder="Add a comment…"
              value={text}
              maxLength={1000}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn btn-primary btn-sm" onClick={submit} disabled={busy || !text.trim()}>
                {busy ? 'Posting…' : 'Comment'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="card card-pad mb-16 text-sm muted center">
          <Link to="/login" className="tag">Sign in</Link>&nbsp;to join the conversation
        </div>
      )}

      {loading ? (
        <div className="center" style={{ padding: 24 }}><Spinner size="sm" /></div>
      ) : all.length === 0 ? (
        <p className="dim text-sm center" style={{ padding: 20 }}>No comments yet. Be the first.</p>
      ) : (
        <div>
          {all.map((c) => (
            <CommentItem key={c._id} comment={c} onDelete={handleDelete} />
          ))}
          {hasMore && (
            <button className="btn btn-ghost btn-sm btn-block mt-8" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? 'Loading…' : 'Load more comments'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
