import { useState } from 'react';
import Page from '../components/Page.jsx';
import CommunityCard from '../components/CommunityCard.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon from '../components/Icon.jsx';
import { RailFooter } from '../components/RailWidgets.jsx';
import { usePaginated, useAsync } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { communitiesApi } from '../services/endpoints.js';

const TYPES = [
  { key: '', label: 'All' },
  { key: 'game', label: 'Games' },
  { key: 'platform', label: 'Platforms' },
  { key: 'genre', label: 'Genres' },
];

export default function Communities() {
  const { isAuthed } = useAuth();
  const [type, setType] = useState('');
  const [sort, setSort] = useState('members');

  const { items, loading, error, loadingMore, hasMore, loadMore, reload } = usePaginated(
    (page) => communitiesApi.list({ page, limit: 24, type: type || undefined, sort }),
    [type, sort]
  );

  const mine = useAsync(() => (isAuthed ? communitiesApi.mine() : Promise.resolve({ items: [] })), [isAuthed]);

  const rail = (
    <>
      {isAuthed && (
        <div className="widget">
          <div className="widget-title"><Icon name="community" size={16} /> Your communities</div>
          {mine.data?.items?.length ? mine.data.items.map((c) => (
            <a key={c._id} href={`/communities/${c.slug}`} className="widget-row">
              <span className="dim"><Icon name="community" size={17} /></span>
              <div className="grow nowrap" style={{ fontWeight: 600, fontSize: 14 }}>{c.name}</div>
            </a>
          )) : <span className="text-sm dim">You haven't joined any yet.</span>}
        </div>
      )}
      <RailFooter />
    </>
  );

  const titleExtra = (
    <div className="tabs" style={{ marginLeft: 12 }}>
      {[{ k: 'members', label: 'Popular' }, { k: 'new', label: 'Newest' }, { k: 'posts', label: 'Active' }].map((s) => (
        <button key={s.k} className={`tab ${sort === s.k ? 'active' : ''}`} onClick={() => setSort(s.k)}>{s.label}</button>
      ))}
    </div>
  );

  return (
    <Page title="Communities" rail={rail} titleExtra={titleExtra}>
      <div className="tabs mb-16">
        {TYPES.map((t) => (
          <button key={t.key} className={`tab ${type === t.key ? 'active' : ''}`} onClick={() => setType(t.key)}>{t.label}</button>
        ))}
      </div>

      <Loadable
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!items.length}
        emptyIcon="community"
        emptyTitle="No communities found"
      >
        <div className="grid grid-2">
          {items.map((c) => <CommunityCard key={c._id} community={c} />)}
        </div>
        {hasMore && (
          <button className="btn btn-outline btn-block mt-16" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        )}
      </Loadable>
    </Page>
  );
}
