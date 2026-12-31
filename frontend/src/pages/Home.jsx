import { useState, useCallback, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import CreatePost from '../components/CreatePost.jsx';
import PostCard from '../components/PostCard.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon from '../components/Icon.jsx';
import {
  TrendingGamesWidget,
  SuggestedUsersWidget,
  PopularCommunitiesWidget,
  RailFooter,
} from '../components/RailWidgets.jsx';
import { useCursorFeed } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { postsApi } from '../services/endpoints.js';

export default function Home() {
  const { isAuthed } = useAuth();
  const [mode, setMode] = useState('for_you'); // 'for_you' | 'latest'
  const sentinelRef = useRef(null);

  const { items, setItems, loading, error, loadingMore, hasMore, loadMore, reload } = useCursorFeed(
    (cursor) =>
      isAuthed
        ? postsApi.feed({ cursor, limit: 10, mode })
        : postsApi.list({ cursor, limit: 10 }),
    [isAuthed, mode]
  );

  const onCreated = useCallback((post) => setItems((prev) => [post, ...prev]), [setItems]);
  const onDelete = useCallback((id) => setItems((prev) => prev.filter((p) => p._id !== id)), [setItems]);

  // Automatic infinite scroll when sentinel enters bottom viewport buffer.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || loadingMore) return undefined;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMore();
      },
      { rootMargin: '320px 0px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [hasMore, loadingMore, loadMore, items.length]);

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
        <>
          <CreatePost onCreated={onCreated} />
          <div className="spread wrap gap-8 mb-14">
            <div className="row gap-6">
              <button
                type="button"
                className={`chip ${mode === 'for_you' ? 'chip-accent' : ''}`}
                onClick={() => setMode('for_you')}
              >
                <Icon name="sparkles" size={13} /> For You
              </button>
              <button
                type="button"
                className={`chip ${mode === 'latest' ? 'chip-accent' : ''}`}
                onClick={() => setMode('latest')}
              >
                <Icon name="clock" size={13} /> Latest
              </button>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={reload} disabled={loading}>
              Refresh feed
            </button>
          </div>
        </>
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
            <PostCard key={post._id} post={post} playlist={items} onDelete={onDelete} />
          ))}
        </div>

        <div ref={sentinelRef} style={{ height: 4 }} aria-hidden="true" />

        {hasMore && (
          <button className="btn btn-outline btn-block mt-16" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? 'Loading more posts…' : 'Load more'}
          </button>
        )}
        {!hasMore && items.length > 0 && (
          <p className="dim text-sm center mt-24" style={{ padding: 12 }}>
            You&apos;re all caught up. <Link to="/explore" className="tag">Explore more →</Link>
          </p>
        )}
      </Loadable>
    </Page>
  );
}
