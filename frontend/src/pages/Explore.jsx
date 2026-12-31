import { useState } from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import PostCard from '../components/PostCard.jsx';
import UserCard from '../components/UserCard.jsx';
import CommunityCard from '../components/CommunityCard.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon from '../components/Icon.jsx';
import { RailFooter } from '../components/RailWidgets.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { searchApi } from '../services/endpoints.js';

const TABS = [
  { key: 'trending', icon: 'flame', label: 'Trending' },
  { key: 'clips', icon: 'film', label: 'Clips' },
  { key: 'creators', icon: 'star', label: 'Creators' },
  { key: 'communities', icon: 'community', label: 'Communities' },
];

export default function Explore() {
  const [tab, setTab] = useState('trending');
  const { data, loading, error, reload } = useAsync(() => searchApi.explore(), []);

  const trending = data?.trendingPosts || [];
  const clips = data?.clips || [];
  const creators = data?.creators || [];
  const communities = data?.communities || [];
  const tags = data?.tags || [];

  const rail = (
    <>
      <div className="widget">
        <div className="widget-title"><Icon name="hash" size={16} /> Trending tags</div>
        <div className="row gap-8 wrap">
          {tags.slice(0, 14).map((t) => (
            <Link key={t.tag} to={`/tags/${t.tag}`} className="chip">#{t.tag}</Link>
          ))}
          {!tags.length && <span className="text-sm dim">No tags yet</span>}
        </div>
      </div>
      <RailFooter />
    </>
  );

  return (
    <Page title="Explore" rail={rail}>
      <div className="tabs mb-16">
        {TABS.map((t) => (
          <button key={t.key} className={`tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
            <Icon name={t.icon} size={15} /> {t.label}
          </button>
        ))}
      </div>

      <Loadable loading={loading} error={error} onRetry={reload} isEmpty={false}>
        {tab === 'trending' && (
          <div className="col gap-16">
            {trending.length ? trending.map((p) => <PostCard key={p._id} post={p} playlist={trending} />)
              : <p className="dim text-sm center" style={{ padding: 24 }}>Nothing trending yet.</p>}
          </div>
        )}

        {tab === 'clips' && (
          <div className="col gap-16">
            {clips.length ? clips.map((p) => <PostCard key={p._id} post={p} playlist={clips} />)
              : <p className="dim text-sm center" style={{ padding: 24 }}>No clips posted yet.</p>}
          </div>
        )}

        {tab === 'creators' && (
          <div className="grid grid-2">
            {creators.length ? creators.map((u) => <UserCard key={u._id} user={u} />)
              : <p className="dim text-sm center" style={{ padding: 24 }}>No creators yet.</p>}
          </div>
        )}

        {tab === 'communities' && (
          <div className="grid grid-2">
            {communities.length ? communities.map((c) => <CommunityCard key={c._id} community={c} />)
              : <p className="dim text-sm center" style={{ padding: 24 }}>No communities yet.</p>}
          </div>
        )}
      </Loadable>
    </Page>
  );
}
