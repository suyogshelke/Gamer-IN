import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import PostCard from '../components/PostCard.jsx';
import CreatePost from '../components/CreatePost.jsx';
import Avatar from '../components/Avatar.jsx';
import GameCover from '../components/GameCover.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon, { PlatformIcon } from '../components/Icon.jsx';
import { RailFooter } from '../components/RailWidgets.jsx';
import { useAsync, usePaginated } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { gamesApi, usersApi } from '../services/endpoints.js';
import { compactNumber } from '../utils/format.js';

export default function GameDetails() {
  const { slug } = useParams();
  const { isAuthed, patchUser, user } = useAuth();
  const toast = useToast();
  const [sort, setSort] = useState('recent');

  const { data, loading, error, reload, setData } = useAsync(() => gamesApi.get(slug), [slug]);
  const game = data?.game;
  const community = data?.community;
  const players = data?.players || [];

  const posts = usePaginated(
    (page) => gamesApi.posts(slug, { page, limit: 10, sort: sort === 'top' ? 'top' : undefined }),
    [slug, sort]
  );

  const [fav, setFav] = useState(false);
  useEffect(() => { setFav(Boolean(game?.isFavorite)); }, [game?.isFavorite]);

  const toggleFav = async () => {
    if (!isAuthed) return toast.error('Sign in to save favorites');
    const next = !fav;
    setFav(next);
    try {
      const res = next ? await usersApi.addFavorite(game._id) : await usersApi.removeFavorite(game._id);
      if (res?.favoriteGames) patchUser({ favoriteGames: res.favoriteGames });
      toast.success(next ? 'Added to favorites' : 'Removed from favorites');
    } catch (err) {
      setFav(!next);
      toast.error(err.message || 'Could not update');
    }
  };

  const setPlaying = async () => {
    if (!isAuthed) return toast.error('Sign in first');
    try {
      const res = await usersApi.setCurrentlyPlaying({ gameId: game._id });
      patchUser({ currentlyPlaying: res.currentlyPlaying });
      toast.success(`Now playing ${game.shortName || game.title}`);
      setData({ ...data, game: { ...game, isPlaying: true } });
    } catch (err) {
      toast.error(err.message || 'Could not update');
    }
  };

  const onCreated = useCallback((post) => posts.setItems((prev) => [post, ...prev]), [posts]);
  const onDelete = useCallback((id) => posts.setItems((prev) => prev.filter((p) => p._id !== id)), [posts]);

  const rail = (
    <>
      {players.length > 0 && (
        <div className="widget">
          <div className="widget-title"><Icon name="squad" size={16} /> Players here</div>
          {players.map((u) => (
            <div key={u._id} className="widget-row">
              <Avatar user={u} size={36} />
              <div className="grow" style={{ minWidth: 0 }}>
                <Link to={`/u/${u.username}`} className="nowrap" style={{ fontWeight: 600, fontSize: 14, display: 'block' }}>
                  {u.displayName || u.username}
                </Link>
                <div className="text-xs dim">{u.gamerId}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      <RailFooter />
    </>
  );

  return (
    <Page title="Game" rail={rail}>
      <Loadable loading={loading} error={error} onRetry={reload}>
        {game && (
          <>
            <div className="cover cover-lg mb-16" style={{ position: 'relative' }}>
              <GameCover game={game} showTitle={false} className="cover-lg" />
              <div className="cover-overlay">
                <h1 style={{ fontSize: 30, marginBottom: 4 }}>{game.title}</h1>
                <div className="row gap-8 wrap text-sm dim">
                  {game.developer && <span>{game.developer}</span>}
                  {game.releaseYear && <span className="dot-sep">{game.releaseYear}</span>}
                </div>
              </div>
            </div>

            <div className="row gap-8 wrap mb-12">
              {(game.platforms || []).map((p) => (
                <span key={p} className="chip"><PlatformIcon platform={p} size={13} /> {p}</span>
              ))}
              {(game.genres || []).map((g) => <span key={g} className="chip chip-accent">{g}</span>)}
            </div>

            <div className="row gap-16 mb-16 text-sm muted">
              <span><b style={{ color: 'var(--text)' }}>{compactNumber(game.counts?.posts || 0)}</b> posts</span>
              <span><b style={{ color: 'var(--text)' }}>{compactNumber(game.counts?.players || 0)}</b> players</span>
              {community && <Link to={`/communities/${community.slug}`} className="tag row gap-4"><Icon name="community" size={13} /> {community.name}</Link>}
            </div>

            {game.description && <p className="muted mb-16" style={{ lineHeight: 1.6 }}>{game.description}</p>}

            {isAuthed && (
              <div className="row gap-8 mb-24">
                <button className={`btn btn-sm ${fav ? 'btn-outline' : 'btn-accent'}`} onClick={toggleFav}>
                  <Icon name="star" size={14} /> {fav ? 'Favorited' : 'Add to favorites'}
                </button>
                <button className="btn btn-sm btn-outline" onClick={setPlaying} disabled={game.isPlaying}>
                  <Icon name="gamepad" size={14} /> {game.isPlaying ? 'Currently playing' : 'Set as currently playing'}
                </button>
              </div>
            )}

            {isAuthed && <CreatePost onCreated={onCreated} placeholder={`Share something about ${game.shortName || game.title}…`} />}

            <div className="tabs mb-16" style={{ marginTop: 8 }}>
              <button className={`tab ${sort === 'recent' ? 'active' : ''}`} onClick={() => setSort('recent')}>Recent</button>
              <button className={`tab ${sort === 'top' ? 'active' : ''}`} onClick={() => setSort('top')}>Top</button>
            </div>

            <Loadable
              loading={posts.loading}
              error={posts.error}
              onRetry={posts.reload}
              isEmpty={!posts.items.length}
              emptyIcon="gamepad"
              emptyTitle="No posts about this game yet"
              emptyText="Be the first to share a clip or screenshot."
            >
              <div className="col gap-16">
                {posts.items.map((p) => <PostCard key={p._id} post={p} onDelete={onDelete} />)}
              </div>
              {posts.hasMore && (
                <button className="btn btn-outline btn-block mt-16" onClick={posts.loadMore} disabled={posts.loadingMore}>
                  {posts.loadingMore ? 'Loading…' : 'Load more'}
                </button>
              )}
            </Loadable>
          </>
        )}
      </Loadable>
    </Page>
  );
}
