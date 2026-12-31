import Page from '../components/Page.jsx';
import PostCard from '../components/PostCard.jsx';
import Loadable from '../components/Loadable.jsx';
import { RailFooter } from '../components/RailWidgets.jsx';
import { usePaginated } from '../hooks/useAsync.js';
import { postsApi } from '../services/endpoints.js';

/** Your bookmarked posts, newest save first. */
export default function Saved() {
  const { items, setItems, loading, error, loadingMore, hasMore, loadMore, reload } = usePaginated(
    (page) => postsApi.bookmarks({ page, limit: 10 }),
    []
  );

  const onDelete = (id) => setItems((prev) => prev.filter((p) => p._id !== id));

  return (
    <Page title="Saved" rail={<RailFooter />}>
      <Loadable
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!items.length}
        emptyIcon="bookmark"
        emptyTitle="Nothing saved yet"
        emptyText="Tap the bookmark on any post to keep it here for later."
      >
        <div className="col gap-16">
          {items.map((p) => (
            <PostCard key={p._id} post={p} onDelete={onDelete} />
          ))}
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
