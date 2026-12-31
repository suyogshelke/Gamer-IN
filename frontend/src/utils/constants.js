/**
 * Shared vocabulary for the client. Mirrors backend/utils/constants.js -
 * keep the two in sync.
 */
export const PLATFORMS = ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'];

export const PLATFORM_EMOJI = {
  PC: '🖥️',
  PlayStation: '🎮',
  Xbox: '🟢',
  Nintendo: '🎯',
  Mobile: '📱',
};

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
  { to: '/', icon: '🏠', label: 'Home', end: true },
  { to: '/explore', icon: '🔥', label: 'Explore' },
  { to: '/games', icon: '🎮', label: 'Games' },
  { to: '/squads', icon: '🤝', label: 'Squad Up (LFG)' },
  { to: '/communities', icon: '👥', label: 'Community' },
  { to: '/creators', icon: '⭐', label: 'Creators' },
  { to: '/achievements', icon: '🏆', label: 'Achievements' },
];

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
