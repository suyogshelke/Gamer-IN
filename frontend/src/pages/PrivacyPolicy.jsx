import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';

export default function PrivacyPolicy() {
  return (
    <Page title="Privacy Policy" noRail>
      <div className="card card-pad" style={{ maxWidth: 780, lineHeight: 1.7 }}>
        <div className="text-xs dim mb-12">Effective Date: December 31, 2026 · GameRIN Platform</div>
        <p className="muted">
          GameRIN respects your privacy and protects the personal information you share when joining communities,
          posting gameplay clips, chatting with friends, or connecting third-party gaming identities.
        </p>

        <h3 className="mt-20 mb-8" style={{ fontSize: 17 }}>1. Information We Collect</h3>
        <ul className="col gap-6 muted" style={{ paddingLeft: 20 }}>
          <li>
            <b>Account Information:</b> Email address, username, display name, password hash (when using password login),
            and account type (Normal Gamer or Creator).
          </li>
          <li>
            <b>Google Sign-In (OAuth 2.0):</b> If you choose &ldquo;Sign in with Google&rdquo;, we receive your verified
            Google email address, basic profile name, and profile avatar URL solely to authenticate and create your
            GameRIN profile. GameRIN adheres to the Google API Services User Data Policy, including Limited Use rules.
          </li>
          <li>
            <b>Gaming Identities &amp; Activity:</b> Optional links and verification status for Steam, Discord, and Twitch,
            rank badges, favorite games, gameplay clips/images you upload, squad lobbies, direct messages, and likes/bookmarks.
          </li>
          <li>
            <b>Security &amp; Abuse Prevention Logs:</b> IP rate-limiting metadata and moderation audit entries used to
            protect users from spam, unauthorized access, and abuse.
          </li>
        </ul>

        <h3 className="mt-20 mb-8" style={{ fontSize: 17 }}>2. How We Use Information</h3>
        <p className="muted">
          Your data powers authentication, one-time email verification codes, personalized feed ranking (followed
          gamers, favorite games, and communities), real-time DM/Squad chat delivery, and trust-and-safety controls
          such as Block and Mute. We do not sell your personal information to third parties or data brokers.
        </p>

        <h3 className="mt-20 mb-8" style={{ fontSize: 17 }}>3. Your Controls &amp; Account Deletion</h3>
        <p className="muted">
          You can update profile details, unlink Steam/Discord/Twitch accounts, manage blocked or muted accounts, or
          permanently delete your account at any time inside <Link to="/settings" className="tag">Settings</Link>. Deleting
          your account permanently erases your profile, uploaded media, posts, comments, likes, follows, and messages.
        </p>

        <h3 className="mt-20 mb-8" style={{ fontSize: 17 }}>4. Contact</h3>
        <p className="muted" style={{ marginBottom: 0 }}>
          Questions about privacy or data removal requests can be sent to <code>gamerin.app@gmail.com</code>. Also see
          our <Link to="/terms" className="tag">Terms of Service</Link>.
        </p>
      </div>
    </Page>
  );
}

