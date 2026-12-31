import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import Avatar from '../components/Avatar.jsx';
import Loadable from '../components/Loadable.jsx';
import Icon, { PlatformIcon } from '../components/Icon.jsx';
import { RailFooter } from '../components/RailWidgets.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { squadsApi, gamesApi } from '../services/endpoints.js';
import { PLATFORMS } from '../utils/constants.js';
import { timeAgo } from '../utils/format.js';

const RELATION_LABEL = {
  friend: { icon: 'squad', text: 'Friend' },
  following: { icon: 'star', text: 'Following' },
  follower: { icon: 'user', text: 'Follows you' },
  self: { icon: 'crown', text: 'Hosting' },
};

const VISIBILITY_LABEL = {
  public: { icon: 'globe', text: 'Public' },
  friends: { icon: 'lock', text: 'Friends only' },
  followers: { icon: 'community', text: 'Followers' },
};

function ConnectionPicker({ connections, selectedIds, onToggle, excludeIds = new Set(), emptyText }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const available = useMemo(() => {
    return (connections || []).filter((c) => {
      if (excludeIds.has(String(c._id))) return false;
      if (filter === 'friends' && c.relation !== 'friend') return false;
      if (filter === 'followers' && !c.isFollower) return false;
      if (filter === 'following' && !c.isFollowing) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const name = `${c.displayName || ''} ${c.username || ''}`.toLowerCase();
        if (!name.includes(q)) return false;
      }
      return true;
    });
  }, [connections, excludeIds, filter, query]);

  if (!connections?.length) {
    return (
      <div className="text-xs dim" style={{ padding: '10px 12px', background: 'var(--bg-2)', borderRadius: 'var(--r)' }}>
        {emptyText || 'Follow gamers or get followers to invite friends straight to your squad.'}
      </div>
    );
  }

  return (
    <div className="invite-box">
      <div className="row gap-6 wrap mb-8" style={{ justifyContent: 'space-between' }}>
        <div className="row gap-6 wrap">
          {[
            { key: 'all', label: 'All' },
            { key: 'friends', label: 'Friends' },
            { key: 'following', label: 'Following' },
            { key: 'followers', label: 'Followers' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`chip ${filter === tab.key ? 'chip-accent' : ''}`}
              style={{ padding: '3px 10px', fontSize: 12 }}
              onClick={() => setFilter(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {connections.length > 6 && (
          <input
            className="input"
            style={{ width: 170, padding: '5px 10px', fontSize: 12.5 }}
            placeholder="Filter by name…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
      </div>

      {available.length === 0 ? (
        <div className="text-xs dim" style={{ padding: '8px 4px' }}>No matching connections available.</div>
      ) : (
        <div className="row gap-8 wrap">
          {available.map((person) => {
            const id = String(person._id);
            const picked = selectedIds.includes(id);
            return (
              <button
                key={id}
                type="button"
                className={`friend-chip ${picked ? 'active' : ''}`}
                onClick={() => onToggle(id)}
              >
                <Avatar user={person} size={22} link={false} />
                <span className="nowrap" style={{ maxWidth: 130 }}>{person.displayName || person.username}</span>
                <span className="text-xs dim">
                  {person.relation === 'friend' ? 'Friend' : person.relation === 'following' ? 'Following' : 'Follower'}
                </span>
                {picked && <Icon name="check" size={12} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ConnectionsRail({ connections, openOwnSquad, onQuickInvite, onSquadUpWith }) {
  const { isAuthed } = useAuth();
  const [tab, setTab] = useState('friends');

  if (!isAuthed) {
    return (
      <>
        <div className="widget">
          <div className="widget-title"><Icon name="squad" size={16} /> Squad Up with friends</div>
          <p className="text-sm dim" style={{ marginBottom: 12 }}>
            Sign in to see your mutual friends and followers, invite them directly to lobbies, and join private friend squads.
          </p>
          <Link to="/login" className="btn btn-primary btn-sm btn-block">Sign in</Link>
        </div>
        <RailFooter />
      </>
    );
  }

  const list =
    tab === 'friends'
      ? connections.friends
      : tab === 'following'
        ? connections.following
        : connections.followers;

  return (
    <>
      <div className="widget">
        <div className="widget-title"><Icon name="squad" size={16} /> Friends & Followers</div>
        <div className="row gap-6 wrap mb-12">
          {[
            { key: 'friends', label: `Friends (${connections.friends.length})` },
            { key: 'following', label: `Following (${connections.following.length})` },
            { key: 'followers', label: `Followers (${connections.followers.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              className={`chip ${tab === t.key ? 'chip-accent' : ''}`}
              style={{ padding: '4px 10px', fontSize: 12 }}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {!list.length ? (
          <div className="text-sm dim" style={{ padding: '8px 0' }}>
            {tab === 'friends'
              ? 'Mutual follows appear here as friends. Follow someone who follows you!'
              : tab === 'following'
                ? 'You are not following anyone yet.'
                : 'No followers yet.'}
          </div>
        ) : (
          list.slice(0, 12).map((person) => {
            const alreadyInOpen = openOwnSquad?.currentPlayers?.some(
              (p) => String(p._id || p) === String(person._id)
            );
            const alreadyInvited = openOwnSquad?.invitedUsers?.some(
              (u) => String(u._id || u) === String(person._id)
            );
            return (
              <div key={person._id} className="widget-row">
                <Avatar user={person} size={36} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <Link to={`/u/${person.username}`} className="nowrap" style={{ fontWeight: 600, fontSize: 14, display: 'block' }}>
                    {person.displayName || person.username}
                  </Link>
                  <div className="text-xs dim nowrap">
                    {person.currentlyPlaying?.game
                      ? `Playing ${person.currentlyPlaying.game.shortName || person.currentlyPlaying.game.title}`
                      : `@${person.username}`}
                  </div>
                </div>
                {openOwnSquad && !alreadyInOpen ? (
                  <button
                    type="button"
                    className={`btn btn-sm ${alreadyInvited ? 'btn-ghost' : 'btn-outline'}`}
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    disabled={alreadyInvited}
                    onClick={() => onQuickInvite(openOwnSquad._id, person)}
                  >
                    {alreadyInvited ? 'Invited' : 'Invite'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => onSquadUpWith(person)}
                  >
                    Squad up
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
      <RailFooter />
    </>
  );
}

export default function LfgBoard() {
  const { user, isAuthed } = useAuth();
  const toast = useToast();

  const [squads, setSquads] = useState([]);
  const [counts, setCounts] = useState({ total: 0, friends: 0, network: 0, invited: 0, mine: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [games, setGames] = useState([]);
  const [connections, setConnections] = useState({ friends: [], following: [], followers: [], all: [] });

  // Filters
  const [scope, setScope] = useState('all');
  const [filterGame, setFilterGame] = useState('');
  const [filterPlatform, setFilterPlatform] = useState('');

  // Create squad form
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [game, setGame] = useState('');
  const [platform, setPlatform] = useState('PC');
  const [description, setDescription] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [visibility, setVisibility] = useState('public');
  const [micRequired, setMicRequired] = useState(false);
  const [selectedInvitees, setSelectedInvitees] = useState([]);

  // Inline invite drawer for existing squad
  const [invitingSquadId, setInvitingSquadId] = useState(null);
  const [extraInvitees, setExtraInvitees] = useState([]);
  const [busyId, setBusyId] = useState(null);

  const loadGames = useCallback(async () => {
    try {
      const first = await gamesApi.list({ limit: 60, sort: 'title', page: 1 });
      let all = first?.items || [];
      if ((first?.total || 0) > all.length) {
        const second = await gamesApi.list({ limit: 60, sort: 'title', page: 2 });
        all = [...all, ...(second?.items || [])];
      }
      setGames(all);
      setGame((prev) => prev || all[0]?._id || '');
    } catch {
      // Non-fatal: games dropdown stays empty if catalog fails
    }
  }, []);

  const loadConnections = useCallback(async () => {
    if (!isAuthed) {
      setConnections({ friends: [], following: [], followers: [], all: [] });
      return;
    }
    try {
      const res = await squadsApi.connections();
      setConnections({
        friends: res?.friends || [],
        following: res?.following || [],
        followers: res?.followers || [],
        all: res?.all || [],
      });
    } catch {
      // Ignore connection load errors
    }
  }, [isAuthed]);

  const fetchSquads = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params = {};
      if (scope && scope !== 'all') params.scope = scope;
      if (filterGame) params.game = filterGame;
      if (filterPlatform) params.platform = filterPlatform;

      const res = await squadsApi.list(params);
      const items = Array.isArray(res) ? res : res?.items || [];
      setSquads(items);
      if (res?.counts) setCounts(res.counts);
    } catch (err) {
      setError(err.message || 'Failed to load squads');
    } finally {
      setLoading(false);
    }
  }, [scope, filterGame, filterPlatform]);

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  useEffect(() => {
    fetchSquads();
  }, [fetchSquads]);

  const handleGameChange = (gameId) => {
    setGame(gameId);
    const chosen = games.find((g) => String(g._id) === String(gameId));
    if (chosen?.platforms?.length && !chosen.platforms.includes(platform)) {
      setPlatform(chosen.platforms[0]);
    }
  };

  const toggleCreateInvitee = (id) => {
    setSelectedInvitees((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleExtraInvitee = (id) => {
    setExtraInvitees((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!isAuthed) return toast.error('Sign in to create a squad');
    if (!game) return toast.error('Select a game');
    if (!description.trim()) return toast.error('Describe your squad');

    setSubmitting(true);
    try {
      await squadsApi.create({
        game,
        platform,
        description: description.trim(),
        maxPlayers: Number(maxPlayers) || 4,
        micRequired,
        visibility,
        invitedUsers: selectedInvitees,
      });
      toast.success(
        selectedInvitees.length
          ? `Squad posted and ${selectedInvitees.length} invite(s) sent!`
          : 'Squad posted!'
      );
      setDescription('');
      setSelectedInvitees([]);
      setShowForm(false);
      fetchSquads();
    } catch (err) {
      toast.error(err.message || 'Could not create squad');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (id) => {
    if (!isAuthed) return toast.error('Sign in to join squads');
    setBusyId(id);
    try {
      await squadsApi.join(id);
      toast.success('Joined squad!');
      fetchSquads();
    } catch (err) {
      toast.error(err.message || 'Could not join squad');
    } finally {
      setBusyId(null);
    }
  };

  const handleLeave = async (id) => {
    setBusyId(id);
    try {
      await squadsApi.leave(id);
      toast.info('Left squad');
      fetchSquads();
    } catch (err) {
      toast.error(err.message || 'Could not leave squad');
    } finally {
      setBusyId(null);
    }
  };

  const handleClose = async (id) => {
    setBusyId(id);
    try {
      await squadsApi.close(id);
      toast.info('Squad closed');
      fetchSquads();
    } catch (err) {
      toast.error(err.message || 'Could not close squad');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendInvites = async (squadId) => {
    if (!extraInvitees.length) return toast.error('Select at least one friend or follower');
    setBusyId(squadId);
    try {
      await squadsApi.invite(squadId, { userIds: extraInvitees });
      toast.success(`Sent ${extraInvitees.length} squad invite(s)`);
      setInvitingSquadId(null);
      setExtraInvitees([]);
      fetchSquads();
    } catch (err) {
      toast.error(err.message || 'Could not send invites');
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickInvite = async (squadId, person) => {
    try {
      await squadsApi.invite(squadId, { userId: person._id });
      toast.success(`Invited @${person.username} to your squad`);
      fetchSquads();
    } catch (err) {
      toast.error(err.message || 'Could not invite');
    }
  };

  const handleSquadUpWith = (person) => {
    const id = String(person._id);
    setSelectedInvitees((prev) => (prev.includes(id) ? prev : [...prev, id]));
    if (person.currentlyPlaying?.game?._id) {
      handleGameChange(person.currentlyPlaying.game._id);
    }
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openOwnSquad = useMemo(() => {
    if (!user) return null;
    return squads.find(
      (s) =>
        s.status === 'open' &&
        (String(s.creator?._id || s.creator) === String(user._id) || s.inSquad)
    );
  }, [squads, user]);

  const titleExtra = isAuthed ? (
    <button
      type="button"
      className="btn btn-primary btn-sm"
      style={{ marginLeft: 12 }}
      onClick={() => setShowForm((v) => !v)}
    >
      {showForm ? 'Cancel' : '+ Create squad'}
    </button>
  ) : (
    <Link to="/login" className="btn btn-primary btn-sm" style={{ marginLeft: 12 }}>
      Sign in to squad up
    </Link>
  );

  const rail = (
    <ConnectionsRail
      connections={connections}
      openOwnSquad={openOwnSquad}
      onQuickInvite={handleQuickInvite}
      onSquadUpWith={handleSquadUpWith}
    />
  );

  return (
    <Page title="Squad Up (LFG)" titleExtra={titleExtra} rail={rail}>
      {showForm && isAuthed && (
        <div className="card card-pad mb-16 fade-in">
          <h3 style={{ fontSize: 17, marginBottom: 4 }}>Create an LFG squad</h3>
          <p className="text-sm dim mb-16">
            Open your lobby to everyone, or restrict it to your friends and followers and invite them directly.
          </p>

          <form onSubmit={handleCreate}>
            <div className="grid-2" style={{ gap: 12 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label">Game</label>
                <select
                  className="select"
                  value={game}
                  onChange={(e) => handleGameChange(e.target.value)}
                  required
                >
                  {games.length === 0 && <option value="">Loading games…</option>}
                  {games.map((g) => (
                    <option key={g._id} value={g._id}>{g.title}</option>
                  ))}
                </select>
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label">Platform</label>
                <select className="select" value={platform} onChange={(e) => setPlatform(e.target.value)}>
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label">Who can join</label>
                <select className="select" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                  <option value="public">Public — Anyone</option>
                  <option value="friends">Friends — Mutual follows & invited</option>
                  <option value="followers">Followers — Followers, following & invited</option>
                </select>
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label">Max players</label>
                <input
                  type="number"
                  className="input"
                  min={2}
                  max={16}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(e.target.value)}
                />
              </div>
            </div>

            <div className="field mt-12">
              <label className="label">Lobby note</label>
              <input
                type="text"
                className="input"
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Ranked push, need 1 support and 1 entry fragger"
                required
              />
            </div>

            <div className="field">
              <div className="spread mb-8">
                <label className="label" style={{ marginBottom: 0 }}>
                  Invite friends & followers ({selectedInvitees.length} selected)
                </label>
                {selectedInvitees.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSelectedInvitees([])}
                  >
                    Clear
                  </button>
                )}
              </div>
              <ConnectionPicker
                connections={connections.all}
                selectedIds={selectedInvitees}
                onToggle={toggleCreateInvitee}
              />
            </div>

            <div className="spread wrap gap-12">
              <label className="row gap-8 clickable text-sm">
                <input
                  type="checkbox"
                  checked={micRequired}
                  onChange={(e) => setMicRequired(e.target.checked)}
                />
                <span className="row gap-6"><Icon name="mic" size={14} /> Microphone required</span>
              </label>

              <div className="row gap-8">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowForm(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Posting…' : 'Post squad'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {isAuthed && (
        <div className="tabs" style={{ marginTop: 0, marginBottom: 14 }}>
          {[
            { key: 'all', label: `All Squads${counts.total ? ` (${counts.total})` : ''}` },
            { key: 'friends', label: `Friends (${counts.friends})` },
            { key: 'network', label: `Followers & Following (${counts.network})` },
            { key: 'invited', label: `Invited${counts.invited ? ` (${counts.invited})` : ''}` },
            { key: 'mine', label: `My Squads (${counts.mine})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              className={`tab ${scope === t.key ? 'active' : ''}`}
              onClick={() => setScope(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <div className="filter-bar" style={{ alignItems: 'center' }}>
        <select
          className="select"
          style={{ width: 'auto', minWidth: 190, padding: '8px 12px', fontSize: 13 }}
          value={filterGame}
          onChange={(e) => setFilterGame(e.target.value)}
        >
          <option value="">All games</option>
          {games.map((g) => (
            <option key={g._id} value={g._id}>{g.title}</option>
          ))}
        </select>

        <button
          type="button"
          className={`chip ${filterPlatform === '' ? 'chip-accent' : ''}`}
          onClick={() => setFilterPlatform('')}
        >
          All platforms
        </button>
        {PLATFORMS.map((p) => (
          <button
            key={p}
            type="button"
            className={`chip ${filterPlatform === p ? 'chip-accent' : ''}`}
            onClick={() => setFilterPlatform(filterPlatform === p ? '' : p)}
          >
            <PlatformIcon platform={p} size={13} /> {p}
          </button>
        ))}
      </div>

      <Loadable
        loading={loading}
        error={error}
        onRetry={fetchSquads}
        isEmpty={!squads.length}
        emptyIcon="squad"
        emptyTitle={scope === 'invited' ? 'No pending squad invites' : 'No matching squads right now'}
        emptyText={
          scope === 'friends'
            ? 'None of your mutual friends have an open lobby yet. Create one and invite them!'
            : scope === 'network'
              ? 'No active lobbies from your followers or people you follow yet.'
              : 'Be the first to post a squad and invite your friends or followers.'
        }
      >
        <div className="col gap-16">
          {squads.map((squad) => {
            const players = squad.currentPlayers || [];
            const invited = squad.invitedUsers || [];
            const isCreator = Boolean(user && String(squad.creator?._id || squad.creator) === String(user._id));
            const inSquad = Boolean(squad.inSquad || (user && players.some((p) => String(p._id || p) === String(user._id))));
            const isFull = squad.status === 'full' || players.length >= squad.maxPlayers;
            const vis = VISIBILITY_LABEL[squad.visibility] || VISIBILITY_LABEL.public;
            const relMeta = squad.relation ? RELATION_LABEL[squad.relation] : null;
            const isInviting = invitingSquadId === squad._id;

            const excludeFromInvite = new Set([
              ...players.map((p) => String(p._id || p)),
              ...invited.map((u) => String(u._id || u)),
            ]);

            return (
              <article key={squad._id} className="card card-pad fade-in">
                <div className="spread wrap gap-8 mb-12">
                  <div className="row gap-8 wrap">
                    <Link
                      to={squad.game?.slug ? `/games/${squad.game.slug}` : '/games'}
                      className="post-context"
                      style={{ marginBottom: 0 }}
                    >
                      <Icon name="gamepad" size={14} /> {squad.game?.shortName || squad.game?.title || 'Unknown Game'}
                    </Link>
                    <span className="chip"><PlatformIcon platform={squad.platform} size={13} /> {squad.platform}</span>
                    <span className="chip"><Icon name={vis.icon} size={13} /> {vis.text}</span>
                    {squad.micRequired && <span className="chip"><Icon name="mic" size={13} /> Mic Req</span>}
                  </div>

                  <div className="row gap-6 wrap">
                    {squad.isInvited && !inSquad && (
                      <span className="chip chip-accent"><Icon name="mail" size={13} /> Invited</span>
                    )}
                    {relMeta && (
                      <span className={`chip ${squad.relation === 'friend' || squad.relation === 'self' ? 'chip-accent' : ''}`}>
                        <Icon name={relMeta.icon} size={13} /> {relMeta.text}
                      </span>
                    )}
                    {isFull && <span className="chip" style={{ color: 'var(--warn)' }}>Full</span>}
                  </div>
                </div>

                <div className="row gap-12 mb-12">
                  <Avatar user={squad.creator} size={40} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <Link to={`/u/${squad.creator?.username}`} className="post-author-name">
                      {squad.creator?.displayName || squad.creator?.username}
                    </Link>
                    <div className="text-xs dim">
                      @{squad.creator?.username} · {timeAgo(squad.createdAt)}
                      {squad.friendsInSquadCount > 0 && ` · ${squad.friendsInSquadCount} friend(s) in lobby`}
                    </div>
                  </div>
                </div>

                <p className="post-body mb-12">{squad.description}</p>

                <div className="squad-roster mb-12">
                  <div className="row gap-8 wrap">
                    <div className="row gap-6 wrap">
                      {players.map((p) => (
                        <Link
                          key={p._id}
                          to={`/u/${p.username}`}
                          className="chip"
                          style={{ padding: '3px 9px 3px 4px' }}
                        >
                          <Avatar user={p} size={22} link={false} />
                          <span>{p.displayName || p.username}</span>
                        </Link>
                      ))}
                    </div>
                    <span className="text-xs dim" style={{ marginLeft: 'auto', fontWeight: 600 }}>
                      {players.length} / {squad.maxPlayers} players
                    </span>
                  </div>

                  {invited.length > 0 && (
                    <div className="text-xs dim mt-8">
                      Invited: {invited.map((u) => `@${u.username}`).join(', ')}
                    </div>
                  )}
                </div>

                {isInviting && (
                  <div className="mb-12">
                    <div className="spread mb-8">
                      <span className="text-xs dim">Select friends or followers to invite:</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => { setInvitingSquadId(null); setExtraInvitees([]); }}
                      >
                        Close
                      </button>
                    </div>
                    <ConnectionPicker
                      connections={connections.all}
                      selectedIds={extraInvitees}
                      onToggle={toggleExtraInvitee}
                      excludeIds={excludeFromInvite}
                      emptyText="All your friends and followers are already in or invited to this squad."
                    />
                    <div className="row gap-8 mt-8" style={{ justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busyId === squad._id || !extraInvitees.length}
                        onClick={() => handleSendInvites(squad._id)}
                      >
                        {busyId === squad._id ? 'Sending…' : `Send invite (${extraInvitees.length})`}
                      </button>
                    </div>
                  </div>
                )}

                <div className="row gap-8 wrap">
                  {!isAuthed ? (
                    <Link to="/login" className="btn btn-outline btn-sm">Sign in to join</Link>
                  ) : inSquad ? (
                    <>
                      {!isFull && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setInvitingSquadId(isInviting ? null : squad._id);
                            setExtraInvitees([]);
                          }}
                        >
                          {isInviting ? 'Hide invites' : '+ Invite friends'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busyId === squad._id}
                        onClick={() => handleLeave(squad._id)}
                      >
                        Leave squad
                      </button>
                      {isCreator && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyId === squad._id}
                          onClick={() => handleClose(squad._id)}
                        >
                          Close squad
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      className={`btn btn-sm ${isFull ? 'btn-outline' : 'btn-primary'}`}
                      disabled={isFull || busyId === squad._id}
                      onClick={() => handleJoin(squad._id)}
                    >
                      {busyId === squad._id
                        ? 'Joining…'
                        : isFull
                          ? 'Squad full'
                          : squad.isInvited
                            ? 'Accept invite & join'
                            : 'Join squad'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </Loadable>
    </Page>
  );
}
