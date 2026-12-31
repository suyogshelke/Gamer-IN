import { Link } from 'react-router-dom';
import GameCover from './GameCover.jsx';
import { PlatformIcon } from './Icon.jsx';
import { compactNumber } from '../utils/format.js';

/** Game tile for the Games grid and trending lists. */
export default function GameCard({ game, rank }) {
  if (!game) return null;
  return (
    <Link to={`/games/${game.slug}`} className="fade-in" style={{ display: 'block' }}>
      <div className="hover-lift" style={{ borderRadius: 'var(--r)' }}>
        <div style={{ position: 'relative' }}>
          <GameCover game={game} showTitle />
          {rank != null && (
            <span
              style={{
                position: 'absolute', top: 8, left: 8, zIndex: 2,
                width: 26, height: 26, borderRadius: 8,
                background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(4px)',
                display: 'grid', placeItems: 'center',
                fontWeight: 800, fontSize: 13, fontFamily: 'var(--font-display)',
              }}
            >
              {rank}
            </span>
          )}
        </div>
      </div>
      <div className="row gap-6 mt-8" style={{ flexWrap: 'wrap' }}>
        <span className="row gap-4 text-xs dim">
          {(game.platforms || []).slice(0, 4).map((p) => (
            <span key={p} title={p} style={{ display: 'inline-flex', alignItems: 'center' }}>
              <PlatformIcon platform={p} size={13} />
            </span>
          ))}
        </span>
        <span className="text-xs dim dot-sep">{compactNumber(game.counts?.posts || game.recentPosts || 0)} posts</span>
      </div>
    </Link>
  );
}
