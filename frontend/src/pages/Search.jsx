import { useState } from 'react';
import { useSearchParams, useParams } from 'react-router-dom';
import Page from '../components/Page.jsx';
import PostCard from '../components/PostCard.jsx';
import UserCard from '../components/UserCard.jsx';
import GameCard from '../components/GameCard.jsx';
import CommunityCard from '../components/CommunityCard.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon from '../components/Icon.jsx';
import { RailFooter } from '../components/RailWidgets.jsx';
import { useAsync, usePaginated } from '../hooks/useAsync.js';
import { searchApi } from '../services/endpoints.js';

function TagView({ tag }) {
  const { items, loading, error, loadingMore, hasMore, loadMore, reload } = usePaginated(
    (page) => searchApi.byTag(tag, { page, limit: 10 }),
    [tag]
  );
  return (
    <Page title={`#${tag}`} rail={<RailFooter />}>
      <Loadable loading={loading} error={error} onRetry={reload} isEmpty={!items.length} emptyIcon="hash" emptyTitle={`No posts tagged #${tag}`}>
        <div className="col gap-16">
          {items.map((p) => <PostCard key={p._id} post={p} />)}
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

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'gamers', label: 'Gamers' },
  { key: 'games', label: 'Games' },
  { key: 'communities', label: 'Communities' },
  { key: 'posts', label: 'Posts' },
];

function QueryView({ q }) {
  const [tab, setTab] = useState('all');
  const { data, loading, error, reload } = useAsync(() => searchApi.query(q, { limit: 20 }), [q]);

  const gamers = data?.gamers || [];
  const games = data?.games || [];
  const communities = data?.communities || [];
  const posts = data?.posts || [];
  const nothing = !gamers.length && !games.length && !communities.length && !posts.length;

  const show = (k) => tab === 'all' || tab === k;

  return (
    <Page title={`Search: “${q}”`} rail={<RailFooter />}>
      <div className="tabs mb-16">
        {TABS.map((t) => (
          <button key={t.key} className={`tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </div>

      <Loadable loading={loading} error={error} onRetry={reload} isEmpty={nothing} emptyIcon="search" emptyTitle={`No results for “${q}”`} emptyText="Try different keywords.">
        {show('gamers') && gamers.length > 0 && (
          <>
            {tab === 'all' && <h3 className="section-head">Gamers</h3>}
            <div className="grid grid-2 mb-24">{gamers.map((u) => <UserCard key={u._id} user={u} />)}</div>
          </>
        )}
        {show('games') && games.length > 0 && (
          <>
            {tab === 'all' && <h3 className="section-head">Games</h3>}
            <div className="grid grid-3 mb-24">{games.map((g) => <GameCard key={g._id} game={g} />)}</div>
          </>
        )}
        {show('communities') && communities.length > 0 && (
          <>
            {tab === 'all' && <h3 className="section-head">Communities</h3>}
            <div className="grid grid-2 mb-24">{communities.map((c) => <CommunityCard key={c._id} community={c} />)}</div>
          </>
        )}
        {show('posts') && posts.length > 0 && (
          <>
            {tab === 'all' && <h3 className="section-head">Posts</h3>}
            <div className="col gap-16">{posts.map((p) => <PostCard key={p._id} post={p} />)}</div>
          </>
        )}
      </Loadable>
    </Page>
  );
}

export default function Search() {
  const { tag } = useParams();
  const [params] = useSearchParams();
  const q = (params.get('q') || '').trim();

  if (tag) return <TagView tag={tag} />;
  if (!q) {
    return (
      <Page title="Search" rail={<RailFooter />}>
        <div className="empty">
          <div className="empty-icon-wrap"><Icon name="search" size={26} /></div>
          <h3>Search GameRIN</h3>
          <p>Find gamers, games, communities and posts. Use the bar above to get started.</p>
        </div>
      </Page>
    );
  }
  return <QueryView key={q} q={q} />;
}
