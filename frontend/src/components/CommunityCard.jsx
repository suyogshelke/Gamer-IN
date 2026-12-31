import { Link } from 'react-router-dom';
import { useState } from 'react';
import { communitiesApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { compactNumber } from '../utils/format.js';
import { gradientFor } from '../utils/constants.js';
import Icon from './Icon.jsx';

const TYPE_LABEL = { game: 'Game', platform: 'Platform', genre: 'Genre' };
const TYPE_ICON = { game: 'gamepad', platform: 'monitor', genre: 'hash' };

/** Community tile with an inline join/leave toggle. */
export default function CommunityCard({ community, onChange }) {
  const { isAuthed } = useAuth();
  const toast = useToast();
  const [member, setMember] = useState(Boolean(community?.isMember));
  const [count, setCount] = useState(community?.counts?.members || 0);
  const [busy, setBusy] = useState(false);
  if (!community) return null;

  const toggle = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthed) return toast.error('Sign in to join communities');
    const next = !member;
    setMember(next);
    setCount((c) => Math.max(0, c + (next ? 1 : -1)));
    setBusy(true);
    try {
      const res = next
        ? await communitiesApi.join(community._id)
        : await communitiesApi.leave(community._id);
      if (res?.members != null) setCount(res.members);
      onChange?.(next, community);
    } catch (err) {
      setMember(!next);
      setCount((c) => Math.max(0, c + (next ? -1 : 1)));
      toast.error(err.message || 'Could not update');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Link to={`/communities/${community.slug}`} className="card card-pad hover-lift fade-in" style={{ display: 'block' }}>
      <div className="row gap-12">
        <div
          style={{
            width: 48, height: 48, borderRadius: 13, flexShrink: 0,
            display: 'grid', placeItems: 'center', color: '#fff',
            background: gradientFor(community.slug || community.name),
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28)',
          }}
        >
          <Icon name={TYPE_ICON[community.type] || 'community'} size={22} />
        </div>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="post-author-name nowrap">{community.name}</div>
          <div className="text-xs dim">{TYPE_LABEL[community.type] || 'Community'}</div>
        </div>
      </div>
      <div className="spread mt-12">
        <span className="text-sm muted">{compactNumber(count)} members</span>
        <button
          className={`btn btn-sm ${member ? 'btn-outline' : 'btn-accent'}`}
          onClick={toggle}
          disabled={busy}
        >
          {member ? 'Joined' : 'Join'}
        </button>
      </div>
    </Link>
  );
}
