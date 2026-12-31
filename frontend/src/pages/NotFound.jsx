import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import Icon from '../components/Icon.jsx';

export default function NotFound() {
  return (
    <Page title="Not found" noRail>
      <div className="empty" style={{ paddingTop: 80 }}>
        <div className="empty-icon-wrap"><Icon name="gamepad" size={26} /></div>
        <h3 style={{ fontSize: 24 }}>Game over — page not found</h3>
        <p>This screen doesn't exist, or the link has expired.</p>
        <div className="mt-16 center row gap-8" style={{ justifyContent: 'center' }}>
          <Link to="/" className="btn btn-primary">Back to home</Link>
          <Link to="/explore" className="btn btn-outline">Explore</Link>
        </div>
      </div>
    </Page>
  );
}
