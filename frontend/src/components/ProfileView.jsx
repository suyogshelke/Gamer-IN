import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import FollowButton from './FollowButton.jsx';
import LevelBar from './LevelBar.jsx';
import PostCard from './PostCard.jsx';
import GameCard from './GameCard.jsx';
import CommunityCard from './CommunityCard.jsx';
import AchievementCard from './AchievementCard.jsx';
import Loadable from './Loadable.jsx';
import Icon, { PlatformIcon } from './Icon.jsx';
import { useAsync, usePaginated } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { usersApi } from '../services/endpoints.js';
import { compactNumber, monthYear } from '../utils/format.js';
import { gradientFor } from '../utils/constants.js';

const LINK_META = {
  youtube: { label: 'YouTube' },
  twitch: { label: 'Twitch' },
  discord: { label: 'Discord' },
  steam: { label: 'Steam' },
};

function Stat({ n, label }) {
  return (
    <div className="profile-stat">
      <b>{compactNumber(n)}</b>
      <span>{label}</span>
    </div>
  );
}

function safeExternalHref(raw) {
  const val = String(raw || '').trim();
  if (!val) return null;
  const compact = val.replace(/[\u0000-\u0020]+/g, '');
  if (/^(javascript|data|vbscript|file):/i.test(compact)) return null;
  if (/^https?:\/\//i.test(val)) return val;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(compact)) return null;
  return `https://${val}`;
}

export default function ProfileView({ username, onEdit }) {
  const { user: me } = useAuth();
  const [tab, setTab] = useState('posts');

  const { data, loading, error, reload } = useAsync(() => usersApi.profile(username), [username]);
  const user = data?.user;
  const isSelf = user?.isSelf || (me && user && String(me._id) === String(user._id));

  const posts = usePaginated((page) => usersApi.posts(username, { page, limit: 10 }), [username]);
  const achievements = useAsync(() => usersApi.achievements(username), [username]);
  const communities = useAsync(() => usersApi.communities(username), [username]);

  const onDelete = useCallback((id) => posts.setItems((prev) => prev.filter((p) => p._id !== id)), [posts]);

  return (
    <Loadable loading={loading} error={error} onRetry={reload} emptyIcon="search" emptyTitle="Gamer not found">
      {user && (
        <>
          <div className="cover" style={{ height: 180, borderRadius: 'var(--r-lg)', background: user.banner ? undefined : gradientFor(user.username), backgroundSize: 'cover' }}>
            {user.banner && <img src={user.banner} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
          </div>

          <div style={{ padding: '0 20px', marginTop: -44 }}>
            <div className="row" style={{ alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ border: '4px solid var(--surface)', borderRadius: '50%' }}>
                <Avatar user={user} size={92} link={false} />
              </div>
              <div style={{ paddingBottom: 6 }}>
                {isSelf ? (
                  <button className="btn btn-outline btn-sm" onClick={onEdit}>Edit profile</button>
                ) : (
                  <FollowButton user={user} size="md" />
                )}
              </div>
            </div>

            <div className="mt-12">
              <h1 style={{ fontSize: 24 }}>
                {user.displayName}
                {user.isCreator && <span className="badge badge-creator">Creator</span>}
              </h1>
              <div className="text-sm dim">@{user.username} · {user.gamerId}{user.followsYou && <span className="chip" style={{ marginLeft: 8, padding: '1px 8px' }}>Follows you</span>}</div>
            </div>

            {user.bio && <p className="muted mt-12" style={{ lineHeight: 1.6 }}>{user.bio}</p>}

            <div className="row gap-16 wrap mt-12 text-sm dim">
              {user.location && <span className="row gap-4"><Icon name="pin" size={14} /> {user.location}</span>}
              <span className="row gap-4"><Icon name="calendar" size={14} /> Joined {monthYear(user.createdAt)}</span>
              {Object.entries(user.links || {}).filter(([, v]) => v).map(([k, v]) => {
                const href = LINK_META[k] ? safeExternalHref(v) : null;
                return href ? (
                  <a key={k} href={href} target="_blank" rel="noopener noreferrer" className="tag row gap-4">
                    <Icon name="link" size={13} /> {LINK_META[k].label}
                  </a>
                ) : null;
              })}
            </div>

            <div className="row gap-20 mt-16">
              <Stat n={user.counts?.posts || 0} label="Posts" />
              <Stat n={user.counts?.followers || 0} label="Followers" />
              <Stat n={user.counts?.following || 0} label="Following" />
              <Stat n={user.counts?.achievements || 0} label="Achievements" />
            </div>

            <div className="card card-pad mt-16">
              <LevelBar progress={user.levelProgress} reputation={user.reputation} />
            </div>

            {(user.platforms?.length > 0 || user.currentlyPlaying?.game) && (
              <div className="row gap-8 wrap mt-16">
                {user.platforms?.map((p) => <span key={p} className="chip"><PlatformIcon platform={p} size={13} /> {p}</span>)}
                {user.currentlyPlaying?.game && (
                  <Link to={`/games/${user.currentlyPlaying.game.slug}`} className="chip chip-accent">
                    <Icon name="gamepad" size={13} /> Playing {user.currentlyPlaying.game.shortName || user.currentlyPlaying.game.title}
                  </Link>
                )}
              </div>
            )}
          </div>

          <div className="tabs mt-16 mb-16" style={{ padding: '0 20px' }}>
            <button className={`tab ${tab === 'posts' ? 'active' : ''}`} onClick={() => setTab('posts')}>Posts</button>
            <button className={`tab ${tab === 'games' ? 'active' : ''}`} onClick={() => setTab('games')}>Favorite games</button>
            <button className={`tab ${tab === 'achievements' ? 'active' : ''}`} onClick={() => setTab('achievements')}>Achievements</button>
            <button className={`tab ${tab === 'communities' ? 'active' : ''}`} onClick={() => setTab('communities')}>Communities</button>
          </div>

          <div style={{ padding: '0 20px 20px' }}>
            {tab === 'posts' && (
              <Loadable loading={posts.loading} error={posts.error} onRetry={posts.reload} isEmpty={!posts.items.length} emptyIcon="edit" emptyTitle={isSelf ? "You haven't posted yet" : 'No posts yet'}>
                <div className="col gap-16">
                  {posts.items.map((p) => <PostCard key={p._id} post={p} onDelete={onDelete} />)}
                </div>
                {posts.hasMore && (
                  <button className="btn btn-outline btn-block mt-16" onClick={posts.loadMore} disabled={posts.loadingMore}>
                    {posts.loadingMore ? 'Loading…' : 'Load more'}
                  </button>
                )}
              </Loadable>
            )}

            {tab === 'games' && (
              <Loadable loading={false} isEmpty={!user.favoriteGames?.length} emptyIcon="gamepad" emptyTitle="No favorite games yet">
                <div className="grid grid-3">
                  {(user.favoriteGames || []).map((g) => <GameCard key={g._id} game={g} />)}
                </div>
              </Loadable>
            )}

            {tab === 'achievements' && (
              <Loadable loading={achievements.loading} error={achievements.error} onRetry={achievements.reload} isEmpty={!achievements.data?.items?.length} emptyIcon="trophy" emptyTitle="No achievements unlocked yet">
                <div className="grid grid-2">
                  {(achievements.data?.items || []).map((a) => <AchievementCard key={a._id || a.key} achievement={a} />)}
                </div>
              </Loadable>
            )}

            {tab === 'communities' && (
              <Loadable loading={communities.loading} error={communities.error} onRetry={communities.reload} isEmpty={!communities.data?.items?.length} emptyIcon="community" emptyTitle="Not in any communities yet">
                <div className="grid grid-2">
                  {(communities.data?.items || []).map((c) => <CommunityCard key={c._id} community={c} />)}
                </div>
              </Loadable>
            )}
          </div>
        </>
      )}
    </Loadable>
  );
}
