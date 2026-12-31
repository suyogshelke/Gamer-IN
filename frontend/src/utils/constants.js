/**
 * Shared vocabulary for the client. Mirrors backend/utils/constants.js -
 * keep the two in sync.
 */
export const PLATFORMS = ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'];

export const GENRES = [
  'FPS',
  'Racing',
  'RPG',
  'Open World',
  'Horror',
  'Simulation',
  'Battle Royale',
  'Sports',
  'Strategy',
  'Fighting',
  'MOBA',
  'Sandbox',
  'Adventure',
  'Survival',
];

export const ACCENTS = [
  { key: 'violet', label: 'Violet', color: '#7c5cff' },
  { key: 'cyan', label: 'Cyan', color: '#22d3ee' },
  { key: 'emerald', label: 'Emerald', color: '#34d399' },
  { key: 'rose', label: 'Rose', color: '#fb7185' },
  { key: 'amber', label: 'Amber', color: '#fbbf24' },
  { key: 'orange', label: 'Orange', color: '#fb923c' },
  { key: 'blue', label: 'Blue', color: '#3b82f6' },
];

export const ACHIEVEMENT_CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'content', label: 'Content' },
  { key: 'social', label: 'Social' },
  { key: 'community', label: 'Community' },
  { key: 'gaming', label: 'Gaming' },
  { key: 'milestone', label: 'Milestones' },
];

export const NAV_ITEMS = [
  { to: '/', icon: 'home', label: 'Home', end: true },
  { to: '/explore', icon: 'flame', label: 'Explore' },
  { to: '/games', icon: 'gamepad', label: 'Games' },
  { to: '/squads', icon: 'squad', label: 'Squad Up (LFG)' },
  { to: '/communities', icon: 'community', label: 'Community' },
  { to: '/creators', icon: 'star', label: 'Creators' },
  { to: '/achievements', icon: 'trophy', label: 'Achievements' },
];

export const SQUAD_DURATIONS = [
  { hours: 1, label: '1 hour' },
  { hours: 2, label: '2 hours' },
  { hours: 3, label: '3 hours (Default)' },
  { hours: 6, label: '6 hours' },
];

export const SQUAD_REGIONS = [
  'Any Region',
  'India / Mumbai',
  'SEA / Singapore',
  'EU West',
  'NA East',
  'NA West',
  'Middle East',
  'East Asia',
];

export const SQUAD_RANK_TIERS = [
  'Any Rank',
  'Bronze+',
  'Silver+',
  'Gold+',
  'Platinum+',
  'Diamond+',
  'Ascendant+',
  'Immortal+',
  'Global Elite',
  'Conqueror',
];

export const SQUAD_ROLES = [
  'Entry',
  'IGL',
  'Support',
  'Sniper',
  'Controller',
  'Duelist',
  'Flex',
  'Tank',
  'Healer',
];

export const CHAT_REACTIONS = ['👍', '🔥', '😂', '❤️', '🎯', '🎮'];

// Deterministic gradient for a game/community cover based on its name, so the
// same title always gets the same colours without needing image assets.
const GRADIENTS = [
  ['#7c5cff', '#b06bff'],
  ['#22d3ee', '#3b82f6'],
  ['#34d399', '#059669'],
  ['#fb7185', '#e11d48'],
  ['#fbbf24', '#f59e0b'],
  ['#fb923c', '#ea580c'],
  ['#a78bfa', '#7c3aed'],
  ['#f472b6', '#db2777'],
  ['#38bdf8', '#0ea5e9'],
  ['#4ade80', '#16a34a'],
];

export function gradientFor(seed = '') {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  const [a, b] = GRADIENTS[Math.abs(hash) % GRADIENTS.length];
  return `linear-gradient(150deg, ${a}, ${b})`;
}
