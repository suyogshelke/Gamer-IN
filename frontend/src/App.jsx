import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import MainLayout from './layouts/MainLayout.jsx';
import Spinner from './components/Spinner.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';

import Home from './pages/Home.jsx';
import Explore from './pages/Explore.jsx';
import Games from './pages/Games.jsx';
import GameDetails from './pages/GameDetails.jsx';
import Communities from './pages/Communities.jsx';
import CommunityDetails from './pages/CommunityDetails.jsx';
import LfgBoard from './pages/LfgBoard.jsx';
import Creators from './pages/Creators.jsx';
import Achievements from './pages/Achievements.jsx';
import Profile from './pages/Profile.jsx';
import UserProfile from './pages/UserProfile.jsx';
import PostDetails from './pages/PostDetails.jsx';
import Notifications from './pages/Notifications.jsx';
import Saved from './pages/Saved.jsx';
import Admin from './pages/Admin.jsx';
import Settings from './pages/Settings.jsx';
import Search from './pages/Search.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import NotFound from './pages/NotFound.jsx';

function FullScreenLoader() {
  return (
    <div className="center" style={{ minHeight: '100vh' }}>
      <Spinner />
    </div>
  );
}

/** Gate for signed-in-only routes. Remembers where the user was headed. */
function RequireAuth({ children }) {
  const { isAuthed, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!isAuthed) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

/** Auth pages redirect to Home if you're already signed in. */
function PublicOnly({ children }) {
  const { isAuthed, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (isAuthed) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const location = useLocation();

  return (
    <ErrorBoundary resetKey={`${location.pathname}${location.search}`}>
      <Routes>
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
        <Route path="/forgot-password" element={<PublicOnly><ForgotPassword /></PublicOnly>} />

        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/games" element={<Games />} />
          <Route path="/games/:slug" element={<GameDetails />} />
          <Route path="/squads" element={<LfgBoard />} />
          <Route path="/communities" element={<Communities />} />
          <Route path="/communities/:slug" element={<CommunityDetails />} />
          <Route path="/creators" element={<Creators />} />
          <Route path="/achievements" element={<Achievements />} />
          <Route path="/search" element={<Search />} />
          <Route path="/tags/:tag" element={<Search />} />
          <Route path="/post/:id" element={<PostDetails />} />
          <Route path="/u/:username" element={<UserProfile />} />

          <Route path="/saved" element={<RequireAuth><Saved /></RequireAuth>} />
          <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />

          <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="/notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
          <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />

          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
