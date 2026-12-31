import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';
import { chatsApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { mediaUrl } from '../utils/format.js';

/**
 * Reusable Share Panel used inside both PostCard's Share modal and Telegram-style
 * MediaPlayModal. Lets users share any clip, image, or post directly to any gamer
 * on GameRIN via Chat Box (powered by indexed search + inbox contacts) or copy URL.
 */
export function SharePostPanel({ post, onClose, embedded = false }) {
  const { isAuthed } = useAuth();
  const toast = useToast();

  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [recentPeers, setRecentPeers] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [searching, setSearching] = useState(false);
  const [sendingId, setSendingId] = useState(null);
  const [sentMap, setSentMap] = useState({}); // userId -> conversationId

  useEffect(() => {
    if (!isAuthed) return undefined;
    let alive = true;
    setLoadingList(true);
    chatsApi
      .list()
      .then((res) => {
        if (!alive) return;
        const map = new Map();
        for (const c of res.conversations || []) {
          if (c.peer?._id) map.set(String(c.peer._id), { ...c.peer, tag: c.isFriend ? 'Friend' : 'Recent' });
        }
        for (const f of res.friends || []) {
          if (f?._id && !map.has(String(f._id))) map.set(String(f._id), { ...f, tag: 'Friend' });
        }
        setRecentPeers([...map.values()]);
      })
      .catch(() => {
        if (alive) setRecentPeers([]);
      })
      .finally(() => {
        if (alive) setLoadingList(false);
      });
    return () => {
      alive = false;
    };
  }, [isAuthed]);

  useEffect(() => {
    const q = query.trim();
    if (!isAuthed || !q) {
      setSearchResults([]);
      setSearching(false);
      return undefined;
    }
    const controller = new AbortController();
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const res = await chatsApi.searchUsers(q, { limit: 12 }, controller.signal);
        if (!controller.signal.aborted) setSearchResults(res.items || []);
      } catch (err) {
        if (!controller.signal.aborted && err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
          setSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 160);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [isAuthed, query]);

  const displayedRecipients = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return recentPeers;
    const byId = new Map();
    for (const u of searchResults) {
      byId.set(String(u._id), u);
    }
    for (const u of recentPeers) {
      const text = `${u.displayName || ''} ${u.username || ''}`.toLowerCase();
      if (text.includes(q) && !byId.has(String(u._id))) {
        byId.set(String(u._id), u);
      }
    }
    return [...byId.values()];
  }, [query, recentPeers, searchResults]);

  const sendViaChat = async (recipient) => {
    if (!post?._id || !recipient?._id || sendingId) return;
    setSendingId(String(recipient._id));
    try {
      const { conversation } = await chatsApi.openWith(recipient._id);
      await chatsApi.send(conversation._id, {
        content: note.trim(),
        sharedPostId: post._id,
      });
      setSentMap((prev) => ({ ...prev, [String(recipient._id)]: conversation._id }));
      toast.success(`Shared to @${recipient.username} in Chat`);
    } catch (err) {
      toast.error(err.message || 'Could not send via Chat');
    } finally {
      setSendingId(null);
    }
  };

  const postUrl = `${window.location.origin}/post/${post?._id}`;
  const firstMedia = post?.media?.[0];
  const itemTypeLabel =
    post?.kind === 'clip' || firstMedia?.type === 'video'
      ? 'Clip'
      : firstMedia?.type === 'image'
      ? 'Image'
      : 'Post';

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(postUrl);
      toast.success('Link copied to clipboard');
    } catch {
      toast.error('Could not copy link');
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({
        title: `${post?.author?.displayName || 'GameRIN'} ${itemTypeLabel}`,
        text: (post?.content || '').slice(0, 120),
        url: postUrl,
      });
    } catch {
      /* cancelled by user */
    }
  };

  return (
    <div
      className={embedded ? 'tg-share-drawer' : 'card card-pad tg-share-modal'}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="spread mb-12">
        <div className="row gap-8">
          <Icon name="share" size={16} />
          <b style={{ fontSize: 15 }}>Share {itemTypeLabel}</b>
        </div>
        {onClose && (
          <button type="button" className="btn-icon btn-ghost" style={{ width: 30, height: 30 }} onClick={onClose} aria-label="Close share">
            <Icon name="close" size={15} />
          </button>
        )}
      </div>

      {/* Compact preview of what is being shared */}
      <div
        className="row gap-10 mb-12"
        style={{
          padding: 10,
          borderRadius: 12,
          background: 'var(--surface-2)',
          border: '1px solid var(--glass-border)',
        }}
      >
        {firstMedia?.type === 'video' ? (
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 8,
              background: '#0b0e18',
              overflow: 'hidden',
              position: 'relative',
              flexShrink: 0,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {firstMedia.thumbnail ? (
              <img src={mediaUrl(firstMedia.thumbnail)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.78 }} />
            ) : null}
            <span style={{ position: 'absolute', color: '#fff', display: 'grid', placeItems: 'center' }}>
              <Icon name="play" size={16} />
            </span>
          </div>
        ) : firstMedia?.type === 'image' ? (
          <img
            src={mediaUrl(firstMedia.url)}
            alt=""
            style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
          />
        ) : (
          <div style={{ width: 40, height: 40, borderRadius: 8, background: 'var(--accent-soft)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            <Icon name="edit" size={16} />
          </div>
        )}
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="text-xs dim">@{post?.author?.username || 'gamer'} · {itemTypeLabel}</div>
          <div className="text-sm nowrap" style={{ marginTop: 2 }}>
            {post?.content || `${itemTypeLabel} on GameRIN`}
          </div>
        </div>
      </div>

      {isAuthed ? (
        <>
          <div className="col gap-8 mb-10">
            <input
              className="input"
              style={{ padding: '8px 12px', fontSize: 13 }}
              placeholder="Search gamer by name or @username…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <input
              className="input"
              style={{ padding: '7px 12px', fontSize: 13 }}
              maxLength={300}
              placeholder="Add an optional chat message…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div
            style={{
              maxHeight: embedded ? 220 : 250,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            {(loadingList || searching) && displayedRecipients.length === 0 && (
              <div className="text-xs dim center" style={{ padding: 16 }}>
                {searching ? 'Searching gamers…' : 'Loading contacts…'}
              </div>
            )}

            {!loadingList && !searching && displayedRecipients.length === 0 && (
              <div className="text-xs dim center" style={{ padding: 16 }}>
                {query.trim()
                  ? `No gamers found matching "${query.trim()}".`
                  : 'Type any gamer’s name or username above to send via Chat.'}
              </div>
            )}

            {displayedRecipients.map((u) => {
              const uid = String(u._id);
              const sentConvId = sentMap[uid];
              const isBusy = sendingId === uid;
              return (
                <div
                  key={uid}
                  className="spread gap-8"
                  style={{
                    padding: '6px 8px',
                    borderRadius: 10,
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div className="row gap-8" style={{ minWidth: 0 }}>
                    <Avatar user={u} size={32} link={false} />
                    <div style={{ minWidth: 0 }}>
                      <div className="text-sm nowrap" style={{ fontWeight: 600 }}>
                        {u.displayName || u.username}
                      </div>
                      <div className="text-xs dim nowrap">
                        @{u.username}{u.tag ? ` · ${u.tag}` : ''}
                      </div>
                    </div>
                  </div>
                  {sentConvId ? (
                    <Link
                      to={`/chats/${sentConvId}`}
                      onClick={onClose}
                      className="btn btn-outline btn-sm"
                    >
                      Open Chat
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isBusy}
                      onClick={() => sendViaChat(u)}
                    >
                      <Icon name="send" size={13} /> {isBusy ? 'Sending…' : 'Send'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="card card-pad center text-sm dim mb-10">
          <Link to="/login" className="tag" onClick={onClose}>Sign in</Link> to send directly to any user in Chat.
        </div>
      )}

      <div className="row gap-8 mt-12" style={{ paddingTop: 10, borderTop: '1px solid var(--border)' }}>
        <button type="button" className="btn btn-outline btn-sm grow" onClick={copyLink}>
          <Icon name="copy" size={14} /> Copy Link
        </button>
        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <button type="button" className="btn btn-outline btn-sm grow" onClick={nativeShare}>
            <Icon name="share" size={14} /> More
          </button>
        )}
      </div>
    </div>
  );
}

export default function SharePostModal({ post, onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!post) return null;
  return (
    <div className="tg-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="Share post">
      <SharePostPanel post={post} onClose={onClose} />
    </div>
  );
}
