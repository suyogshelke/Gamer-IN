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
import UserCollection from './pages/UserCollection.jsx';
import PostDetails from './pages/PostDetails.jsx';
import Notifications from './pages/Notifications.jsx';
import Chats from './pages/Chats.jsx';
import Saved from './pages/Saved.jsx';
import OwnerPortal from './pages/OwnerPortal.jsx';
import Settings from './pages/Settings.jsx';
import CreatorStudio from './pages/CreatorStudio.jsx';
import PrivacyPolicy from './pages/PrivacyPolicy.jsx';
import TermsOfService from './pages/TermsOfService.jsx';
import Search from './pages/Search.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Onboarding from './pages/Onboarding.jsx';
import GoogleCallback from './pages/GoogleCallback.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import NotFound from './pages/NotFound.jsx';

function FullScreenLoader() {
  return (
    <div className="center" style={{ minHeight: '100vh' }}>
      <Spinner />
    </div>
  );
}

/** Gate for signed-in-only routes. Enforces compulsory onboarding completion. */
function RequireAuth({ children }) {
  const { user, isAuthed, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!isAuthed) return <Navigate to="/login" replace state={{ from: location }} />;
  if (user?.onboardingCompleted === false) return <Navigate to="/onboarding" replace />;
  return children;
}

/** Auth pages redirect to Onboarding (if incomplete) or Home (if ready). */
function PublicOnly({ children }) {
  const { user, isAuthed, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (isAuthed) {
    if (user?.onboardingCompleted === false || (user?.onboardingStep && user.onboardingStep !== 'completed')) {
      return <Navigate to="/onboarding" replace />;
    }
    return <Navigate to="/" replace />;
  }
  return children;
}

function RegisterGate({ children }) {
  const { user, isAuthed, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (isAuthed) {
    if (user?.onboardingCompleted && user?.onboardingStep === 'completed') {
      return <Navigate to="/" replace />;
    }
    return <Navigate to="/onboarding" replace />;
  }
  return children;
}

function OnboardingGate({ children }) {
  const { user, isAuthed, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!isAuthed) return <Navigate to="/register" replace />;
  if (user?.onboardingCompleted && user?.onboardingStep === 'completed') {
    return <Navigate to="/" replace />;
  }
  return children;
}

function ProfileCollectionRedirect() {
  const { user } = useAuth();
  const location = useLocation();
  const section = location.pathname.split('/')[2] || 'posts';
  if (!user) return null;
  return <Navigate to={`/u/${user.username}/${section}`} replace state={{ backTo: '/profile' }} />;
}

function MainLayoutGuard() {
  const { user, isAuthed, loading } = useAuth();
  if (!loading && isAuthed && user?.onboardingCompleted === false) {
    return <Navigate to="/onboarding" replace />;
  }
  return <MainLayout />;
}

export default function App() {
  const location = useLocation();

  return (
    <ErrorBoundary resetKey={`${location.pathname}${location.search}`}>
      <Routes>
        <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
        <Route path="/register" element={<RegisterGate><Register /></RegisterGate>} />
        <Route path="/onboarding" element={<OnboardingGate><Onboarding /></OnboardingGate>} />
        <Route path="/auth/google/callback" element={<GoogleCallback />} />
        <Route path="/forgot-password" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
        <Route path="/owner" element={<OwnerPortal />} />

        <Route element={<MainLayoutGuard />}>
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
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<TermsOfService />} />
          <Route path="/post/:id" element={<PostDetails />} />
          <Route path="/u/:username" element={<UserProfile />} />
          <Route path="/u/:username/:section" element={<UserCollection />} />

          <Route path="/saved" element={<RequireAuth><Saved /></RequireAuth>} />

          <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="/profile/:section" element={<RequireAuth><ProfileCollectionRedirect /></RequireAuth>} />
          <Route path="/chats" element={<RequireAuth><Chats /></RequireAuth>} />
          <Route path="/chats/:id" element={<RequireAuth><Chats /></RequireAuth>} />
          <Route path="/notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
          <Route path="/creator-studio" element={<RequireAuth><CreatorStudio /></RequireAuth>} />
          <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />

          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
