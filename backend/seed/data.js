/**
 * Seed data for GameRIN.
 * Games and communities cover the titles and groupings named in the product
 * plan; achievements are the badge catalogue the progression engine reads.
 */

// Cover art is loaded by the browser at render time (not bundled). Steam
// titles use Steam's official portrait "library capsule" CDN (600x900, a 2:3
// fit for the card). Non-Steam titles use Wikipedia's stable Special:FilePath
// poster URLs. Any URL that fails to load falls back to a gradient + title in
// <GameCover>, so a moved/renamed asset never shows a broken image.
const STEAM = (id) => `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/library_600x900.jpg`;
const WIKI = (file) => `https://en.wikipedia.org/wiki/Special:FilePath/${file}`;

export const games = [
  {
    title: 'Grand Theft Auto V',
    shortName: 'GTA V',
    cover: STEAM(271590),
    developer: 'Rockstar North',
    publisher: 'Rockstar Games',
    releaseDate: '2013-09-17',
    platforms: ['PC', 'PlayStation', 'Xbox'],
    genres: ['Open World', 'Adventure'],
    description:
      'Los Santos, three criminals, and one of the most played open worlds ever made. Still the default answer to "what should we play tonight?".',
    isFeatured: true,
  },
  {
    title: 'Red Dead Redemption 2',
    shortName: 'RDR2',
    cover: STEAM(1174180),
    developer: 'Rockstar Studios',
    publisher: 'Rockstar Games',
    releaseDate: '2018-10-26',
    platforms: ['PC', 'PlayStation', 'Xbox'],
    genres: ['Open World', 'Adventure'],
    description:
      'Arthur Morgan and the Van der Linde gang in the dying days of the American frontier. The photo mode alone earns its place here.',
    isFeatured: true,
  },
  {
    title: 'Minecraft',
    shortName: 'Minecraft',
    cover: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co49x5.jpg',
    developer: 'Mojang Studios',
    publisher: 'Xbox Game Studios',
    releaseDate: '2011-11-18',
    platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'],
    genres: ['Sandbox', 'Survival', 'Simulation'],
    description:
      'Blocks, creepers, and whatever you can imagine. The only game in the catalogue that runs on every platform GameRIN supports.',
    isFeatured: true,
  },
  {
    title: 'Valorant',
    shortName: 'Valorant',
    cover: WIKI('Valorant_cover.jpg'),
    developer: 'Riot Games',
    publisher: 'Riot Games',
    releaseDate: '2020-06-02',
    platforms: ['PC'],
    genres: ['FPS', 'Strategy'],
    description: 'Tactical 5v5 shooting with agent abilities. Spike planted, clutch incoming.',
    isFeatured: true,
  },
  {
    title: 'Elden Ring',
    shortName: 'Elden Ring',
    cover: STEAM(1245620),
    developer: 'FromSoftware',
    publisher: 'Bandai Namco',
    releaseDate: '2022-02-25',
    platforms: ['PC', 'PlayStation', 'Xbox'],
    genres: ['RPG', 'Open World'],
    description: 'The Lands Between will kill you repeatedly, and you will thank it for the lesson.',
    isFeatured: true,
  },
  {
    title: 'Battlegrounds Mobile India',
    shortName: 'BGMI',
    cover: 'https://wallpapers.com/images/hd/bgmi-game-poster-53iv6fl796p3l763.jpg',
    developer: 'Krafton',
    publisher: 'Krafton',
    releaseDate: '2021-07-02',
    platforms: ['Mobile'],
    genres: ['Battle Royale', 'FPS'],
    description: "India's battle royale phenomenon. Erangel drops, Miramar arguments, endless squad chat.",
    isFeatured: true,
  },
  {
    title: 'Free Fire',
    shortName: 'Free Fire',
    cover: 'https://wallpapercave.com/wp/wp9175481.jpg',
    developer: 'Garena',
    publisher: 'Garena',
    releaseDate: '2017-12-04',
    platforms: ['Mobile'],
    genres: ['Battle Royale', 'FPS'],
    description:
      'Fast ten-minute battle royale rounds built for phones that were never meant to run battle royales.',
  },
  {
    title: 'Fortnite',
    shortName: 'Fortnite',
    cover: 'https://cdn1.epicgames.com/offer/fn/25BR_S25_EGS_Launcher_Blade_1200x1600_1200x1600-b6ab21fcd36c1a01726a957b42551a37',
    developer: 'Epic Games',
    publisher: 'Epic Games',
    releaseDate: '2017-07-25',
    platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'],
    genres: ['Battle Royale', 'Sandbox'],
    description: 'Build, box up, and win. Or die to a bush in the first minute.',
    isFeatured: true,
  },
  {
    title: 'Counter-Strike 2',
    shortName: 'CS2',
    cover: STEAM(730),
    developer: 'Valve',
    publisher: 'Valve',
    releaseDate: '2023-09-27',
    platforms: ['PC'],
    genres: ['FPS', 'Strategy'],
    description: 'Dust II, rifles, and twenty-five years of collective muscle memory.',
  },
  {
    title: 'Apex Legends',
    shortName: 'Apex',
    cover: STEAM(1172470),
    developer: 'Respawn Entertainment',
    publisher: 'Electronic Arts',
    releaseDate: '2019-02-04',
    platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'],
    genres: ['Battle Royale', 'FPS'],
    description: 'Movement-heavy hero battle royale. Its ping system changed multiplayer for good.',
  },
  {
    title: 'Call of Duty: Warzone',
    shortName: 'Warzone',
    cover: STEAM(1962663),
    developer: 'Infinity Ward',
    publisher: 'Activision',
    releaseDate: '2020-03-10',
    platforms: ['PC', 'PlayStation', 'Xbox'],
    genres: ['Battle Royale', 'FPS'],
    description: 'Gulag duels and enormous lobbies.',
  },
  {
    title: 'Genshin Impact',
    shortName: 'Genshin',
    cover: 'https://cdn1.epicgames.com/salesEvent/salesEvent/EGS_GenshinImpact_miHoYoLimited_S2_1200x1600-c12cdcc2cac330df2185aa58c508e820',
    developer: 'HoYoverse',
    publisher: 'HoYoverse',
    releaseDate: '2020-09-28',
    platforms: ['PC', 'PlayStation', 'Mobile'],
    genres: ['RPG', 'Open World', 'Adventure'],
    description: 'Teyvat, elemental combos, and a gacha that knows exactly what it is doing.',
  },
  {
    title: 'God of War Ragnarok',
    shortName: 'GoW Ragnarok',
    cover: STEAM(2322010),
    developer: 'Santa Monica Studio',
    publisher: 'Sony Interactive Entertainment',
    releaseDate: '2022-11-09',
    platforms: ['PC', 'PlayStation'],
    genres: ['Adventure', 'RPG'],
    description: 'Kratos, Atreus, and the end of the Norse world.',
  },
  {
    title: 'The Legend of Zelda: Tears of the Kingdom',
    shortName: 'Zelda TOTK',
    cover: WIKI('The_Legend_of_Zelda_Tears_of_the_Kingdom_cover.jpg'),
    developer: 'Nintendo EPD',
    publisher: 'Nintendo',
    releaseDate: '2023-05-12',
    platforms: ['Nintendo'],
    genres: ['Open World', 'Adventure'],
    description: 'Hyrule rebuilt in the sky, with physics you can happily abuse for hours.',
  },
  {
    title: 'Forza Horizon 5',
    shortName: 'FH5',
    cover: STEAM(1551360),
    developer: 'Playground Games',
    publisher: 'Xbox Game Studios',
    releaseDate: '2021-11-09',
    platforms: ['PC', 'Xbox'],
    genres: ['Racing', 'Simulation'],
    description:
      'Mexico at 300kph. The best-looking racing game you can hand to someone who hates racing games.',
  },
  {
    title: 'EA Sports FC 25',
    shortName: 'FC 25',
    cover: STEAM(2669320),
    developer: 'EA Vancouver',
    publisher: 'Electronic Arts',
    releaseDate: '2024-09-27',
    platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'],
    genres: ['Sports', 'Simulation'],
    description: 'Ultimate Team, last-minute screamers, and controller-threatening defending.',
  },
  {
    title: 'Resident Evil 4 Remake',
    shortName: 'RE4',
    cover: STEAM(2050650),
    developer: 'Capcom',
    publisher: 'Capcom',
    releaseDate: '2023-03-24',
    platforms: ['PC', 'PlayStation', 'Xbox'],
    genres: ['Horror', 'Adventure'],
    description: 'Leon, a Spanish village, and a chainsaw that still makes people flinch.',
  },
  {
    title: 'Cyberpunk 2077',
    shortName: 'Cyberpunk',
    cover: STEAM(1091500),
    developer: 'CD Projekt Red',
    publisher: 'CD Projekt',
    releaseDate: '2020-12-10',
    platforms: ['PC', 'PlayStation', 'Xbox'],
    genres: ['RPG', 'Open World'],
    description: 'Night City after the redemption arc. Phantom Liberty made it the game it was pitched as.',
  },
  {
    title: 'Rocket League',
    shortName: 'Rocket League',
    cover: STEAM(252950),
    developer: 'Psyonix',
    publisher: 'Psyonix',
    releaseDate: '2015-07-07',
    platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'],
    genres: ['Sports', 'Racing'],
    description: 'Football with rocket cars, and one of the purest skill ceilings in gaming.',
  },
  {
    title: 'Among Us',
    shortName: 'Among Us',
    cover: STEAM(945360),
    developer: 'Innersloth',
    publisher: 'Innersloth',
    releaseDate: '2018-06-15',
    platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'],
    genres: ['Strategy', 'Simulation'],
    description: 'Friendship-ending deduction in space.',
  },
];

/** Platform communities from the product plan. */
export const platformCommunities = [
  {
    name: 'PC Gaming',
    platform: 'PC',
    emoji: '🖥️',
    description: 'Builds, benchmarks, mods and the eternal frame-rate chase.',
  },
  {
    name: 'PlayStation',
    platform: 'PlayStation',
    emoji: '🎮',
    description: 'PS5 exclusives, trophy hunting and DualSense appreciation.',
  },
  {
    name: 'Xbox',
    platform: 'Xbox',
    emoji: '🟢',
    description: 'Game Pass hauls, Series X talk and achievement points.',
  },
  {
    name: 'Mobile Gaming',
    platform: 'Mobile',
    emoji: '📱',
    description: 'BGMI, Free Fire, gacha pulls and thumb cramps.',
  },
  {
    name: 'Nintendo',
    platform: 'Nintendo',
    emoji: '🎯',
    description: 'Switch, first-party magic and couch multiplayer.',
  },
];

/** Genre communities from the product plan. */
export const genreCommunities = [
  { name: 'FPS', genre: 'FPS', emoji: '🔫', description: 'Aim, crosshair placement and clutch highlights.' },
  { name: 'Racing', genre: 'Racing', emoji: '🏎️', description: 'Sim rigs, wheel setups and perfect apexes.' },
  { name: 'RPG', genre: 'RPG', emoji: '⚔️', description: 'Builds, side quests and 200-hour save files.' },
  {
    name: 'Open World',
    genre: 'Open World',
    emoji: '🌎',
    description: 'Map markers, photo mode and getting distracted for six hours.',
  },
  {
    name: 'Horror',
    genre: 'Horror',
    emoji: '👻',
    description: 'Jump scares, terrible decisions and playing with the lights on.',
  },
  {
    name: 'Simulation',
    genre: 'Simulation',
    emoji: '🏗️',
    description: 'Factories, farms, flight decks and spreadsheets that are somehow fun.',
  },
];

/** Which games get their own community, by slug. */
export const gameCommunitySlugs = [
  'grand-theft-auto-v',
  'red-dead-redemption-2',
  'minecraft',
  'valorant',
  'elden-ring',
  'battlegrounds-mobile-india',
  'free-fire',
  'fortnite',
  'counter-strike-2',
  'apex-legends',
];

/**
 * The badge catalogue. `criteria.metric` must be one of the metrics
 * progressionService knows how to read, and `threshold` is the unlock point.
 */
export const achievements = [
  // --- Content ----------------------------------------------------------
  { key: 'first_post', title: 'First Words', description: 'Publish your first post on GameRIN.', emoji: '📝', category: 'content', rarity: 'common', reward: 25, criteria: { metric: 'posts', threshold: 1 }, order: 1 },
  { key: 'storyteller', title: 'Storyteller', description: 'Publish 10 posts.', emoji: '📖', category: 'content', rarity: 'common', reward: 50, criteria: { metric: 'posts', threshold: 10 }, order: 2 },
  { key: 'content_machine', title: 'Content Machine', description: 'Publish 50 posts.', emoji: '🏭', category: 'content', rarity: 'rare', reward: 150, criteria: { metric: 'posts', threshold: 50 }, order: 3 },
  { key: 'first_clip', title: 'Roll Tape', description: 'Share your first gameplay clip.', emoji: '🎥', category: 'content', rarity: 'common', reward: 40, criteria: { metric: 'clips', threshold: 1 }, order: 4 },
  { key: 'clip_creator', title: 'Clip Creator', description: 'Share 10 gameplay clips.', emoji: '🎬', category: 'content', rarity: 'rare', reward: 120, criteria: { metric: 'clips', threshold: 10 }, order: 5 },
  { key: 'highlight_reel', title: 'Highlight Reel', description: 'Share 50 gameplay clips.', emoji: '📽️', category: 'content', rarity: 'epic', reward: 300, criteria: { metric: 'clips', threshold: 50 }, order: 6 },

  // --- Social -----------------------------------------------------------
  { key: 'first_follower', title: 'Someone Noticed', description: 'Get your first follower.', emoji: '👋', category: 'social', rarity: 'common', reward: 25, criteria: { metric: 'followers', threshold: 1 }, order: 1 },
  { key: 'squad_forming', title: 'Squad Forming', description: 'Reach 10 followers.', emoji: '👥', category: 'social', rarity: 'common', reward: 50, criteria: { metric: 'followers', threshold: 10 }, order: 2 },
  { key: 'rising_star', title: 'Rising Star', description: 'Reach 100 followers.', emoji: '⭐', category: 'social', rarity: 'rare', reward: 200, criteria: { metric: 'followers', threshold: 100 }, order: 3 },
  { key: 'gaming_idol', title: 'Gaming Idol', description: 'Reach 1,000 followers.', emoji: '🌟', category: 'social', rarity: 'legendary', reward: 750, criteria: { metric: 'followers', threshold: 1000 }, order: 4 },
  { key: 'squad_builder', title: 'Squad Builder', description: 'Follow 10 other gamers.', emoji: '🤝', category: 'social', rarity: 'common', reward: 25, criteria: { metric: 'following', threshold: 10 }, order: 5 },
  { key: 'crowd_pleaser', title: 'Crowd Pleaser', description: 'Receive 50 likes across your posts.', emoji: '❤️', category: 'social', rarity: 'common', reward: 75, criteria: { metric: 'likesReceived', threshold: 50 }, order: 6 },
  { key: 'fan_favorite', title: 'Fan Favourite', description: 'Receive 500 likes across your posts.', emoji: '🔥', category: 'social', rarity: 'epic', reward: 350, criteria: { metric: 'likesReceived', threshold: 500 }, order: 7 },
  { key: 'conversationalist', title: 'Conversationalist', description: 'Write 25 comments.', emoji: '💬', category: 'social', rarity: 'common', reward: 50, criteria: { metric: 'commentsWritten', threshold: 25 }, order: 8 },

  // --- Community --------------------------------------------------------
  { key: 'community_member', title: 'Found Your People', description: 'Join your first community.', emoji: '🏠', category: 'community', rarity: 'common', reward: 25, criteria: { metric: 'communities', threshold: 1 }, order: 1 },
  { key: 'community_regular', title: 'Community Regular', description: 'Join 5 communities.', emoji: '🏘️', category: 'community', rarity: 'common', reward: 60, criteria: { metric: 'communities', threshold: 5 }, order: 2 },
  { key: 'community_pillar', title: 'Community Pillar', description: 'Join 15 communities.', emoji: '🏛️', category: 'community', rarity: 'rare', reward: 150, criteria: { metric: 'communities', threshold: 15 }, order: 3 },

  // --- Gaming identity --------------------------------------------------
  { key: 'library_started', title: 'Library Started', description: 'Add 5 games to your favourites.', emoji: '🎮', category: 'gaming', rarity: 'common', reward: 30, criteria: { metric: 'favoriteGames', threshold: 5 }, order: 1 },
  { key: 'game_collector', title: 'Collector', description: 'Add 15 games to your favourites.', emoji: '🗃️', category: 'gaming', rarity: 'rare', reward: 100, criteria: { metric: 'favoriteGames', threshold: 15 }, order: 2 },

  // --- Milestones -------------------------------------------------------
  // reward is 0 for these: awarding reputation for a reputation milestone
  // would be circular.
  { key: 'rep_100', title: 'Getting Known', description: 'Reach 100 reputation.', emoji: '🏅', category: 'milestone', rarity: 'common', reward: 0, criteria: { metric: 'reputation', threshold: 100 }, order: 1 },
  { key: 'rep_1000', title: 'Established', description: 'Reach 1,000 reputation.', emoji: '🎖️', category: 'milestone', rarity: 'rare', reward: 0, criteria: { metric: 'reputation', threshold: 1000 }, order: 2 },
  { key: 'rep_5000', title: 'Veteran', description: 'Reach 5,000 reputation.', emoji: '🥇', category: 'milestone', rarity: 'epic', reward: 0, criteria: { metric: 'reputation', threshold: 5000 }, order: 3 },
  { key: 'rep_10000', title: 'Legend of GameRIN', description: 'Reach 10,000 reputation.', emoji: '🏆', category: 'milestone', rarity: 'legendary', reward: 0, criteria: { metric: 'reputation', threshold: 10000 }, order: 4 },
];

export default {
  games,
  platformCommunities,
  genreCommunities,
  gameCommunitySlugs,
  achievements,
};
