import { useState } from 'react';
import Icon from './Icon.jsx';
import { CHAT_REACTIONS } from '../utils/constants.js';
import { mediaUrl } from '../utils/format.js';

/**
 * Shared message body renderer for 1-on-1 DMs and Squad Lobby chats:
 * renders quoted reply snippet, uploaded images/video clips (clickable to open
 * in Telegram-style MediaPlayModal), text content, and emoji reactions.
 */
export default function ChatMessageContent({
  message,
  myUserId,
  onReply,
  onReact,
  onOpenAttachment,
  hideActions = false,
}) {
  const [pickerOpen, setPickerOpen] = useState(false);

  if (!message) return null;
  const reply = message.replyTo;
  const attachments = Array.isArray(message.attachments) ? message.attachments : [];
  const reactions = Array.isArray(message.reactions) ? message.reactions : [];

  const handleOpenMedia = (idx) => {
    if (!onOpenAttachment || !attachments.length) return;
    onOpenAttachment(message, idx);
  };

  return (
    <div>
      {reply && (
        <div className="chat-reply-quote">
          <div className="text-xs" style={{ fontWeight: 700, opacity: 0.9 }}>
            Replying to @{reply.sender?.username || 'gamer'}
          </div>
          <div className="text-xs dim nowrap">
            {reply.content || (reply.attachments?.[0]?.type === 'video' ? 'Video clip' : reply.attachments?.length ? 'Image attachment' : 'Shared post')}
          </div>
        </div>
      )}

      {attachments.length > 0 && (
        <div className={`col gap-6 ${message.content ? 'mb-6' : ''}`} style={{ marginTop: 4 }}>
          {attachments.map((att, idx) =>
            att.type === 'video' ? (
              <button
                key={idx}
                type="button"
                onClick={() => handleOpenMedia(idx)}
                className="inline-media-wrap single"
                style={{ width: '100%', maxHeight: 210, minHeight: 120, borderRadius: 10 }}
                title="Open clip in Play Box"
              >
                <video
                  src={mediaUrl(att.url)}
                  preload="metadata"
                  muted
                  poster={att.thumbnail ? mediaUrl(att.thumbnail) : undefined}
                  style={{ maxHeight: 210 }}
                />
                <span className="inline-center-play" aria-hidden="true">
                  <Icon name="play" size={18} />
                </span>
              </button>
            ) : (
              <button
                key={idx}
                type="button"
                className="inline-img-btn"
                style={{ borderRadius: 10, overflow: 'hidden' }}
                onClick={() => handleOpenMedia(idx)}
                title="View full image"
              >
                <img
                  src={mediaUrl(att.url)}
                  alt=""
                  style={{ maxWidth: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 10, display: 'block' }}
                />
              </button>
            )
          )}
        </div>
      )}

      {message.content && (
        <div className="text-sm" style={{ lineHeight: 1.45, wordBreak: 'break-word' }}>
          {message.content}
        </div>
      )}

      {reactions.length > 0 && (
        <div className="row gap-4 wrap mt-6">
          {reactions.map((g) => {
            const count = g.users?.length || 0;
            if (!count) return null;
            const iReacted = myUserId && g.users.some((u) => String(u?._id || u) === String(myUserId));
            return (
              <button
                key={g.emoji}
                type="button"
                onClick={() => onReact?.(message._id, g.emoji)}
                className={`chat-reaction-pill ${iReacted ? 'active' : ''}`}
              >
                <span>{g.emoji}</span>
                <span>{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {!hideActions && (
        <div className="row gap-6 mt-4" style={{ position: 'relative' }}>
          {onReply && (
            <button
              type="button"
              className="chat-mini-action"
              onClick={() => onReply(message)}
              title="Reply to message"
            >
              Reply
            </button>
          )}
          {onReact && (
            <>
              <button
                type="button"
                className="chat-mini-action"
                onClick={() => setPickerOpen((v) => !v)}
                title="Add reaction"
              >
                + React
              </button>
              {pickerOpen && (
                <div className="chat-react-popover" onClick={(e) => e.stopPropagation()}>
                  {CHAT_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className="chat-react-opt"
                      onClick={() => {
                        setPickerOpen(false);
                        onReact(message._id, emoji);
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
