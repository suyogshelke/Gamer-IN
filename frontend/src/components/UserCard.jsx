import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import FollowButton from './FollowButton.jsx';
import GamingIdentityBadges from './GamingIdentityBadges.jsx';
import { compactNumber } from '../utils/format.js';

/** Compact gamer card used in suggestions, creators grid and search results. */
export default function UserCard({ user, onFollowChange }) {
  if (!user) return null;
  return (
    <div className="card card-pad hover-lift fade-in">
      <div className="row gap-12">
        <Avatar user={user} size={52} />
        <div className="grow" style={{ minWidth: 0 }}>
          <Link to={`/u/${user.username}`} className="post-author-name nowrap">
            {user.displayName || user.username}
            {user.isCreator && <span className="badge badge-creator">Creator</span>}
          </Link>
          <div className="text-sm dim nowrap">@{user.username}</div>
        </div>
      </div>

      {user.bio && (
        <p className="text-sm muted mt-12" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {user.bio}
        </p>
      )}

      <div className="row gap-16 mt-12 text-sm muted">
        <span><b style={{ color: 'var(--text)' }}>{compactNumber(user.counts?.followers || 0)}</b> followers</span>
        <span><b style={{ color: 'var(--text)' }}>Lv {user.level ?? 1}</b></span>
      </div>

      <GamingIdentityBadges user={user} compact />

      <div className="mt-12">
        <FollowButton user={user} onChange={onFollowChange} />
      </div>
    </div>
  );
}
