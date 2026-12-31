import { compactNumber } from '../utils/format.js';
import Icon from './Icon.jsx';

/**
 * Level + reputation progress bar. Reads the `levelProgress` object the backend
 * attaches to a full user profile (level, percent, toNextLevel, nextLevelAt).
 */
export default function LevelBar({ progress, reputation, showNumbers = true }) {
  const p = progress || {};
  const level = p.level ?? 1;
  const percent = p.percent ?? 0;

  return (
    <div>
      <div className="spread" style={{ marginBottom: 7 }}>
        <span className="badge badge-level"><Icon name="sparkles" size={12} /> Level {level}</span>
        {showNumbers && (
          <span className="text-sm muted">
            <b style={{ color: 'var(--text)' }}>{compactNumber(reputation ?? p.reputation ?? 0)}</b> rep
          </span>
        )}
      </div>
      <div className="level-bar">
        <div className="level-fill" style={{ width: `${percent}%` }} />
      </div>
      {showNumbers && p.toNextLevel != null && (
        <div className="text-xs dim" style={{ marginTop: 6 }}>
          {p.toNextLevel > 0
            ? `${compactNumber(p.toNextLevel)} rep to level ${level + 1}`
            : 'Max progress'}
        </div>
      )}
    </div>
  );
}
