import { useState, useEffect, useCallback } from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import Page from '../components/Page.jsx';
import Avatar from '../components/Avatar.jsx';
import FollowButton from '../components/FollowButton.jsx';
import UserCard from '../components/UserCard.jsx';
import PostCard from '../components/PostCard.jsx';
import AchievementCard from '../components/AchievementCard.jsx';
import Loadable from '../components/Loadable.jsx';
import EmptyState from '../components/EmptyState.jsx';
import Icon from '../components/Icon.jsx';
import { useAsync, usePaginated } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { usersApi } from '../services/endpoints.js';
import { compactNumber } from '../utils/format.js';

const SECTIONS = [
  { id: 'posts', label: 'Posts', icon: 'edit', countKey: 'posts' },
  { id: 'followers', label: 'Followers', icon: 'squad', countKey: 'followers' },
  { id: 'following', label: 'Following', icon: 'user', countKey: 'following' },
  { id: 'achievements', label: 'Achievements', icon: 'trophy', countKey: 'achievements' },
];

const VALID_SECTION_IDS = new Set(SECTIONS.map((s) => s.id));

function PostsSection({ username, isSelf, onCountRefresh }) {
  const { items, setItems, loading, error, loadingMore, hasMore, loadMore, reload } = usePaginated(
    (page) => usersApi.posts(username, { page, limit: 10 }),
    [username]
  );

  const onDelete = useCallback(
    (id) => {
      setItems((prev) => prev.filter((p) => p._id !== id));
      onCountRefresh?.();
    },
    [setItems, onCountRefresh]
  );

  return (
    <Loadable
      loading={loading}
      error={error}
      onRetry={reload}
      isEmpty={!items.length}
      emptyIcon="edit"
      emptyTitle={isSelf ? "You haven't posted yet" : 'No posts yet'}
      emptyText={isSelf ? 'Share your first clip, screenshot, or update from Home.' : 'Nothing posted here yet.'}
    >
      <div className="col gap-16">
        {items.map((p) => (
          <PostCard key={p._id} post={p} playlist={items} onDelete={onDelete} />
        ))}
      </div>
      {hasMore && (
        <button className="btn btn-outline btn-block mt-16" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? 'Loading…' : 'Load more'}
        </button>
      )}
    </Loadable>
  );
}

function RelationsSection({ username, mode, isSelf, onCountRefresh }) {
  const fetcher = mode === 'followers' ? usersApi.followers : usersApi.following;
  const { items, loading, error, loadingMore, hasMore, loadMore, reload } = usePaginated(
    (page) => fetcher(username, { page, limit: 24 }),
    [username, mode]
  );

  const emptyTitle = mode === 'followers' ? 'No followers yet' : 'Not following anyone yet';
  const emptyText =
    mode === 'followers'
      ? isSelf
        ? 'Post clips and join communities to connect with other gamers.'
        : 'Be the first to follow this gamer.'
      : isSelf
        ? 'Explore Creators or search gamers to start building your feed.'
        : 'This gamer is not following anyone yet.';

  return (
    <Loadable
      loading={loading}
      error={error}
      onRetry={reload}
      isEmpty={!items.length}
      emptyIcon={mode === 'followers' ? 'squad' : 'user'}
      emptyTitle={emptyTitle}
      emptyText={emptyText}
    >
      <div className="grid grid-2">
        {items.map((u) => (
          <UserCard key={u._id} user={u} onFollowChange={onCountRefresh} />
        ))}
      </div>
      {hasMore && (
        <button className="btn btn-outline btn-block mt-16" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? 'Loading…' : 'Load more'}
        </button>
      )}
    </Loadable>
  );
}

function AchievementsSection({ username, isSelf }) {
  const { data, loading, error, reload } = useAsync(() => usersApi.achievements(username), [username]);
  const items = data?.items || [];

  return (
    <Loadable
      loading={loading}
      error={error}
      onRetry={reload}
      isEmpty={!items.length}
      emptyIcon="trophy"
      emptyTitle="No achievements unlocked yet"
      emptyText={
        isSelf
          ? 'Stay active across posts, squads, and communities to unlock badges.'
          : 'No unlocked badges to display yet.'
      }
    >
      <div className="grid grid-2">
        {items.map((a) => (
          <AchievementCard key={a._id || a.key} achievement={a} />
        ))}
      </div>
    </Loadable>
  );
}

export default function UserCollection() {
  const { username, section } = useParams();
  const location = useLocation();
  const { user: me } = useAuth();

  const normalizedSection = String(section || '').toLowerCase();
  const activeMeta = SECTIONS.find((s) => s.id === normalizedSection);

  const { data, loading, error, reload } = useAsync(() => usersApi.profile(username), [username]);
  const [userState, setUserState] = useState(null);

  useEffect(() => {
    setUserState(null);
  }, [username]);

  useEffect(() => {
    if (data?.user) setUserState(data.user);
    else if (!loading && error) setUserState(null);
  }, [data, loading, error]);

  // Quietly refresh header counts without toggling full-page loading spinner.
  const refreshCountsQuietly = useCallback(async () => {
    try {
      const res = await usersApi.profile(username);
      if (res?.user) setUserState(res.user);
    } catch {
      // Non-critical background sync; ignore transient errors.
    }
  }, [username]);

  const user =
    userState && String(userState.username).toLowerCase() === String(username || '').toLowerCase()
      ? userState
      : data?.user;
  const isSelf = Boolean(user?.isSelf || (me && user && String(me._id) === String(user._id)));
  const backTo = location.state?.backTo || (isSelf ? '/profile' : `/u/${username}`);
  const title = user
    ? `${user.displayName || user.username} · ${activeMeta?.label || 'Profile'}`
    : activeMeta?.label || 'Profile';

  if (!VALID_SECTION_IDS.has(normalizedSection)) {
    return (
      <Page title="Not found" noRail>
        <EmptyState
          icon="search"
          title="Profile section not found"
          text="Choose Posts, Followers, Following, or Achievements."
          action={<Link to={`/u/${username}`} className="btn btn-primary btn-sm">Back to profile</Link>}
        />
      </Page>
    );
  }

  return (
    <Page title={title} noRail>
      <Loadable loading={loading} error={error} onRetry={reload} emptyIcon="search" emptyTitle="Gamer not found">
        {user && (
          <>
            <div className="card card-pad mb-16">
              <div className="spread wrap gap-12">
                <div className="row gap-12">
                  <Link to={backTo} className="btn btn-outline btn-sm">
                    ← Back
                  </Link>
                  <Link to={backTo} className="row gap-10" style={{ minWidth: 0 }}>
                    <Avatar user={user} size={42} link={false} />
                    <div style={{ minWidth: 0 }}>
                      <div className="row gap-6">
                        <span className="nowrap" style={{ fontWeight: 700, fontSize: 16 }}>
                          {user.displayName || user.username}
                        </span>
                        {user.isCreator && <span className="badge badge-creator">Creator</span>}
                      </div>
                      <div className="text-xs dim nowrap">
                        @{user.username} · Lv {user.level ?? 1}
                      </div>
                    </div>
                  </Link>
                </div>

                <div className="row gap-8">
                  {isSelf ? (
                    <Link to="/settings" className="btn btn-outline btn-sm">
                      Edit profile
                    </Link>
                  ) : (
                    !user.isBlocked && (
                      <>
                        <Link
                          to={me ? `/chats?user=${user._id}` : '/login'}
                          state={!me ? { from: { pathname: '/chats', search: `?user=${user._id}` } } : undefined}
                          className="btn btn-outline btn-sm"
                        >
                          <Icon name="chat" size={14} /> Chat
                        </Link>
                        <FollowButton user={user} size="sm" onChange={refreshCountsQuietly} />
                      </>
                    )
                  )}
                </div>
              </div>

              <div className="tabs" style={{ margin: '14px 0 0' }}>
                {SECTIONS.map((s) => (
                  <Link
                    key={s.id}
                    to={`/u/${user.username}/${s.id}`}
                    state={{ backTo }}
                    className={`tab ${normalizedSection === s.id ? 'active' : ''}`}
                  >
                    <Icon name={s.icon} size={14} />
                    <span>{s.label}</span>
                    <span className="text-xs dim">({compactNumber(user.counts?.[s.countKey] || 0)})</span>
                  </Link>
                ))}
              </div>
            </div>

            {user.isBlocked ? (
              <EmptyState
                icon="ban"
                title="Profile details hidden"
                text={`Unblock @${user.username} from their profile to view their ${activeMeta?.label?.toLowerCase()}.`}
                action={<Link to={backTo} className="btn btn-outline btn-sm">Back to profile</Link>}
              />
            ) : (
              <>
                {normalizedSection === 'posts' && (
                  <PostsSection key={user.username} username={user.username} isSelf={isSelf} onCountRefresh={refreshCountsQuietly} />
                )}
                {(normalizedSection === 'followers' || normalizedSection === 'following') && (
                  <RelationsSection
                    key={`${user.username}-${normalizedSection}`}
                    username={user.username}
                    mode={normalizedSection}
                    isSelf={isSelf}
                    onCountRefresh={refreshCountsQuietly}
                  />
                )}
                {normalizedSection === 'achievements' && (
                  <AchievementsSection key={user.username} username={user.username} isSelf={isSelf} />
                )}
              </>
            )}
          </>
        )}
      </Loadable>
    </Page>
  );
}
