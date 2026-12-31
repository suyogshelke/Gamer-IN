import { Link } from 'react-router-dom';
import { initials, mediaUrl } from '../utils/format.js';
import { gradientFor } from '../utils/constants.js';
import { useSocket } from '../context/SocketContext.jsx';

/**
 * Round user avatar with optional real-time presence indicator dot (green Online
 * or purple/amber LFG indicator). Falls back to initials gradient cleanly.
 */
export default function Avatar({
  user,
  size = 40,
  ring = false,
  link = true,
  presence = true,
  className = '',
}) {
  const socketCtx = useSocket();
  const name = user?.displayName || user?.username || '?';
  const online = presence && user?._id ? socketCtx?.isOnline?.(user) : false;
  const lfg = presence && user?._id ? socketCtx?.isLfg?.(user) : false;

  const style = {
    width: size,
    height: size,
    fontSize: Math.round(size * 0.4),
    background: user?.avatar ? undefined : gradientFor(user?.username || name),
  };

  const inner = user?.avatar ? (
    <img
      className={`avatar ${className}`}
      style={{ width: size, height: size }}
      src={mediaUrl(user.avatar)}
      alt={name}
      loading="lazy"
    />
  ) : (
    <div className={`avatar ${className}`} style={style} aria-label={name}>
      {initials(name)}
    </div>
  );

  const dotSize = Math.max(8, Math.round(size * 0.26));
  const dot = online ? (
    <span
      className={`presence-dot ${lfg ? 'lfg' : 'online'}`}
      style={{ width: dotSize, height: dotSize }}
      title={lfg ? 'Online · Looking for Squad' : 'Online now'}
      aria-label={lfg ? 'Looking for Squad' : 'Online'}
    />
  ) : null;

  const avatarEl = (
    <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      {ring ? (
        <div className="avatar-ring" style={{ width: size + 4, height: size + 4 }}>
          {inner}
        </div>
      ) : (
        inner
      )}
      {dot}
    </span>
  );

  if (link && user?.username) {
    return (
      <Link to={`/u/${user.username}`} style={{ display: 'inline-flex', flexShrink: 0 }}>
        {avatarEl}
      </Link>
    );
  }
  return avatarEl;
}
