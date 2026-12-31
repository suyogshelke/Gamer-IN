import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Page from '../components/Page.jsx';
import Avatar from '../components/Avatar.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon from '../components/Icon.jsx';
import { RailFooter } from '../components/RailWidgets.jsx';
import { usePaginated } from '../hooks/useAsync.js';
import { useToast } from '../context/ToastContext.jsx';
import { notificationsApi } from '../services/endpoints.js';
import { timeAgo } from '../utils/format.js';

const VERB = {
  like: 'liked your post',
  comment: 'commented on your post',
  reply: 'replied to your comment',
  follow: 'started following you',
  mention: 'mentioned you',
  community_post: 'posted in your community',
  squad_invite: 'invited you to their squad',
  squad_join: 'joined your squad',
  squad_kicked: 'removed you from their squad',
  achievement: 'Achievement unlocked!',
};

function notifTarget(n) {
  if (n.type === 'follow' && n.actor) return `/u/${n.actor.username}`;
  if (n.type === 'achievement') return '/achievements';
  if (n.type === 'squad_invite' || n.type === 'squad_join' || n.type === 'squad_kicked') return '/squads';
  if (n.type === 'community_post' && n.community) return `/communities/${n.community.slug}`;
  if (n.post) return `/post/${n.post._id}`;
  return null;
}

export default function Notifications() {
  const navigate = useNavigate();
  const toast = useToast();
  const { items, setItems, loading, error, loadingMore, hasMore, loadMore, reload } = usePaginated(
    (page) => notificationsApi.list({ page, limit: 25 }),
    []
  );

  const open = useCallback(async (n) => {
    if (!n.read) {
      setItems((prev) => prev.map((x) => (x._id === n._id ? { ...x, read: true } : x)));
      notificationsApi.markRead(n._id).catch(() => {});
    }
    const target = notifTarget(n);
    if (target) navigate(target);
  }, [navigate, setItems]);

  const markAll = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, read: true })));
    try { await notificationsApi.markAllRead(); toast.success('All caught up'); }
    catch (err) { toast.error(err.message || 'Could not update'); }
  };

  const titleExtra = (
    <button className="btn btn-ghost btn-sm" style={{ marginLeft: 12 }} onClick={markAll}>Mark all read</button>
  );

  return (
    <Page title="Notifications" titleExtra={titleExtra} rail={<RailFooter />}>
      <Loadable
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={!items.length}
        emptyIcon="bell"
        emptyTitle="No notifications yet"
        emptyText="Likes, comments, follows and achievements will show up here."
      >
        <div className="card" style={{ overflow: 'hidden' }}>
          {items.map((n) => (
            <button
              key={n._id}
              className={`notif ${n.read ? '' : 'notif-unread'}`}
              onClick={() => open(n)}
            >
              {n.type === 'achievement' ? (
                <div className="notif-icon"><Icon name="trophy" size={18} /></div>
              ) : (
                <Avatar user={n.actor} size={42} link={false} />
              )}
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="notif-text">
                  {n.type === 'achievement'
                    ? <><b>{VERB.achievement}</b> {n.achievement?.title}</>
                    : <><b>{n.actor?.displayName || n.actor?.username || 'Someone'}</b> {VERB[n.type] || 'interacted with you'}</>}
                </div>
                {n.post?.content && <div className="text-sm dim nowrap">“{n.post.content.slice(0, 80)}”</div>}
                {n.comment?.content && <div className="text-sm dim nowrap">“{n.comment.content.slice(0, 80)}”</div>}
                {n.squad?.description && (
                  <div className="text-sm dim nowrap">
                    {n.squad.game?.shortName || n.squad.game?.title ? `${n.squad.game.shortName || n.squad.game.title} · ` : ''}
                    “{n.squad.description.slice(0, 70)}”
                  </div>
                )}
                <div className="text-xs dim mt-4">{timeAgo(n.createdAt)}</div>
              </div>
              {!n.read && <span className="notif-dot" />}
            </button>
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
