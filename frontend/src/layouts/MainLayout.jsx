import { useState, useEffect, useRef } from 'react';
import { Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { searchApi, notificationsApi } from '../services/endpoints.js';
import { useDebounce } from '../hooks/useAsync.js';
import Avatar from '../components/Avatar.jsx';
import { NAV_ITEMS } from '../utils/constants.js';

function TopSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef(null);
  const debounced = useDebounce(q, 250);

  useEffect(() => {
    let active = true;
    if (debounced.trim().length >= 2) {
      setLoading(true);
      searchApi.query(debounced, { limit: 5 })
        .then((data) => { if (active) { setResults(data); setOpen(true); } })
        .catch(() => {})
        .finally(() => active && setLoading(false));
    } else {
      setResults(null);
    }
    return () => { active = false; };
  }, [debounced]);

  useEffect(() => {
    const onClick = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const goSearch = (e) => {
    e.preventDefault();
    if (q.trim()) {
      navigate(`/search?q=${encodeURIComponent(q.trim())}`);
      setOpen(false);
    }
  };

  return (
    <form className="searchbar" ref={boxRef} onSubmit={goSearch} autoComplete="off">
      <span className="ico">🔍</span>
      <input
        placeholder="Search gamers, games, communities…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => results && setOpen(true)}
      />
      {open && results && (
        <div className="search-dropdown">
          {loading && <div className="text-sm dim" style={{ padding: 14 }}>Searching…</div>}

          {results.gamers?.length > 0 && (
            <>
              <div className="search-section-label">Gamers</div>
              {results.gamers.map((u) => (
                <Link key={u._id} to={`/u/${u.username}`} className="search-result" onClick={() => setOpen(false)}>
                  <Avatar user={u} size={34} link={false} />
                  <div style={{ minWidth: 0 }}>
                    <div className="nowrap" style={{ fontWeight: 600, fontSize: 14 }}>{u.displayName || u.username}</div>
                    <div className="text-xs dim">@{u.username}</div>
                  </div>
                </Link>
              ))}
            </>
          )}

          {results.games?.length > 0 && (
            <>
              <div className="search-section-label">Games</div>
              {results.games.map((g) => (
                <Link key={g._id} to={`/games/${g.slug}`} className="search-result" onClick={() => setOpen(false)}>
                  <span style={{ fontSize: 18 }}>🎮</span>
                  <div className="nowrap" style={{ fontWeight: 600, fontSize: 14 }}>{g.title}</div>
                </Link>
              ))}
            </>
          )}

          {results.communities?.length > 0 && (
            <>
              <div className="search-section-label">Communities</div>
              {results.communities.map((c) => (
                <Link key={c._id} to={`/communities/${c.slug}`} className="search-result" onClick={() => setOpen(false)}>
                  <span style={{ fontSize: 18 }}>{c.emoji || '👥'}</span>
                  <div className="nowrap" style={{ fontWeight: 600, fontSize: 14 }}>{c.name}</div>
                </Link>
              ))}
            </>
          )}

          {!loading &&
            !results.gamers?.length &&
            !results.games?.length &&
            !results.communities?.length && (
              <div className="text-sm dim" style={{ padding: 14 }}>No matches for “{debounced}”</div>
            )}

          <button type="submit" className="btn btn-ghost btn-sm btn-block" style={{ borderRadius: 0, borderTop: '1px solid var(--border)' }}>
            See all results →
          </button>
        </div>
      )}
    </form>
  );
}

export default function MainLayout() {
  const { user, isAuthed, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [unread, setUnread] = useState(0);

  // Poll the unread badge while signed in.
  useEffect(() => {
    if (!isAuthed) { setUnread(0); return; }
    let active = true;
    const poll = () => notificationsApi.unreadCount().then((d) => active && setUnread(d.unread || 0)).catch(() => {});
    poll();
    const t = setInterval(poll, 30000);
    return () => { active = false; clearInterval(t); };
  }, [isAuthed, location.pathname]);

  const onLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="shell" data-accent={user?.accent || 'violet'}>
      <aside className="sidebar">
        <Link to="/" className="brand">
          <div className="brand-logo">G</div>
          <div className="brand-name">Game<span>RIN</span></div>
        </Link>

        <nav className="nav">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <span className="ico">{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
          {isAuthed && (
            <NavLink to="/notifications" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <span className="ico">🔔</span>
              <span>Notifications</span>
              {unread > 0 && <span className="nav-badge">{unread > 99 ? '99+' : unread}</span>}
            </NavLink>
          )}
          {isAuthed && (
            <NavLink to="/saved" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <span className="ico">🔖</span>
              <span>Saved</span>
            </NavLink>
          )}
          {isAuthed && user?.role === 'admin' && (
            <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <span className="ico">🛡️</span>
              <span>Moderation</span>
            </NavLink>
          )}
          <NavLink to={isAuthed ? '/profile' : '/login'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <span className="ico">👤</span>
            <span>Profile</span>
          </NavLink>
          {isAuthed && (
            <NavLink to="/settings" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <span className="ico">⚙️</span>
              <span>Settings</span>
            </NavLink>
          )}
        </nav>

        {isAuthed ? (
          <Link to="/profile" className="sidebar-user">
            <Avatar user={user} size={40} link={false} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="nowrap" style={{ fontWeight: 600, fontSize: 14 }}>{user.displayName || user.username}</div>
              <div className="text-xs dim nowrap">Lv {user.level ?? 1} · {user.gamerId}</div>
            </div>
            <button className="btn-icon btn-ghost" title="Sign out" onClick={(e) => { e.preventDefault(); onLogout(); }}>⏻</button>
          </Link>
        ) : (
          <Link to="/login" className="btn btn-primary btn-block">Sign in</Link>
        )}
      </aside>

      <main className="main">
        <div className="main-inner">
          <Outlet context={{ search: <TopSearch /> }} />
        </div>
      </main>

      <nav className="mobile-nav">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>🏠</NavLink>
        <NavLink to="/explore" className={({ isActive }) => (isActive ? 'active' : '')}>🔥</NavLink>
        <NavLink to="/games" className={({ isActive }) => (isActive ? 'active' : '')}>🎮</NavLink>
        <NavLink to="/search" className={({ isActive }) => (isActive ? 'active' : '')}>🔍</NavLink>
        <NavLink to={isAuthed ? '/profile' : '/login'} className={({ isActive }) => (isActive ? 'active' : '')}>👤</NavLink>
      </nav>
    </div>
  );
}
