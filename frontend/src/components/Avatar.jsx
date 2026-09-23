import { Link } from 'react-router-dom';
import { initials, mediaUrl } from '../utils/format.js';
import { gradientFor } from '../utils/constants.js';

/**
 * Round user avatar. Falls back to initials on a deterministic gradient when
 * there's no uploaded image, so the feed never shows broken image icons.
 * Set `ring` for the gradient border used on stories/own-avatar.
 */
export default function Avatar({ user, size = 40, ring = false, link = true, className = '' }) {
  const name = user?.displayName || user?.username || '?';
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

  const content = ring ? (
    <div className="avatar-ring" style={{ width: size + 4, height: size + 4 }}>
      {inner}
    </div>
  ) : (
    inner
  );

  if (link && user?.username) {
    return (
      <Link to={`/u/${user.username}`} style={{ display: 'inline-flex', flexShrink: 0 }}>
        {content}
      </Link>
    );
  }
  return content;
}
