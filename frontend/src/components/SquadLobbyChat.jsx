import { useState, useEffect, useRef } from 'react';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';
import ChatMessageContent from './ChatMessageContent.jsx';
import { squadsApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useMediaViewer } from '../context/MediaViewerContext.jsx';
import { timeAgo } from '../utils/format.js';

/**
 * Live Squad Lobby Chat room connected to Socket.IO + REST persistence.
 * Supports uploading images/video clips directly into chat, quoting replies,
 * emoji reactions, and viewing shared clips in the Telegram-style Play Box.
 */
export default function SquadLobbyChat({ squadId, isClosed = false, onSquadChange, maxHeight = 260 }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const toast = useToast();
  const { openMedia } = useMediaViewer();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState([]);
  const [replyTo, setReplyTo] = useState(null);
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef(null);
  const inputRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setReplyTo(null);
    squadsApi
      .messages(squadId, { limit: 60 })
      .then((res) => {
        if (alive) setMessages(res.items || []);
      })
      .catch((err) => {
        if (alive) toast.error(err.message || 'Could not load squad chat');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [squadId, toast]);

  useEffect(() => {
    if (!socket || !squadId) return undefined;

    socket.emit('squad:join_room', squadId);

    const handleMsg = (payload) => {
      if (String(payload?.squadId) !== String(squadId) || !payload?.message) return;
      setMessages((prev) =>
        prev.some((m) => String(m._id) === String(payload.message._id))
          ? prev
          : [...prev, payload.message]
      );
    };

    const handleReaction = (payload) => {
      if (String(payload?.squadId) !== String(squadId) || !payload?.messageId) return;
      setMessages((prev) =>
        prev.map((m) =>
          String(m._id) === String(payload.messageId) ? { ...m, reactions: payload.reactions || [] } : m
        )
      );
    };

    const handleUpdated = (payload) => {
      if (String(payload?.squad?._id) === String(squadId)) {
        onSquadChange?.(payload.squad);
      }
    };

    const handleClosed = (payload) => {
      if (String(payload?.squadId) === String(squadId)) {
        onSquadChange?.({ _id: squadId, status: 'closed' });
      }
    };

    socket.on('squad:message', handleMsg);
    socket.on('squad:reaction', handleReaction);
    socket.on('squad:updated', handleUpdated);
    socket.on('squad:closed', handleClosed);

    return () => {
      socket.emit('squad:leave_room', squadId);
      socket.off('squad:message', handleMsg);
      socket.off('squad:reaction', handleReaction);
      socket.off('squad:updated', handleUpdated);
      socket.off('squad:closed', handleClosed);
    };
  }, [socket, squadId, onSquadChange]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const attachFiles = (list) => {
    const incoming = Array.from(list || []).slice(0, 2 - files.length);
    const mapped = incoming.map((f) => ({
      file: f,
      url: URL.createObjectURL(f),
      type: f.type.startsWith('video') ? 'video' : 'image',
      name: f.name,
    }));
    setFiles((prev) => [...prev, ...mapped].slice(0, 2));
  };

  const removeFile = (idx) => {
    setFiles((prev) => {
      URL.revokeObjectURL(prev[idx].url);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const send = async (e) => {
    e.preventDefault();
    const content = draft.trim();
    if ((!content && files.length === 0) || sending || isClosed) return;
    setSending(true);
    try {
      let payload;
      if (files.length > 0) {
        payload = new FormData();
        if (content) payload.append('content', content);
        if (replyTo?._id) payload.append('replyToId', replyTo._id);
        files.forEach((f) => payload.append('media', f.file));
      } else {
        payload = { content, ...(replyTo?._id ? { replyToId: replyTo._id } : {}) };
      }

      const res = await squadsApi.sendMessage(squadId, payload);
      files.forEach((f) => URL.revokeObjectURL(f.url));
      setFiles([]);
      setDraft('');
      setReplyTo(null);
      if (res?.message) {
        setMessages((prev) =>
          prev.some((m) => String(m._id) === String(res.message._id))
            ? prev
            : [...prev, res.message]
        );
      }
    } catch (err) {
      toast.error(err.message || 'Could not send message');
    } finally {
      setSending(false);
    }
  };

  const handleReact = async (messageId, emoji) => {
    try {
      const res = await squadsApi.reactMessage(squadId, messageId, emoji);
      if (res?.reactions) {
        setMessages((prev) =>
          prev.map((m) => (String(m._id) === String(messageId) ? { ...m, reactions: res.reactions } : m))
        );
      }
    } catch (err) {
      toast.error(err.message || 'Could not react');
    }
  };

  const openChatMedia = (msg, idx) => {
    openMedia({
      post: {
        _id: msg._id,
        author: msg.sender,
        content: msg.content,
        createdAt: msg.createdAt,
        media: msg.attachments,
        noSaveShare: true,
      },
      index: idx,
    });
  };

  return (
    <div
      className={`squad-roster mt-12 ${dragging ? 'chat-drop-active' : ''}`}
      onDragOver={(e) => {
        if (!isClosed) { e.preventDefault(); setDragging(true); }
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!isClosed && e.dataTransfer?.files?.length) attachFiles(e.dataTransfer.files);
      }}
    >
      <div
        style={{
          maxHeight,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          paddingRight: 4,
          marginBottom: 10,
        }}
      >
        {loading && <div className="text-xs dim center" style={{ padding: 14 }}>Loading lobby chat…</div>}
        {!loading && !messages.length && (
          <div className="text-xs dim center" style={{ padding: 14 }}>
            Say hello, drop screenshots/clips, or call &ldquo;Ready&rdquo;!
          </div>
        )}

        {messages.map((m) => {
          if (m.type === 'system') {
            return (
              <div key={m._id} className="text-xs dim center" style={{ padding: '2px 8px' }}>
                {m.content} · {timeAgo(m.createdAt)}
              </div>
            );
          }

          const mine = user && m.sender && String(m.sender._id) === String(user._id);
          return (
            <div
              key={m._id}
              className="row gap-8"
              style={{
                alignItems: 'flex-start',
                flexDirection: mine ? 'row-reverse' : 'row',
              }}
            >
              <Avatar user={m.sender} size={26} />
              <div
                style={{
                  maxWidth: '78%',
                  padding: '7px 11px',
                  borderRadius: 12,
                  background: mine ? 'var(--accent-soft)' : 'var(--surface-2)',
                  border: mine ? '1px solid var(--accent-line)' : '1px solid var(--glass-border)',
                  textAlign: 'left',
                }}
              >
                <div className="text-xs dim" style={{ marginBottom: 2 }}>
                  <b>{m.sender?.displayName || m.sender?.username}</b> · {timeAgo(m.createdAt)}
                </div>
                <ChatMessageContent
                  message={m}
                  myUserId={user?._id}
                  onReply={(msg) => {
                    setReplyTo(msg);
                    setTimeout(() => inputRef.current?.focus(), 20);
                  }}
                  onReact={handleReact}
                  onOpenAttachment={openChatMedia}
                  hideActions={isClosed}
                />
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {!isClosed ? (
        <div className="col gap-6">
          {replyTo && (
            <div className="spread chat-reply-banner">
              <div className="text-xs nowrap">
                Replying to <b>@{replyTo.sender?.username}</b>: {replyTo.content || 'Media'}
              </div>
              <button type="button" className="btn-ghost" onClick={() => setReplyTo(null)}>
                <Icon name="close" size={12} />
              </button>
            </div>
          )}

          {files.length > 0 && (
            <div className="row gap-8 wrap">
              {files.map((f, i) => (
                <div key={i} className="chat-attach-preview">
                  {f.type === 'video' ? <video src={f.url} muted /> : <img src={f.url} alt="" />}
                  <button type="button" className="chat-attach-rm" onClick={() => removeFile(i)} aria-label="Remove file">
                    <Icon name="close" size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form className="row gap-6" onSubmit={send}>
            <button
              type="button"
              className="btn-icon btn-outline"
              style={{ width: 34, height: 34, flexShrink: 0 }}
              title="Attach image or clip"
              aria-label="Attach media"
              disabled={files.length >= 2}
              onClick={() => fileRef.current?.click()}
            >
              <Icon name="image" size={15} />
            </button>
            <input
              ref={inputRef}
              className="input grow"
              style={{ padding: '8px 12px', fontSize: 13.5 }}
              maxLength={1000}
              placeholder="Message your squadmates or drop a screenshot…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={sending || (!draft.trim() && files.length === 0)}>
              <Icon name="send" size={14} /> {sending ? '…' : 'Send'}
            </button>
          </form>

          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(e) => { attachFiles(e.target.files); e.target.value = ''; }}
          />
        </div>
      ) : (
        <div className="text-xs dim center">Lobby is closed</div>
      )}
    </div>
  );
}
