import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import AchievementCard from '../components/AchievementCard.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon from '../components/Icon.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { achievementsApi } from '../services/endpoints.js';
import { ACHIEVEMENT_CATEGORIES } from '../utils/constants.js';
import { compactNumber } from '../utils/format.js';

export default function Achievements() {
  const { isAuthed } = useAuth();
  const [cat, setCat] = useState('all');
  const { data, loading, error, reload } = useAsync(() => achievementsApi.list(), []);

  const items = data?.items || [];
  const summary = data?.summary || { unlocked: 0, total: items.length };

  const filtered = useMemo(
    () => (cat === 'all' ? items : items.filter((a) => a.category === cat)),
    [items, cat]
  );

  const rail = (
    <div className="widget">
      <div className="widget-title"><Icon name="trophy" size={16} /> Your progress</div>
      <div className="stat-big">{summary.unlocked}<span className="dim" style={{ fontSize: 18 }}> / {summary.total}</span></div>
      <div className="text-sm dim mb-12">achievements unlocked</div>
      <div className="level-bar">
        <div className="level-fill" style={{ width: `${summary.total ? (summary.unlocked / summary.total) * 100 : 0}%` }} />
      </div>
      {summary.reputation != null && (
        <div className="text-sm muted mt-12"><b style={{ color: 'var(--text)' }}>{compactNumber(summary.reputation)}</b> total reputation</div>
      )}
    </div>
  );

  return (
    <Page title="Achievements" rail={rail}>
      {!isAuthed && (
        <div className="card card-pad mb-16 spread">
          <span className="text-sm muted">Sign in to track your own achievement progress.</span>
          <Link to="/login" className="btn btn-primary btn-sm">Sign in</Link>
        </div>
      )}

      <div className="tabs mb-16">
        {ACHIEVEMENT_CATEGORIES.map((c) => (
          <button key={c.key} className={`tab ${cat === c.key ? 'active' : ''}`} onClick={() => setCat(c.key)}>{c.label}</button>
        ))}
      </div>

      <Loadable
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!filtered.length}
        emptyIcon="trophy"
        emptyTitle="No achievements in this category"
      >
        <div className="grid grid-2">
          {filtered.map((a) => <AchievementCard key={a._id || a.key} achievement={a} />)}
        </div>
      </Loadable>
    </Page>
  );
}
