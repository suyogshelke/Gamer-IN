import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';

export default function TermsOfService() {
  return (
    <Page title="Terms of Service" noRail>
      <div className="card card-pad" style={{ maxWidth: 780, lineHeight: 1.7 }}>
        <div className="text-xs dim mb-12">Effective Date: December 31, 2026 · GameRIN Platform</div>
        <p className="muted">
          By accessing or creating an account on GameRIN, you agree to these Terms of Service and our{' '}
          <Link to="/privacy" className="tag">Privacy Policy</Link>.
        </p>

        <h3 className="mt-20 mb-8" style={{ fontSize: 17 }}>1. Eligibility &amp; Accounts</h3>
        <p className="muted">
          You are responsible for keeping your password and account credentials confidential, providing accurate email
          details for verification/recovery, and all activity occurring under your account.
        </p>

        <h3 className="mt-20 mb-8" style={{ fontSize: 17 }}>2. Acceptable Conduct &amp; Content</h3>
        <ul className="col gap-6 muted" style={{ paddingLeft: 20 }}>
          <li>Do not upload illegal, hateful, harassing, non-consensual, sexually explicit, or malware content.</li>
          <li>Respect community-specific rules posted by Community Founders and moderators.</li>
          <li>Do not impersonate other creators, spoof verification badges, or abuse API rate limits/scraping tools.</li>
        </ul>

        <h3 className="mt-20 mb-8" style={{ fontSize: 17 }}>3. User Content &amp; License</h3>
        <p className="muted">
          You retain ownership of original gameplay clips, screenshots, and posts you share on GameRIN. By posting
          publicly or inside a community, you grant GameRIN a non-exclusive license to host, optimize (including
          transcoding and thumbnail generation), and display that content on the platform and in link previews.
        </p>

        <h3 className="mt-20 mb-8" style={{ fontSize: 17 }}>4. Moderation &amp; Termination</h3>
        <p className="muted" style={{ marginBottom: 0 }}>
          GameRIN moderators and platform owners may hide violating posts, unpin content, or suspend accounts that
          violate these Terms. You may delete your account anytime in <Link to="/settings" className="tag">Settings</Link>.
        </p>
      </div>
    </Page>
  );
}

