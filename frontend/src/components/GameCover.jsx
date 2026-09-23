import { useState } from 'react';
import { mediaUrl } from '../utils/format.js';
import { gradientFor } from '../utils/constants.js';

/**
 * Game cover art. If the game has a `cover` URL we render it as an image;
 * otherwise (or if that image fails to load) we fall back to a gradient +
 * the game's short name, so a dead or missing poster never shows a broken
 * image icon. `failedSrc` is keyed on the URL so switching between games
 * that reuse this component re-attempts the new poster.
 */
export default function GameCover({ game, showTitle = true, className = '' }) {
  const label = game?.shortName || game?.title || 'Game';
  const [failedSrc, setFailedSrc] = useState(null);
  const hasImage = game?.cover && failedSrc !== game.cover;

  return (
    <div
      className={`cover ${className}`}
      style={{ background: gradientFor(game?.slug || label) }}
    >
      {hasImage ? (
        <img
          src={mediaUrl(game.cover)}
          alt={label}
          loading="lazy"
          onError={() => setFailedSrc(game.cover)}
        />
      ) : (
        <span style={{ fontSize: 22, padding: 12, zIndex: 1, textShadow: '0 2px 8px rgba(0,0,0,.4)' }}>
          {label}
        </span>
      )}
      {showTitle && game?.title && <div className="cover-title">{game.title}</div>}
    </div>
  );
}
