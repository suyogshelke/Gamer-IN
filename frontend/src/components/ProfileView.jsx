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
import GamingIdentityBadges from './GamingIdentityBadges.jsx';
import { useAsync, usePaginated } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { usersApi } from '../services/endpoints.js';
import { compactNumber, monthYear, mediaUrl } from '../utils/format.js';
import { gradientFor } from '../utils/constants.js';

const LINK_META = {
  youtube: { label: 'YouTube' },
  twitch: { label: 'Twitch' },
  discord: { label: 'Discord' },
  steam: { label: 'Steam' },
};

function Stat({ n, label, to, state }) {
  const inner = (
    <>
      <b>{compactNumber(n)}</b>
      <span>{label}</span>
    </>
  );
  if (to) {
    return (
      <Link
        to={to}
        state={state}
        className="profile-stat profile-stat-link"
        aria-label={`View ${compactNumber(n)} ${label}`}
      >
        {inner}
      </Link>
    );
  }
  return <div className="profile-stat">{inner}</div>;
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
  const toast = useToast();
  const [tab, setTab] = useState('posts');
  const [safetyMenu, setSafetyMenu] = useState(false);

  const { data, loading, error, reload } = useAsync(() => usersApi.profile(username), [username]);
  const user = data?.user;
  const isSelf = user?.isSelf || (me && user && String(me._id) === String(user._id));

  const posts = usePaginated((page) => usersApi.posts(username, { page, limit: 10 }), [username]);
  const achievements = useAsync(() => usersApi.achievements(username), [username]);
  const communities = useAsync(() => usersApi.communities(username), [username]);

  const onDelete = useCallback((id) => posts.setItems((prev) => prev.filter((p) => p._id !== id)), [posts]);

  const toggleBlock = async () => {
    if (!user) return;
    setSafetyMenu(false);
    try {
      if (user.isBlocked) {
        await usersApi.unblock(user._id);
        toast.info(`Unblocked @${user.username}`);
      } else {
        await usersApi.block(user._id);
        toast.info(`Blocked @${user.username}`);
      }
      reload();
      posts.reload();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    }
  };

  const toggleMute = async () => {
    if (!user) return;
    setSafetyMenu(false);
    try {
      if (user.isMuted) {
        await usersApi.unmute(user._id);
        toast.info(`Unmuted @${user.username}`);
      } else {
        await usersApi.mute(user._id);
        toast.info(`Muted @${user.username}`);
      }
      reload();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    }
  };

  return (
    <Loadable loading={loading} error={error} onRetry={reload} emptyIcon="search" emptyTitle="Gamer not found">
      {user && (
        <>
          <div
            className="profile-banner"
            style={{ background: user.banner ? undefined : gradientFor(user.username) }}
          >
            {user.banner && <img src={mediaUrl(user.banner)} alt={`${user.displayName || user.username} banner`} />}
          </div>

          <div className="profile-header">
            <div className="row" style={{ alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
              <div className="profile-avatar-ring">
                <Avatar user={user} size={96} link={false} />
              </div>
              <div className="row gap-8 wrap" style={{ paddingBottom: 8, position: 'relative' }}>
                {isSelf ? (
                  <>
                    {user.isCreator && (
                      <Link to="/creator-studio" className="btn btn-primary btn-sm">
                        <Icon name="sparkles" size={14} /> Creator Studio
                      </Link>
                    )}
                    <button className="btn btn-outline btn-sm" onClick={onEdit}>Edit profile</button>
                  </>
                ) : (
                  <>
                    {!user.isBlocked && (
                      <Link
                        to={me ? `/chats?user=${user._id}` : '/login'}
                        state={!me ? { from: { pathname: '/chats', search: `?user=${user._id}` } } : undefined}
                        className="btn btn-outline btn-sm"
                      >
                        <Icon name="chat" size={14} /> Chat
                      </Link>
                    )}
                    {!user.isBlocked && <FollowButton user={user} size="md" />}
                    {user.isBlocked ? (
                      <button type="button" className="btn btn-outline btn-sm" onClick={toggleBlock}>
                        Unblock
                      </button>
                    ) : (
                      me && (
                        <>
                          <button
                            type="button"
                            className="btn-icon btn-outline"
                            style={{ width: 34, height: 34 }}
                            aria-label="Safety options"
                            onClick={() => setSafetyMenu((v) => !v)}
                          >
                            <Icon name="dots" size={15} />
                          </button>
                          {safetyMenu && (
                            <div
                              className="card"
                              style={{ position: 'absolute', right: 0, top: 44, zIndex: 20, minWidth: 165, padding: 6 }}
                            >
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm btn-block"
                                style={{ justifyContent: 'flex-start' }}
                                onClick={toggleMute}
                              >
                                <Icon name="mute" size={14} /> {user.isMuted ? 'Unmute' : 'Mute'} @{user.username}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm btn-block"
                                style={{ justifyContent: 'flex-start', color: 'var(--danger)' }}
                                onClick={toggleBlock}
                              >
                                <Icon name="ban" size={14} /> Block @{user.username}
                              </button>
                            </div>
                          )}
                        </>
                      )
                    )}
                  </>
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

            <div className="row gap-20 wrap mt-16">
              <Stat
                n={user.counts?.posts || 0}
                label="Posts"
                to={`/u/${user.username}/posts`}
                state={{ backTo: isSelf ? '/profile' : `/u/${user.username}` }}
              />
              <Stat
                n={user.counts?.followers || 0}
                label="Followers"
                to={`/u/${user.username}/followers`}
                state={{ backTo: isSelf ? '/profile' : `/u/${user.username}` }}
              />
              <Stat
                n={user.counts?.following || 0}
                label="Following"
                to={`/u/${user.username}/following`}
                state={{ backTo: isSelf ? '/profile' : `/u/${user.username}` }}
              />
              <Stat
                n={user.counts?.achievements || 0}
                label="Achievements"
                to={`/u/${user.username}/achievements`}
                state={{ backTo: isSelf ? '/profile' : `/u/${user.username}` }}
              />
            </div>

            <GamingIdentityBadges user={user} />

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
                  {posts.items.map((p) => <PostCard key={p._id} post={p} playlist={posts.items} onDelete={onDelete} />)}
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
