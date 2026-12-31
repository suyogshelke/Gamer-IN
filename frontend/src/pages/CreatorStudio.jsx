import { useState } from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import Icon from '../components/Icon.jsx';
import Loadable from '../components/Loadable.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { usersApi } from '../services/endpoints.js';
import { compactNumber, mediaUrl, timeAgo } from '../utils/format.js';

const PERIODS = [
  { days: 7, label: '7 Days' },
  { days: 30, label: '30 Days' },
  { days: 90, label: '90 Days' },
];

export default function CreatorStudio() {
  const [days, setDays] = useState(30);
  const { data, loading, error, reload } = useAsync(
    () => usersApi.creatorAnalytics({ days }),
    [days]
  );

  const summary = data?.summary || {};
  const series = data?.series || [];
  const topPosts = data?.topPosts || [];

  const maxViews = Math.max(1, ...series.map((d) => d.views || 0));
  const maxFollows = Math.max(1, ...series.map((d) => d.followers || 0));

  return (
    <Page title="Creator Studio" noRail>
      <div className="spread wrap gap-12 mb-16">
        <div>
          <p className="muted text-sm" style={{ margin: 0 }}>
            Track your clip reach, post engagement, and follower momentum over time.
          </p>
        </div>
        <div className="row gap-6">
          {PERIODS.map((p) => (
            <button
              key={p.days}
              type="button"
              className={`chip ${days === p.days ? 'chip-accent' : ''}`}
              onClick={() => setDays(p.days)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <Loadable loading={loading} error={error} onRetry={reload}>
        {data && (
          <div className="col gap-16">
            {!data.isCreator && (
              <div className="card card-pad spread wrap gap-10" style={{ borderColor: 'var(--accent-line)' }}>
                <div className="text-sm">
                  <b>Personal Reach Preview</b> · Enable Creator profile flair in{' '}
                  <Link to="/settings" className="tag">Settings</Link> or onboarding to unlock public Creator status.
                </div>
                <Link to="/profile" className="btn btn-outline btn-sm">View Profile</Link>
              </div>
            )}

            {/* KPI Summary Row */}
            <div className="grid grid-2">
              <div className="card card-pad">
                <div className="text-xs dim" style={{ textTransform: 'uppercase', letterSpacing: '.04em' }}>
                  Total Reach (Views)
                </div>
                <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>
                  {compactNumber(summary.totalViews || 0)}
                </div>
                <div className="text-xs dim mt-4">
                  Across {compactNumber(summary.totalClips || 0)} clips &amp; {compactNumber(summary.totalPosts || 0)} posts
                </div>
              </div>

              <div className="card card-pad">
                <div className="text-xs dim" style={{ textTransform: 'uppercase', letterSpacing: '.04em' }}>
                  Likes &amp; Engagement
                </div>
                <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>
                  {compactNumber(summary.totalLikes || 0)}
                </div>
                <div className="text-xs dim mt-4">
                  {summary.engagementRate ?? 0}% engagement rate · {compactNumber(summary.totalComments || 0)} comments
                </div>
              </div>

              <div className="card card-pad">
                <div className="text-xs dim" style={{ textTransform: 'uppercase', letterSpacing: '.04em' }}>
                  Follower Growth ({days}d)
                </div>
                <div className="row gap-10" style={{ alignItems: 'baseline', marginTop: 6 }}>
                  <span style={{ fontSize: 28, fontWeight: 800 }}>
                    {compactNumber(summary.followers || 0)}
                  </span>
                  <span className="chip chip-accent" style={{ fontSize: 11.5 }}>
                    +{compactNumber(summary.followersGained || 0)} in {days}d
                  </span>
                </div>
                <div className="text-xs dim mt-4">Total audience on GameRIN</div>
              </div>

              <div className="card card-pad">
                <div className="text-xs dim" style={{ textTransform: 'uppercase', letterSpacing: '.04em' }}>
                  Reputation Score
                </div>
                <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>
                  {compactNumber(summary.reputation || 0)}
                </div>
                <div className="text-xs dim mt-4">Earned from clips, posts &amp; community growth</div>
              </div>
            </div>

            {/* Daily Views & Followers Sparklines */}
            <div className="card card-pad">
              <div className="spread wrap gap-8 mb-12">
                <b style={{ fontSize: 15 }}>Daily Views &amp; New Followers ({days}d)</b>
                <div className="row gap-12 text-xs dim">
                  <span className="row gap-6">
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--accent)' }} /> Views
                  </span>
                  <span className="row gap-6">
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--success)' }} /> New Followers
                  </span>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${Math.max(1, series.length)}, minmax(4px, 1fr))`,
                  gap: 3,
                  alignItems: 'end',
                  height: 120,
                  padding: '8px 4px 4px',
                  background: 'var(--bg-2)',
                  borderRadius: 12,
                }}
              >
                {series.map((d) => {
                  const viewPct = d.views > 0 ? Math.max(8, Math.round((d.views / maxViews) * 100)) : 4;
                  const followPct = d.followers > 0 ? Math.max(14, Math.round((d.followers / maxFollows) * 100)) : 0;
                  return (
                    <div
                      key={d.date}
                      title={`${d.date}: ${d.views} views · ${d.followers} new followers`}
                      style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 2 }}
                    >
                      {followPct > 0 && (
                        <div
                          style={{
                            height: `${Math.min(28, followPct)}%`,
                            borderRadius: 3,
                            background: 'var(--success)',
                          }}
                        />
                      )}
                      <div
                        style={{
                          height: `${viewPct}%`,
                          borderRadius: 3,
                          background: d.views > 0 ? 'var(--accent)' : 'var(--border)',
                          opacity: d.views > 0 ? 0.92 : 0.35,
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              {series.length > 0 && (
                <div className="spread text-xs dim mt-6">
                  <span>{series[0].date}</span>
                  <span>{series[series.length - 1].date}</span>
                </div>
              )}
            </div>

            {/* Top Performing Posts & Clips */}
            <div className="card card-pad">
              <div className="spread mb-12">
                <b style={{ fontSize: 15 }}>Top Clips &amp; Posts</b>
                <Link to="/" className="text-xs tag">Create new post →</Link>
              </div>
              {topPosts.length === 0 ? (
                <div className="text-sm dim center" style={{ padding: 24 }}>
                  No posts or clips yet. Upload your first gameplay clip from Home!
                </div>
              ) : (
                <div className="col gap-10">
                  {topPosts.map((p) => {
                    const thumb = p.media?.[0]?.thumbnail || (p.media?.[0]?.type === 'image' ? p.media[0].url : '');
                    return (
                      <Link
                        key={p._id}
                        to={`/post/${p._id}`}
                        className="spread wrap gap-12"
                        style={{
                          padding: 10,
                          borderRadius: 12,
                          background: 'var(--bg-2)',
                          border: '1px solid var(--border)',
                          textDecoration: 'none',
                        }}
                      >
                        <div className="row gap-10" style={{ minWidth: 0, flex: '1 1 260px' }}>
                          {thumb ? (
                            <img
                              src={mediaUrl(thumb)}
                              alt=""
                              style={{ width: 52, height: 38, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 52, height: 38, borderRadius: 8, background: 'var(--surface-2)',
                                display: 'grid', placeItems: 'center', flexShrink: 0,
                              }}
                            >
                              <Icon name={p.kind === 'clip' ? 'film' : 'edit'} size={16} />
                            </div>
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div className="row gap-6">
                              <span className="chip" style={{ padding: '1px 7px', fontSize: 11, textTransform: 'capitalize' }}>
                                {p.kind}
                              </span>
                              {p.game && <span className="text-xs dim">{p.game.shortName || p.game.title}</span>}
                              <span className="text-xs dim">{timeAgo(p.createdAt)}</span>
                            </div>
                            <div className="text-sm nowrap mt-4">
                              {p.content || 'Media post'}
                            </div>
                          </div>
                        </div>

                        <div className="row gap-16 text-sm">
                          <span title="Views"><b>{compactNumber(p.counts?.views || 0)}</b> <span className="text-xs dim">views</span></span>
                          <span title="Likes"><b>{compactNumber(p.counts?.likes || 0)}</b> <span className="text-xs dim">likes</span></span>
                          <span title="Comments"><b>{compactNumber(p.counts?.comments || 0)}</b> <span className="text-xs dim">comments</span></span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Loadable>
    </Page>
  );
}

