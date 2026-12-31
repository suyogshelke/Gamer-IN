import { useState, useEffect, useRef } from 'react';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';
import { squadsApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { timeAgo } from '../utils/format.js';

/**
 * Reusable live Squad Lobby Chat room connected to Socket.IO + REST persistence.
 * Used inside Squad cards on Squad Up (/squads) and the Squad Lobbies tab on /chats.
 */
export default function SquadLobbyChat({ squadId, isClosed = false, onSquadChange, maxHeight = 260 }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const toast = useToast();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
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
    socket.on('squad:updated', handleUpdated);
    socket.on('squad:closed', handleClosed);

    return () => {
      socket.emit('squad:leave_room', squadId);
      socket.off('squad:message', handleMsg);
      socket.off('squad:updated', handleUpdated);
      socket.off('squad:closed', handleClosed);
    };
  }, [socket, squadId, onSquadChange]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const send = async (e) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || sending || isClosed) return;
    setSending(true);
    try {
      const res = await squadsApi.sendMessage(squadId, { content });
      setDraft('');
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

  return (
    <div className="squad-roster mt-12">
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
            Say hello, drop your Discord/voice callout, or call "Ready"!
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
                <div className="text-sm" style={{ wordBreak: 'break-word', lineHeight: 1.4 }}>
                  {m.content}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {!isClosed ? (
        <form className="row gap-8" onSubmit={send}>
          <input
            className="input grow"
            style={{ padding: '8px 12px', fontSize: 13.5 }}
            maxLength={1000}
            placeholder="Message your squadmates…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={sending || !draft.trim()}>
            <Icon name="send" size={14} /> Send
          </button>
        </form>
      ) : (
        <div className="text-xs dim center">Lobby is closed</div>
      )}
    </div>
  );
}

