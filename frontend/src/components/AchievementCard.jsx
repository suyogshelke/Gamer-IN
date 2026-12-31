import { compactNumber } from '../utils/format.js';
import Icon from './Icon.jsx';

/**
 * Achievement badge card. Locked badges are desaturated and show a progress
 * bar toward the threshold. Rarity tints the border.
 */
export default function AchievementCard({ achievement: a }) {
  if (!a) return null;
  const unlocked = a.unlocked;
  const percent = a.percent ?? (unlocked ? 100 : 0);

  return (
    <div
      className={`card card-pad fade-in rb-${a.rarity}`}
      style={{ opacity: unlocked ? 1 : 0.62, position: 'relative', overflow: 'hidden' }}
    >
      <div className="row gap-12">
        <div
          style={{
            width: 52, height: 52, borderRadius: 14,
            display: 'grid', placeItems: 'center', flexShrink: 0,
            background: unlocked ? 'var(--grad-soft)' : 'var(--surface-2)',
            border: '1px solid var(--glass-border)',
            color: unlocked ? 'var(--legendary)' : 'var(--text-3)',
          }}
        >
          <Icon name="trophy" size={24} />
        </div>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row gap-8" style={{ justifyContent: 'space-between' }}>
            <b style={{ fontSize: 15 }}>{a.title}</b>
            <span className={`text-xs rarity-${a.rarity}`} style={{ fontWeight: 700, textTransform: 'capitalize' }}>
              {a.rarity}
            </span>
          </div>
          <p className="text-sm muted" style={{ marginTop: 3, lineHeight: 1.4 }}>{a.description}</p>
        </div>
      </div>

      {!unlocked && a.threshold > 1 && (
        <div className="mt-12">
          <div className="level-bar">
            <div className="level-fill" style={{ width: `${percent}%` }} />
          </div>
          <div className="text-xs dim mt-4">
            {compactNumber(a.progress || 0)} / {compactNumber(a.threshold)}
          </div>
        </div>
      )}

      {unlocked && (
        <div className="row gap-6 mt-12 text-xs" style={{ color: 'var(--success)' }}>
          <Icon name="check" size={14} />
          <span>Unlocked</span>
          {a.reward > 0 && <span className="dim dot-sep">+{a.reward} rep</span>}
        </div>
      )}
    </div>
  );
}
