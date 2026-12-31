import { useState, useEffect, useCallback, useRef } from 'react';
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
import { compactNumber, mediaUrl } from '../utils/format.js';
import { gradientFor } from '../utils/constants.js';

export default function CommunityDetails() {
  const { slug } = useParams();
  const { isAuthed } = useAuth();
  const toast = useToast();
  const bannerInputRef = useRef(null);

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

  // Founder tools state
  const [founderOpen, setFounderOpen] = useState(false);
  const [bannerUrl, setBannerUrl] = useState('');
  const [descInput, setDescInput] = useState('');
  const [rulesList, setRulesList] = useState([]);
  const [newRule, setNewRule] = useState('');
  const [savingFounder, setSavingFounder] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  useEffect(() => {
    setMember(Boolean(community?.isMember));
    setMembers(community?.counts?.members || 0);
    setBannerUrl(community?.banner || '');
    setDescInput(community?.description || '');
    setRulesList(Array.isArray(community?.rules) ? community.rules : []);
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

  const handleBannerUpload = async (file) => {
    if (!file) return;
    setUploadingBanner(true);
    const fd = new FormData();
    fd.append('banner', file);
    try {
      const res = await communitiesApi.updateBanner(slug, fd);
      setBannerUrl(res.banner || '');
      toast.success('Community banner updated');
    } catch (err) {
      toast.error(err.message || 'Could not upload banner');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleRemoveBanner = async () => {
    setUploadingBanner(true);
    try {
      await communitiesApi.removeBanner(slug);
      setBannerUrl('');
      toast.info('Custom banner removed');
    } catch (err) {
      toast.error(err.message || 'Could not remove banner');
    } finally {
      setUploadingBanner(false);
    }
  };

  const addRule = () => {
    const clean = newRule.trim();
    if (!clean) return;
    if (rulesList.length >= 10) return toast.error('Maximum 10 community rules allowed');
    setRulesList((r) => [...r, clean]);
    setNewRule('');
  };

  const saveFounderSettings = async (e) => {
    e?.preventDefault();
    setSavingFounder(true);
    try {
      await communitiesApi.updateSettings(slug, {
        description: descInput,
        rules: rulesList,
      });
      toast.success('Community settings & rules saved');
      setFounderOpen(false);
      reload();
    } catch (err) {
      toast.error(err.message || 'Could not save settings');
    } finally {
      setSavingFounder(false);
    }
  };

  const handleTogglePin = async (post) => {
    try {
      if (post.isPinned) {
        await communitiesApi.unpinPost(slug, post._id);
        toast.info('Post unpinned');
      } else {
        await communitiesApi.pinPost(slug, post._id);
        toast.success('Post pinned to top of community');
      }
      posts.reload();
    } catch (err) {
      toast.error(err.message || 'Could not update pin');
    }
  };

  const onCreated = useCallback((post) => posts.setItems((prev) => [post, ...prev]), [posts]);
  const onDelete = useCallback((id) => posts.setItems((prev) => prev.filter((p) => p._id !== id)), [posts]);

  const activeRules = rulesList.length > 0 ? rulesList : (community?.rules || []);

  const rail = (
    <>
      {activeRules.length > 0 && (
        <div className="widget">
          <div className="widget-title"><Icon name="shield" size={16} /> Community Rules</div>
          <ol className="col gap-8 text-sm muted" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.5 }}>
            {activeRules.map((rule, idx) => (
              <li key={idx}>{rule}</li>
            ))}
          </ol>
        </div>
      )}

      {moderators.length > 0 && (
        <div className="widget">
          <div className="widget-title"><Icon name="crown" size={16} /> Founders &amp; Moderators</div>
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
              <div
                style={{
                  height: bannerUrl ? 156 : 104,
                  background: bannerUrl ? '#070a14' : gradientFor(community.slug || community.name),
                  overflow: 'hidden',
                }}
              >
                {bannerUrl && (
                  <img
                    src={mediaUrl(bannerUrl)}
                    alt={`${community.name} banner`}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                )}
              </div>
              <div className="card-pad" style={{ marginTop: -34, position: 'relative', zIndex: 2 }}>
                <div className="row gap-12 wrap" style={{ alignItems: 'flex-end' }}>
                  <div style={{ width: 68, height: 68, borderRadius: 16, display: 'grid', placeItems: 'center', color: 'var(--accent-2)', background: 'var(--surface-2)', border: '3px solid var(--surface)' }}>
                    <Icon name="community" size={30} />
                  </div>
                  <div className="grow" style={{ minWidth: 0, paddingBottom: 4 }}>
                    <h1 style={{ fontSize: 24 }}>{community.name}</h1>
                    <div className="text-sm dim">{compactNumber(members)} members · {compactNumber(community.counts?.posts || 0)} posts</div>
                  </div>
                  <div className="row gap-8">
                    {community.canManage && (
                      <button
                        type="button"
                        className={`btn btn-sm ${founderOpen ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => setFounderOpen((v) => !v)}
                      >
                        <Icon name="shield" size={14} /> Founder Tools
                      </button>
                    )}
                    <button className={`btn ${member ? 'btn-outline' : 'btn-primary'}`} onClick={toggleJoin} disabled={busy}>
                      {member ? 'Joined' : 'Join'}
                    </button>
                  </div>
                </div>
                {community.description && <p className="muted mt-12" style={{ lineHeight: 1.6 }}>{community.description}</p>}
                {community.game && (
                  <div className="mt-12"><Link to={`/games/${community.game.slug}`} className="chip chip-accent"><Icon name="gamepad" size={13} /> {community.game.title}</Link></div>
                )}
              </div>
            </div>

            {community.canManage && founderOpen && (
              <form onSubmit={saveFounderSettings} className="card card-pad mb-16 fade-in">
                <div className="spread mb-12">
                  <b style={{ fontSize: 16 }}>Community Founder Tools</b>
                  <button type="button" className="btn-ghost text-xs" onClick={() => setFounderOpen(false)}>Close</button>
                </div>

                <div className="field">
                  <label className="label">Custom Community Banner</label>
                  <div className="row gap-8 wrap">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={uploadingBanner}
                      onClick={() => bannerInputRef.current?.click()}
                    >
                      <Icon name="image" size={14} /> {uploadingBanner ? 'Uploading…' : bannerUrl ? 'Change Banner' : 'Upload Banner'}
                    </button>
                    {bannerUrl && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={uploadingBanner}
                        onClick={handleRemoveBanner}
                      >
                        Remove Banner
                      </button>
                    )}
                  </div>
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      handleBannerUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>

                <div className="field">
                  <label className="label">Description</label>
                  <textarea
                    className="textarea"
                    maxLength={1000}
                    value={descInput}
                    onChange={(e) => setDescInput(e.target.value)}
                    placeholder="Describe your community focus and guidelines…"
                  />
                </div>

                <div className="field">
                  <label className="label">Community Rules ({rulesList.length} / 10)</label>
                  {rulesList.length > 0 && (
                    <div className="col gap-6 mb-10">
                      {rulesList.map((r, i) => (
                        <div key={i} className="spread gap-8" style={{ padding: '6px 10px', borderRadius: 10, background: 'var(--bg-2)' }}>
                          <span className="text-sm">{i + 1}. {r}</span>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => setRulesList((prev) => prev.filter((_, idx) => idx !== i))}
                            aria-label="Remove rule"
                            style={{ color: 'var(--danger)', padding: 4 }}
                          >
                            <Icon name="close" size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="row gap-8">
                    <input
                      className="input grow"
                      maxLength={200}
                      placeholder="Add a rule (e.g. No toxic trash talk, credit clip creators)"
                      value={newRule}
                      onChange={(e) => setNewRule(e.target.value)}
                    />
                    <button type="button" className="btn btn-outline btn-sm" onClick={addRule} disabled={rulesList.length >= 10}>
                      Add
                    </button>
                  </div>
                </div>

                <div className="row gap-8" style={{ justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={savingFounder}>
                    {savingFounder ? 'Saving…' : 'Save Settings & Rules'}
                  </button>
                </div>
              </form>
            )}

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
                {posts.items.map((p) => (
                  <PostCard
                    key={p._id}
                    post={p}
                    onDelete={onDelete}
                    canPin={Boolean(community.canManage)}
                    onTogglePin={handleTogglePin}
                  />
                ))}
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
