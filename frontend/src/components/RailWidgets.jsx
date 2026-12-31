import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { gamesApi, usersApi, searchApi, communitiesApi } from '../services/endpoints.js';
import Avatar from './Avatar.jsx';
import FollowButton from './FollowButton.jsx';
import Icon from './Icon.jsx';
import { compactNumber } from '../utils/format.js';
import { gradientFor } from '../utils/constants.js';

/** Trending games list for the right rail. */
export function TrendingGamesWidget() {
  const [games, setGames] = useState([]);
  useEffect(() => { gamesApi.trending({ limit: 5 }).then((d) => setGames(d.items || [])).catch(() => {}); }, []);
  if (!games.length) return null;
  return (
    <div className="widget">
      <div className="widget-title"><Icon name="flame" size={16} /> Trending games</div>
      {games.map((g, i) => (
        <Link key={g._id} to={`/games/${g.slug}`} className="widget-row">
          <span className="dim" style={{ width: 16, fontWeight: 700 }}>{i + 1}</span>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="nowrap" style={{ fontWeight: 600, fontSize: 14 }}>{g.title}</div>
            <div className="text-xs dim">{compactNumber(g.recentPosts || g.counts?.posts || 0)} posts this week</div>
          </div>
        </Link>
      ))}
    </div>
  );
}

/** Who to follow. */
export function SuggestedUsersWidget() {
  const [users, setUsers] = useState([]);
  useEffect(() => { usersApi.suggested({ limit: 4 }).then((d) => setUsers(d.items || [])).catch(() => {}); }, []);
  if (!users.length) return null;
  return (
    <div className="widget">
      <div className="widget-title"><Icon name="star" size={16} /> Suggested gamers</div>
      {users.map((u) => (
        <div key={u._id} className="widget-row">
          <Avatar user={u} size={38} />
          <div className="grow" style={{ minWidth: 0 }}>
            <Link to={`/u/${u.username}`} className="nowrap" style={{ fontWeight: 600, fontSize: 14, display: 'block' }}>
              {u.displayName || u.username}
            </Link>
            <div className="text-xs dim nowrap">@{u.username}</div>
          </div>
          <FollowButton user={u} />
        </div>
      ))}
    </div>
  );
}

/** Popular communities. */
export function PopularCommunitiesWidget() {
  const [items, setItems] = useState([]);
  useEffect(() => { communitiesApi.list({ sort: 'members', limit: 5 }).then((d) => setItems(d.items || [])).catch(() => {}); }, []);
  if (!items.length) return null;
  return (
    <div className="widget">
      <div className="widget-title"><Icon name="community" size={16} /> Popular communities</div>
      {items.map((c) => (
        <Link key={c._id} to={`/communities/${c.slug}`} className="widget-row">
          <div style={{ width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center', color: '#fff', background: gradientFor(c.slug) }}>
            <Icon name="community" size={17} />
          </div>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="nowrap" style={{ fontWeight: 600, fontSize: 14 }}>{c.name}</div>
            <div className="text-xs dim">{compactNumber(c.counts?.members || 0)} members</div>
          </div>
        </Link>
      ))}
    </div>
  );
}

/** Trending hashtags. */
export function TrendingTagsWidget({ tags }) {
  const [local, setLocal] = useState(tags || []);
  useEffect(() => {
    if (!tags) searchApi.explore().then((d) => setLocal(d.tags || [])).catch(() => {});
  }, [tags]);
  const list = tags || local;
  if (!list?.length) return null;
  return (
    <div className="widget">
      <div className="widget-title"><Icon name="hash" size={16} /> Trending tags</div>
      <div className="row gap-8 wrap">
        {list.slice(0, 12).map((t) => (
          <Link key={t.tag} to={`/tags/${t.tag}`} className="chip">#{t.tag}</Link>
        ))}
      </div>
    </div>
  );
}

/** Small footer credit block for rails. */
export function RailFooter() {
  return (
    <div className="text-xs dim" style={{ padding: '4px 8px', lineHeight: 1.7 }}>
      <Link to="/explore" className="dim">Explore</Link> · <Link to="/games" className="dim">Games</Link> ·{' '}
      <Link to="/communities" className="dim">Communities</Link> · <Link to="/creators" className="dim">Creators</Link>
      <div>
        <Link to="/privacy" className="dim">Privacy Policy</Link> · <Link to="/terms" className="dim">Terms of Service</Link>
      </div>
      <div className="mt-4">GameRIN — where gamers belong.</div>
    </div>
  );
}
