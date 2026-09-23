import { useNavigate } from 'react-router-dom';
import Page from '../components/Page.jsx';
import ProfileView from '../components/ProfileView.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function Profile() {
  const { user } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <Page title="My profile" noRail>
      <ProfileView key={user.username} username={user.username} onEdit={() => navigate('/settings')} />
    </Page>
  );
}
