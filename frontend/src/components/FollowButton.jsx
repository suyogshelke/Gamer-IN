import { useState } from 'react';
import { usersApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

/**
 * Follow / Following toggle. Optimistic: flips immediately, rolls back on error.
 * Hidden entirely when the target is the signed-in user.
 */
export default function FollowButton({ user, size = 'sm', onChange }) {
  const { user: me, isAuthed } = useAuth();
  const toast = useToast();
  const [following, setFollowing] = useState(Boolean(user?.isFollowing));
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  const targetId = user._id;
  if (me && String(me._id) === String(targetId)) return null;
  if (user.isSelf) return null;

  const toggle = async (e) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (!isAuthed) {
      toast.error('Sign in to follow gamers');
      return;
    }
    const next = !following;
    setFollowing(next);
    setBusy(true);
    try {
      const res = next ? await usersApi.follow(targetId) : await usersApi.unfollow(targetId);
      onChange?.(next, res);
    } catch (err) {
      setFollowing(!next);
      toast.error(err.message || 'Could not update follow');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      className={`btn ${following ? 'btn-outline' : 'btn-primary'} ${size === 'sm' ? 'btn-sm' : ''}`}
      onClick={toggle}
      disabled={busy}
    >
      {following ? 'Following' : 'Follow'}
    </button>
  );
}
