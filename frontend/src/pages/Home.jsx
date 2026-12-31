import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import CreatePost from '../components/CreatePost.jsx';
import PostCard from '../components/PostCard.jsx';
import Loadable from '../components/Loadable.jsx';
import { TrendingGamesWidget, SuggestedUsersWidget, PopularCommunitiesWidget, RailFooter } from '../components/RailWidgets.jsx';
import { usePaginated } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { postsApi } from '../services/endpoints.js';

export default function Home() {
  const { isAuthed } = useAuth();
  const { items, setItems, loading, error, loadingMore, hasMore, loadMore, reload } = usePaginated(
    (page) => isAuthed ? postsApi.feed({ page, limit: 10 }) : postsApi.list({ page, limit: 10 }),
    [isAuthed]
  );

  const onCreated = useCallback((post) => setItems((prev) => [post, ...prev]), [setItems]);
  const onDelete = useCallback((id) => setItems((prev) => prev.filter((p) => p._id !== id)), [setItems]);

  const rail = (
    <>
      <SuggestedUsersWidget />
      <TrendingGamesWidget />
      <PopularCommunitiesWidget />
      <RailFooter />
    </>
  );

  return (
    <Page title="Home" rail={rail}>
      {isAuthed ? (
        <CreatePost onCreated={onCreated} />
      ) : (
        <div className="card card-pad mb-16 spread">
          <div>
            <b>Welcome to GameRIN</b>
            <div className="text-sm dim">Sign in to share your plays and follow other gamers.</div>
          </div>
          <Link to="/login" className="btn btn-primary btn-sm">Sign in</Link>
        </div>
      )}

      <Loadable
        loading={loading}
        error={error}
        isEmpty={!items.length}
        onRetry={reload}
        emptyIcon="gamepad"
        emptyTitle="Your feed is quiet"
        emptyText={isAuthed ? 'Follow some gamers or jump into Explore to fill it up.' : 'Sign in and follow gamers to build your feed.'}
      >
        <div className="col gap-16">
          {items.map((post) => (
            <PostCard key={post._id} post={post} onDelete={onDelete} />
          ))}
        </div>

        {hasMore && (
          <button className="btn btn-outline btn-block mt-16" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        )}
        {!hasMore && items.length > 0 && (
          <p className="dim text-sm center mt-24" style={{ padding: 12 }}>
            You're all caught up. <Link to="/explore" className="tag">Explore more →</Link>
          </p>
        )}
      </Loadable>
    </Page>
  );
}
