import { useParams } from 'react-router-dom';
import Page from '../components/Page.jsx';
import ProfileView from '../components/ProfileView.jsx';

export default function UserProfile() {
  const { username } = useParams();
  return (
    <Page title="Profile" noRail>
      <ProfileView key={username} username={username} />
    </Page>
  );
}
