import { useState } from 'react';
import Page from '../components/Page.jsx';
import GameCard from '../components/GameCard.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon from '../components/Icon.jsx';
import { RailFooter } from '../components/RailWidgets.jsx';
import { usePaginated, useDebounce } from '../hooks/useAsync.js';
import { gamesApi } from '../services/endpoints.js';
import { PLATFORMS, GENRES } from '../utils/constants.js';

export default function Games() {
  const [q, setQ] = useState('');
  const [platform, setPlatform] = useState('');
  const [genre, setGenre] = useState('');
  const [sort, setSort] = useState('trending');
  const debouncedQ = useDebounce(q, 300);

  const { items, loading, error, loadingMore, hasMore, loadMore, reload } = usePaginated(
    (page) => gamesApi.list({ page, limit: 24, search: debouncedQ || undefined, platform: platform || undefined, genre: genre || undefined, sort }),
    [debouncedQ, platform, genre, sort]
  );

  const rail = (
    <>
      <div className="widget">
        <div className="widget-title"><Icon name="filter" size={16} /> Filter</div>
        <div className="field">
          <label className="label">Platform</label>
          <select className="select" value={platform} onChange={(e) => setPlatform(e.target.value)}>
            <option value="">All platforms</option>
            {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label">Genre</label>
          <select className="select" value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="">All genres</option>
            {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
      </div>
      <RailFooter />
    </>
  );

  const titleExtra = (
    <div className="tabs" style={{ marginLeft: 12 }}>
      {[{ k: 'trending', label: 'Trending' }, { k: 'popular', label: 'Popular' }, { k: 'new', label: 'Newest' }].map((s) => (
        <button key={s.k} className={`tab ${sort === s.k ? 'active' : ''}`} onClick={() => setSort(s.k)}>
          {s.label}
        </button>
      ))}
    </div>
  );

  return (
    <Page title="Games" rail={rail} titleExtra={titleExtra}>
      <input
        className="input mb-16"
        placeholder="Search games by title or developer…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <Loadable
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!items.length}
        emptyIcon="gamepad"
        emptyTitle="No games found"
        emptyText="Try a different search or filter."
      >
        <div className="grid grid-3">
          {items.map((g, i) => (
            <GameCard key={g._id} game={g} rank={sort === 'trending' && !debouncedQ ? i + 1 : undefined} />
          ))}
        </div>
        {hasMore && (
          <button className="btn btn-outline btn-block mt-16" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? 'Loading…' : 'Load more games'}
          </button>
        )}
      </Loadable>
    </Page>
  );
}
