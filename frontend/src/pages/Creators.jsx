import Page from '../components/Page.jsx';
import UserCard from '../components/UserCard.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon from '../components/Icon.jsx';
import { RailFooter } from '../components/RailWidgets.jsx';
import { usePaginated } from '../hooks/useAsync.js';
import { usersApi } from '../services/endpoints.js';

export default function Creators() {
  const { items, loading, error, loadingMore, hasMore, loadMore, reload } = usePaginated(
    (page) => usersApi.creators({ page, limit: 24 }),
    []
  );

  const rail = (
    <>
      <div className="widget">
        <div className="widget-title"><Icon name="star" size={16} /> About Creators</div>
        <p className="text-sm muted" style={{ lineHeight: 1.6 }}>
          Creators are the most active and highest-reputation gamers on GameRIN. Follow them for the best clips, guides and highlights.
        </p>
      </div>
      <RailFooter />
    </>
  );

  return (
    <Page title="Creators" rail={rail}>
      <Loadable
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!items.length}
        emptyIcon="star"
        emptyTitle="No creators yet"
        emptyText="Post great content and climb the ranks to become one."
      >
        <div className="grid grid-2">
          {items.map((u) => <UserCard key={u._id} user={u} />)}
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
