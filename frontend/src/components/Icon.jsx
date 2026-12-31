/**
 * Minimal, consistent 1.75px stroke SVG icon set replacing UI emojis across
 * navigation, cards, post actions, filters, and notifications.
 */
const PATHS = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5" />
    </>
  ),
  flame: (
    <path d="M12 2.5c1.5 3.2 5 5.3 5 9.5a5 5 0 1 1-10 0c0-1.9.8-3.6 2-5 .3 1.7 1.3 2.5 2.4 2.5 0-2.6.2-4.8.6-7Z" />
  ),
  gamepad: (
    <>
      <rect x="2.5" y="6.5" width="19" height="11" rx="5.5" />
      <path d="M7.5 10v4M5.5 12h4" />
      <circle cx="15.5" cy="10.8" r=".7" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="12.8" r=".7" fill="currentColor" stroke="none" />
    </>
  ),
  squad: (
    <>
      <circle cx="9" cy="8" r="3" />
      <circle cx="16.5" cy="9" r="2.5" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M14.5 19a4 4 0 0 1 6 0" />
    </>
  ),
  community: (
    <>
      <circle cx="12" cy="7.5" r="3" />
      <circle cx="5.5" cy="9.5" r="2.2" />
      <circle cx="18.5" cy="9.5" r="2.2" />
      <path d="M7 19a5 5 0 0 1 10 0" />
      <path d="M2 19a3.5 3.5 0 0 1 4.5-3.3" />
      <path d="M22 19a3.5 3.5 0 0 0-4.5-3.3" />
    </>
  ),
  star: (
    <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.9L12 3Z" />
  ),
  trophy: (
    <>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M7 5.5H4.5a1.5 1.5 0 0 0-1.5 1.5v1a3.5 3.5 0 0 0 3.5 3.5H7" />
      <path d="M17 5.5h2.5A1.5 1.5 0 0 1 21 7v1a3.5 3.5 0 0 1-3.5 3.5H17" />
      <path d="M12 14v5M8.5 20h7" />
    </>
  ),
  bell: (
    <>
      <path d="M6 9.5a6 6 0 1 1 12 0c0 4.5 1.8 6 2.5 6.5H3.5C4.2 15.5 6 14 6 9.5Z" />
      <path d="M9.8 19a2.3 2.3 0 0 0 4.4 0" />
    </>
  ),
  bookmark: (
    <path d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21L12 17.2 6.5 21V4.5Z" />
  ),
  bookmarkFilled: (
    <path
      d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21L12 17.2 6.5 21V4.5Z"
      fill="currentColor"
    />
  ),
  shield: (
    <path d="M12 2.8 4.5 6v5.7c0 4.8 3.2 8.9 7.5 10.1 4.3-1.2 7.5-5.3 7.5-10.1V6L12 2.8Z" />
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
  heart: (
    <path d="M12 20.5s-7.5-4.7-9.2-9.2C1.7 8.4 3.4 5 6.8 4.5c2-.3 3.9.7 5.2 2.4 1.3-1.7 3.2-2.7 5.2-2.4 3.4.5 5.1 3.9 4 6.8-1.7 4.5-9.2 9.2-9.2 9.2Z" />
  ),
  heartFilled: (
    <path
      d="M12 20.5s-7.5-4.7-9.2-9.2C1.7 8.4 3.4 5 6.8 4.5c2-.3 3.9.7 5.2 2.4 1.3-1.7 3.2-2.7 5.2-2.4 3.4.5 5.1 3.9 4 6.8-1.7 4.5-9.2 9.2-9.2 9.2Z"
      fill="currentColor"
    />
  ),
  comment: (
    <path d="M20 11.5a7.5 7.5 0 0 1-11.2 6.5L4 19.5l1.3-4.2A7.5 7.5 0 1 1 20 11.5Z" />
  ),
  share: (
    <>
      <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" />
      <path d="M12 3v12" />
      <path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
    </>
  ),
  edit: (
    <path d="M14.5 5.5 18.5 9.5M4 20h4l10.8-10.8a2.1 2.1 0 0 0 0-3l-1-1a2.1 2.1 0 0 0-3 0L4 16v4Z" />
  ),
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M9.5 7V4.5h5V7" />
      <path d="M6.5 7 7.5 20h9l1-13" />
    </>
  ),
  flag: (
    <>
      <path d="M5 3v18" />
      <path d="M5 4h11l-2 4 2 4H5" />
    </>
  ),
  film: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m10 9.5 5 2.5-5 2.5v-5Z" fill="currentColor" stroke="none" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="8.5" cy="9.5" r="1.4" />
      <path d="m4 17 5-5 4 4 3-3 4 4" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
      <path d="M12 18v3.5M9 21.5h6" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 1 1 8 0v3" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  alert: (
    <>
      <path d="M12 3.5 2.8 19.5h18.4L12 3.5Z" />
      <path d="M12 10v4.5" />
      <circle cx="12" cy="17" r=".8" fill="currentColor" stroke="none" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <circle cx="12" cy="8" r=".8" fill="currentColor" stroke="none" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  eye: (
    <>
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.7" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 3l18 18" />
      <path d="M10.5 6a9.8 9.8 0 0 1 11 6 11.4 11.4 0 0 1-3.1 3.9M6.2 6.2A11.3 11.3 0 0 0 2.5 12s3.5 6.5 9.5 6.5c1.8 0 3.4-.5 4.8-1.2" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: (
    <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" />
  ),
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="12.5" rx="2" />
      <path d="M8.5 20h7M12 16.5V20" />
    </>
  ),
  smartphone: (
    <>
      <rect x="7" y="2.8" width="10" height="18.4" rx="2.2" />
      <path d="M11 18h2" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s6-5.2 6-10.5a6 6 0 1 0-12 0C6 15.8 12 21 12 21Z" />
      <circle cx="12" cy="10.5" r="2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 9.5h17M8 3v3.5M16 3v3.5" />
    </>
  ),
  hash: <path d="M9.5 4 7.5 20M16.5 4l-2 16M4.5 9.5h15.5M3.5 14.5h15.5" />,
  filter: <path d="M3.5 5.5h17l-6.5 7.2v5.3l-4 1.5v-6.8L3.5 5.5Z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  dots: (
    <>
      <circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  link: (
    <path d="M10 13.5a4.5 4.5 0 0 0 6.4 0l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4L11 6M14 10.5a4.5 4.5 0 0 0-6.4 0L5 13.1a4.5 4.5 0 0 0 6.4 6.4L13 18" />
  ),
  crown: (
    <path d="M3.5 17.5 5 7l4.5 4 2.5-5.5L14.5 11 19 7l1.5 10.5H3.5Z" />
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4.5 7 7.5 5.5L19.5 7" />
    </>
  ),
  sparkles: (
    <path d="m12 3 1.7 4.6L18 9.2l-4.3 1.6L12 15.5l-1.7-4.7L6 9.2l4.3-1.6L12 3ZM18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z" />
  ),
  send: (
    <>
      <path d="m21 3-9.5 18-3-7-7-3L21 3Z" />
      <path d="m21 3-12.5 11" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a1.5 1.5 0 0 1-1.5-1.5V4A1.5 1.5 0 0 1 4 2.5h9.5A1.5 1.5 0 0 1 15 4v1" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </>
  ),
  ban: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m5.6 5.6 12.8 12.8" />
    </>
  ),
  mute: (
    <>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="m21 9-5 6M16 9l5 6" />
    </>
  ),
  chat: (
    <>
      <path d="M20 11.5a7.5 7.5 0 0 1-11.2 6.5L4 19.5l1.3-4.2A7.5 7.5 0 1 1 20 11.5Z" />
      <path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" strokeWidth="2.4" />
    </>
  ),
  play: (
    <path d="M7 5.5v13l11-6.5L7 5.5Z" fill="currentColor" strokeLinejoin="round" />
  ),
  pause: (
    <>
      <rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
      <rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  volumeHigh: (
    <>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.8a9 9 0 0 1 0 12.4" />
    </>
  ),
  volumeLow: (
    <>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="M15.5 9a4.5 4.5 0 0 1 0 6" />
    </>
  ),
  maximize: (
    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
  ),
  minimize: (
    <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7" />
  ),
  download: (
    <>
      <path d="M12 4v11" />
      <path d="m7.5 11.5 4.5 4.5 4.5-4.5" />
      <path d="M4.5 19.5h15" />
    </>
  ),
  chevronLeft: <path d="m15 5-7 7 7 7" />,
  chevronRight: <path d="m9 5 7 7-7 7" />,
  speed: (
    <>
      <path d="M12 14l4-4" />
      <path d="M4.9 18.2a9 9 0 1 1 14.2 0" />
    </>
  ),
  pip: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <rect x="11.5" y="11" width="7" height="5.5" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
};

export function Icon({ name, size = 18, className = '', strokeWidth = 1.75 }) {
  const glyph = PATHS[name];
  if (!glyph) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`ui-icon ${className}`.trim()}
    >
      {glyph}
    </svg>
  );
}

const PLATFORM_ICON_NAME = {
  PC: 'monitor',
  PlayStation: 'gamepad',
  Xbox: 'gamepad',
  Nintendo: 'gamepad',
  Mobile: 'smartphone',
};

export function PlatformIcon({ platform, size = 14 }) {
  return <Icon name={PLATFORM_ICON_NAME[platform] || 'gamepad'} size={size} />;
}

export default Icon;
