import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import PostCard from '../components/PostCard.jsx';
import CreatePost from '../components/CreatePost.jsx';
import Avatar from '../components/Avatar.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon from '../components/Icon.jsx';
import { RailFooter } from '../components/RailWidgets.jsx';
import { useAsync, usePaginated } from '../hooks/useAsync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { communitiesApi } from '../services/endpoints.js';
import { compactNumber } from '../utils/format.js';
import { gradientFor } from '../utils/constants.js';

export default function CommunityDetails() {
  const { slug } = useParams();
  const { isAuthed } = useAuth();
  const toast = useToast();

  const { data, loading, error, reload } = useAsync(() => communitiesApi.get(slug), [slug]);
  const community = data?.community;
  const moderators = data?.moderators || [];

  const posts = usePaginated(
    (page) => communitiesApi.posts(slug, { page, limit: 10 }),
    [slug]
  );

  const [member, setMember] = useState(false);
  const [members, setMembers] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setMember(Boolean(community?.isMember));
    setMembers(community?.counts?.members || 0);
  }, [community]);

  const toggleJoin = async () => {
    if (!isAuthed) return toast.error('Sign in to join');
    const next = !member;
    setMember(next);
    setMembers((c) => Math.max(0, c + (next ? 1 : -1)));
    setBusy(true);
    try {
      const res = next ? await communitiesApi.join(community._id) : await communitiesApi.leave(community._id);
      if (res?.members != null) setMembers(res.members);
    } catch (err) {
      setMember(!next);
      setMembers((c) => Math.max(0, c + (next ? -1 : 1)));
      toast.error(err.message || 'Could not update');
    } finally { setBusy(false); }
  };

  const onCreated = useCallback((post) => posts.setItems((prev) => [post, ...prev]), [posts]);
  const onDelete = useCallback((id) => posts.setItems((prev) => prev.filter((p) => p._id !== id)), [posts]);

  const rail = (
    <>
      {moderators.length > 0 && (
        <div className="widget">
          <div className="widget-title"><Icon name="shield" size={16} /> Moderators</div>
          {moderators.map((u) => (
            <div key={u._id} className="widget-row">
              <Avatar user={u} size={36} />
              <div className="grow" style={{ minWidth: 0 }}>
                <Link to={`/u/${u.username}`} className="nowrap" style={{ fontWeight: 600, fontSize: 14, display: 'block' }}>
                  {u.displayName || u.username}
                </Link>
                <div className="text-xs dim">@{u.username}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      <RailFooter />
    </>
  );

  return (
    <Page title="Community" rail={rail}>
      <Loadable loading={loading} error={error} onRetry={reload}>
        {community && (
          <>
            <div className="card mb-16" style={{ overflow: 'hidden' }}>
              <div style={{ height: 96, background: gradientFor(community.slug || community.name) }} />
              <div className="card-pad" style={{ marginTop: -34 }}>
                <div className="row gap-12" style={{ alignItems: 'flex-end' }}>
                  <div style={{ width: 68, height: 68, borderRadius: 16, display: 'grid', placeItems: 'center', color: 'var(--accent-2)', background: 'var(--surface-2)', border: '3px solid var(--surface)' }}>
                    <Icon name="community" size={30} />
                  </div>
                  <div className="grow" style={{ minWidth: 0, paddingBottom: 4 }}>
                    <h1 style={{ fontSize: 24 }}>{community.name}</h1>
                    <div className="text-sm dim">{compactNumber(members)} members · {compactNumber(community.counts?.posts || 0)} posts</div>
                  </div>
                  <button className={`btn ${member ? 'btn-outline' : 'btn-primary'}`} onClick={toggleJoin} disabled={busy}>
                    {member ? 'Joined' : 'Join'}
                  </button>
                </div>
                {community.description && <p className="muted mt-12" style={{ lineHeight: 1.6 }}>{community.description}</p>}
                {community.game && (
                  <div className="mt-12"><Link to={`/games/${community.game.slug}`} className="chip chip-accent"><Icon name="gamepad" size={13} /> {community.game.title}</Link></div>
                )}
              </div>
            </div>

            {isAuthed && member && (
              <CreatePost communityId={community._id} communityName={community.name} onCreated={onCreated} />
            )}

            <Loadable
              loading={posts.loading}
              error={posts.error}
              onRetry={posts.reload}
              isEmpty={!posts.items.length}
              emptyIcon="comment"
              emptyTitle="No posts here yet"
              emptyText={member ? 'Start the conversation.' : 'Join to start posting.'}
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
