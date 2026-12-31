/**
 * Demo content so the app has something to show immediately after setup.
 * Run with:  npm run seed -- --demo
 *
 * Every demo account uses the password below. This is development-only data -
 * never run --demo against a production database.
 */
import {
  User,
  Game,
  Community,
  CommunityMember,
  Post,
  Comment,
  Like,
  Follow,
  Squad,
} from '../models/index.js';
import { generateUniqueGamerId } from '../utils/gamerId.js';
import { extractTags } from '../utils/text.js';
import { syncAchievements } from '../services/progressionService.js';
import { recountAll } from './recount.js';

export const DEMO_PASSWORD = 'GameRIN123';

const demoUsers = [
  {
    username: 'suyogplays',
    displayName: 'Suyog',
    email: 'suyog@gamerin.dev',
    bio: 'Open world completionist. Currently ruining my sleep schedule in the Lands Between.',
    platforms: ['PC', 'PlayStation', 'Mobile'],
    genres: ['Open World', 'RPG', 'FPS'],
    accent: 'violet',
    isCreator: true,
    favorites: ['grand-theft-auto-v', 'red-dead-redemption-2', 'minecraft', 'valorant', 'elden-ring'],
    playing: { slug: 'red-dead-redemption-2', platform: 'PC', note: 'Chapter 4, avoiding the main story' },
  },
  {
    username: 'aimlab_riya',
    displayName: 'Riya',
    email: 'riya@gamerin.dev',
    bio: 'Valorant Immortal. Jett main, sorry. Clips daily.',
    platforms: ['PC'],
    genres: ['FPS', 'Strategy'],
    accent: 'rose',
    isCreator: true,
    favorites: ['valorant', 'counter-strike-2', 'apex-legends'],
    playing: { slug: 'valorant', platform: 'PC', note: 'Ranked grind to Radiant' },
  },
  {
    username: 'bgmi_arjun',
    displayName: 'Arjun',
    email: 'arjun@gamerin.dev',
    bio: 'BGMI squad leader. Erangel only. 90 FPS or nothing.',
    platforms: ['Mobile'],
    genres: ['Battle Royale', 'FPS'],
    accent: 'amber',
    favorites: ['battlegrounds-mobile-india', 'free-fire', 'fortnite'],
    playing: { slug: 'battlegrounds-mobile-india', platform: 'Mobile', note: 'Conqueror push' },
  },
  {
    username: 'trophyhunter_meera',
    displayName: 'Meera',
    email: 'meera@gamerin.dev',
    bio: 'PS5 platinum collector. 78 platinums and counting. Ask me about the hard ones.',
    platforms: ['PlayStation'],
    genres: ['Adventure', 'RPG', 'Horror'],
    accent: 'cyan',
    favorites: ['god-of-war-ragnarok', 'resident-evil-4-remake', 'elden-ring', 'cyberpunk-2077'],
    playing: { slug: 'god-of-war-ragnarok', platform: 'PlayStation', note: 'Give Me God of War run' },
  },
  {
    username: 'blockbuilder_kabir',
    displayName: 'Kabir',
    email: 'kabir@gamerin.dev',
    bio: 'Redstone engineer. I build things that should not work.',
    platforms: ['PC', 'Nintendo'],
    genres: ['Sandbox', 'Simulation'],
    accent: 'emerald',
    isCreator: true,
    favorites: ['minecraft', 'rocket-league', 'the-legend-of-zelda-tears-of-the-kingdom', 'among-us'],
    playing: { slug: 'minecraft', platform: 'PC', note: 'Season 3 SMP, day 412' },
  },
  {
    username: 'apex_dev',
    displayName: 'Dev',
    email: 'dev@gamerin.dev',
    bio: 'Controller on PC, and I will not be taking questions. Racing sim rig enthusiast.',
    platforms: ['PC', 'Xbox'],
    genres: ['Racing', 'Battle Royale'],
    accent: 'orange',
    favorites: ['forza-horizon-5', 'apex-legends', 'ea-sports-fc-25', 'call-of-duty-warzone'],
    playing: { slug: 'forza-horizon-5', platform: 'Xbox', note: 'Hunting S2 drift zones' },
  },
];

/**
 * Posts reference their author and game by index/slug so the seeder can wire
 * them up after the users exist. `daysAgo` spreads them across the timeline so
 * the feed and "trending this week" queries have something realistic to sort.
 */
const demoPosts = [
  {
    author: 'suyogplays',
    game: 'red-dead-redemption-2',
    platform: 'PC',
    daysAgo: 0.2,
    content:
      'Six years later and this is still the best looking game I own. Spent 40 minutes photographing a sunrise instead of doing the mission. #rdr2 #photomode',
  },
  {
    author: 'aimlab_riya',
    game: 'valorant',
    platform: 'PC',
    daysAgo: 0.4,
    kind: 'post',
    content:
      '1v3 retake on Ascent, no utility left, 12 HP. Held the corner and it worked. Sometimes the dumb play is the right play. #valorant #clutch',
  },
  {
    author: 'bgmi_arjun',
    game: 'battlegrounds-mobile-india',
    platform: 'Mobile',
    daysAgo: 0.7,
    content:
      'Conqueror in 11 days this season. Squad discipline over individual frags every single time. Drop Pochinki, rotate early, never fight the third party. #bgmi',
  },
  {
    author: 'trophyhunter_meera',
    game: 'god-of-war-ragnarok',
    platform: 'PlayStation',
    daysAgo: 1.1,
    content:
      'Platinum number 78. Give Me God of War difficulty on the Berserker fights nearly ended me. If you are attempting this, upgrade the Blades first, not the Axe.',
  },
  {
    author: 'blockbuilder_kabir',
    game: 'minecraft',
    platform: 'PC',
    daysAgo: 1.4,
    content:
      'Finished a fully automatic sorting system across 14 chests. Took nine hours. Saves me maybe four minutes a session. Worth it. #minecraft #redstone',
  },
  {
    author: 'suyogplays',
    game: 'elden-ring',
    platform: 'PC',
    daysAgo: 1.8,
    content:
      'Malenia. Attempt 94. I have started to respect her. Waterfowl Dance is still the single most unfair thing FromSoftware has ever made. #eldenring',
  },
  {
    author: 'apex_dev',
    game: 'forza-horizon-5',
    platform: 'Xbox',
    daysAgo: 2.2,
    content:
      'Hot take: Forza Horizon is the best game to hand to someone who says they hate racing games. Nobody has ever put down the controller after the intro.',
  },
  {
    author: 'aimlab_riya',
    game: 'counter-strike-2',
    platform: 'PC',
    daysAgo: 2.6,
    content:
      'Coming back to CS2 after a year of Valorant is humbling. No abilities means no excuses. Spray control is genuinely a different sport.',
  },
  {
    author: 'trophyhunter_meera',
    game: 'resident-evil-4-remake',
    platform: 'PlayStation',
    daysAgo: 3.1,
    content:
      'Professional difficulty, knife-only for the Krauser fight. The remake respects you enough to make parries matter. Best remake of the last decade. #re4',
  },
  {
    author: 'bgmi_arjun',
    game: 'free-fire',
    platform: 'Mobile',
    daysAgo: 3.5,
    content:
      'Free Fire rounds are ten minutes and BGMI rounds are thirty. Some days the shorter game is the better game. Anyone else switching between both?',
  },
  {
    author: 'blockbuilder_kabir',
    game: 'the-legend-of-zelda-tears-of-the-kingdom',
    platform: 'Nintendo',
    daysAgo: 4.2,
    content:
      'Built a working flying machine out of two fans and a steering stick, then immediately flew it into a mountain. Ultrahand is the best mechanic Nintendo has shipped.',
  },
  {
    author: 'suyogplays',
    game: 'grand-theft-auto-v',
    platform: 'PC',
    daysAgo: 5.0,
    content:
      'Reinstalled GTA V for the ninth time. Did not touch a single mission. Drove around Los Santos listening to the radio for two hours. As intended. #gtav',
  },
  {
    author: 'apex_dev',
    game: 'apex-legends',
    platform: 'PC',
    daysAgo: 5.6,
    content:
      'The ping system in Apex is the best quality-of-life feature in multiplayer gaming and every game since should have copied it properly.',
  },
  {
    author: 'aimlab_riya',
    game: 'valorant',
    platform: 'PC',
    daysAgo: 6.3,
    content:
      'Crosshair placement beats reaction time. If you are hardstuck, stop practising flicks and start pre-aiming common angles. Fixed my aim more than any aim trainer.',
  },
  {
    author: 'trophyhunter_meera',
    game: 'cyberpunk-2077',
    platform: 'PlayStation',
    daysAgo: 7.5,
    content:
      'Phantom Liberty turned Cyberpunk into the game it was sold as. Night City finally feels like it reacts to you. Late, but they got there. #cyberpunk',
  },
  {
    author: 'blockbuilder_kabir',
    game: 'rocket-league',
    platform: 'PC',
    daysAgo: 8.1,
    content:
      'Seven years in Rocket League and I am still Diamond. At this point it is not a rank, it is a personality trait.',
  },
];

// Real screenshots and clips for the demo posts, indexed 1:1 with demoPosts.
// Built-in H.264/AAC MP4 sample clips in multiple aspect ratios (16:9, 9:16
// portrait reel, 1:1 square) live under /uploads/samples so clips always stream
// cleanly offline or behind firewalls without broken third-party links.
const HEADER = (appid) => `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`;
const SAMPLE_CLIP = (name, w = 1280, h = 720) => ({
  url: `/uploads/samples/${name}`,
  width: w,
  height: h,
  duration: 12,
});

const demoPostMedia = [
  { image: HEADER(1174180) },                                                            // 0  RDR2
  { clip: SAMPLE_CLIP('valorant-retake-16x9.mp4', 1280, 720) },                          // 1  Valorant clutch (16:9 landscape)
  {},                                                                                    // 2  BGMI (cover)
  { image: HEADER(2322010) },                                                           // 3  God of War Ragnarok
  {},                                                                                    // 4  Minecraft (cover)
  { clip: SAMPLE_CLIP('eldenring-boss-9x16.mp4', 720, 1280), poster: HEADER(1245620) },  // 5  Elden Ring boss (9:16 reel)
  { image: HEADER(1551360) },                                                           // 6  Forza Horizon 5
  { image: HEADER(730) },                                                               // 7  Counter-Strike 2
  { image: HEADER(2050650) },                                                           // 8  Resident Evil 4
  {},                                                                                    // 9  Free Fire (cover)
  { clip: SAMPLE_CLIP('zelda-ultrahand-1x1.mp4', 720, 720) },                           // 10 Zelda flying machine (1:1 square)
  { image: HEADER(271590) },                                                            // 11 GTA V
  { image: HEADER(1172470) },                                                           // 12 Apex Legends
  {},                                                                                    // 13 Valorant (cover)
  { image: HEADER(1091500) },                                                           // 14 Cyberpunk 2077
  { image: HEADER(252950) },                                                            // 15 Rocket League
];

const demoComments = [
  { on: 0, by: 'trophyhunter_meera', text: 'The photo mode in this game has cost me more hours than the actual story. No regrets.' },
  { on: 0, by: 'blockbuilder_kabir', text: 'Which chapter are you on? The Guarma section is the only part I skip on replays.' },
  { on: 1, by: 'apex_dev', text: 'The dumb play works because nobody expects it. Textbook.' },
  { on: 1, by: 'bgmi_arjun', text: 'Jett main detected. Still, respect for holding the angle.' },
  { on: 2, by: 'aimlab_riya', text: '11 days is quick. Rotating early is genuinely the whole game at that rank.' },
  { on: 3, by: 'suyogplays', text: '78 platinums is a serious number. What was the worst one?' },
  { on: 4, by: 'suyogplays', text: 'Nine hours for four minutes saved is the most Minecraft sentence ever written.' },
  { on: 5, by: 'aimlab_riya', text: 'Waterfowl is dodgeable but the timing window is criminal. Roll into her, not away.' },
  { on: 5, by: 'trophyhunter_meera', text: 'Attempt 94 is nothing. I was at 140 before it clicked.' },
  { on: 6, by: 'blockbuilder_kabir', text: 'Completely agree. It is the only racing game my sister will play.' },
  { on: 8, by: 'apex_dev', text: 'Knife-only Krauser is a flex and you know it.' },
  { on: 11, by: 'apex_dev', text: 'The radio stations are the real main character.' },
  { on: 13, by: 'suyogplays', text: 'This is the advice I needed two years ago.' },
];

/** Who follows whom - a plausible graph rather than everyone following everyone. */
const demoFollows = [
  ['aimlab_riya', 'suyogplays'],
  ['bgmi_arjun', 'suyogplays'],
  ['trophyhunter_meera', 'suyogplays'],
  ['blockbuilder_kabir', 'suyogplays'],
  ['apex_dev', 'suyogplays'],
  ['suyogplays', 'aimlab_riya'],
  ['suyogplays', 'blockbuilder_kabir'],
  ['suyogplays', 'trophyhunter_meera'],
  ['bgmi_arjun', 'aimlab_riya'],
  ['apex_dev', 'aimlab_riya'],
  ['trophyhunter_meera', 'aimlab_riya'],
  ['blockbuilder_kabir', 'aimlab_riya'],
  ['aimlab_riya', 'apex_dev'],
  ['suyogplays', 'apex_dev'],
  ['bgmi_arjun', 'blockbuilder_kabir'],
  ['trophyhunter_meera', 'blockbuilder_kabir'],
  ['apex_dev', 'bgmi_arjun'],
  ['aimlab_riya', 'bgmi_arjun'],
  ['blockbuilder_kabir', 'trophyhunter_meera'],
  ['apex_dev', 'trophyhunter_meera'],
];

/** Which communities each demo user joins, by community slug. */
const demoMemberships = {
  suyogplays: ['pc-gaming', 'playstation', 'open-world', 'rpg', 'red-dead-redemption-2', 'elden-ring', 'grand-theft-auto-v'],
  aimlab_riya: ['pc-gaming', 'fps', 'valorant', 'counter-strike-2', 'apex-legends'],
  bgmi_arjun: ['mobile-gaming', 'fps', 'battlegrounds-mobile-india', 'free-fire', 'fortnite'],
  trophyhunter_meera: ['playstation', 'horror', 'rpg', 'elden-ring'],
  blockbuilder_kabir: ['pc-gaming', 'nintendo', 'simulation', 'minecraft'],
  apex_dev: ['pc-gaming', 'xbox', 'racing', 'apex-legends', 'fortnite'],
};

function daysAgoDate(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export async function seedDemoContent({ log = console.log } = {}) {
  log('  Creating demo gamers...');

  const gameDocs = await Game.find({}).select('_id slug cover').lean();
  const gamesBySlug = new Map(gameDocs.map((g) => [g.slug, g._id]));
  const coverBySlug = new Map(gameDocs.map((g) => [g.slug, g.cover]));
  const communitiesBySlug = new Map(
    (await Community.find({}).select('_id slug').lean()).map((c) => [c.slug, c._id])
  );

  // --- Users ---------------------------------------------------------------
  const userByUsername = new Map();
  for (const spec of demoUsers) {
    let user = await User.findOne({ username: spec.username });
    if (!user) {
      user = new User({
        username: spec.username,
        email: spec.email,
        password: DEMO_PASSWORD,
        displayName: spec.displayName,
        gamerId: await generateUniqueGamerId(User, spec.username),
      });
    }

    user.bio = spec.bio;
    user.platforms = spec.platforms;
    user.genres = spec.genres;
    user.accent = spec.accent;
    user.isCreator = Boolean(spec.isCreator);
    user.role = 'user';
    user.favoriteGames = (spec.favorites || [])
      .map((slug) => gamesBySlug.get(slug))
      .filter(Boolean);

    const playingId = spec.playing ? gamesBySlug.get(spec.playing.slug) : null;
    user.currentlyPlaying = playingId
      ? {
          game: playingId,
          platform: spec.playing.platform,
          note: spec.playing.note,
          since: daysAgoDate(3),
        }
      : { game: null, note: '', since: null };

    await user.save();
    userByUsername.set(spec.username, user);
  }
  log(`    ${userByUsername.size} gamers ready (password: ${DEMO_PASSWORD})`);

  // --- Follows -------------------------------------------------------------
  let followCount = 0;
  for (const [from, to] of demoFollows) {
    const follower = userByUsername.get(from);
    const following = userByUsername.get(to);
    if (!follower || !following) continue;
    try {
      await Follow.create({ follower: follower._id, following: following._id });
      followCount += 1;
    } catch (err) {
      if (err.code !== 11000) throw err; // already following - fine
    }
  }
  log(`    ${followCount} follow relationships`);

  // --- Community memberships ----------------------------------------------
  let joinCount = 0;
  for (const [username, slugs] of Object.entries(demoMemberships)) {
    const user = userByUsername.get(username);
    if (!user) continue;
    for (const slug of slugs) {
      const communityId = communitiesBySlug.get(slug);
      if (!communityId) continue;
      try {
        await CommunityMember.create({ community: communityId, user: user._id });
        joinCount += 1;
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
    }
  }
  log(`    ${joinCount} community memberships`);

  // --- Posts ---------------------------------------------------------------
  const createdPosts = [];
  for (let i = 0; i < demoPosts.length; i += 1) {
    const spec = demoPosts[i];
    const author = userByUsername.get(spec.author);
    if (!author) continue;

    // Build the post's media from the parallel demoPostMedia table. Video posts
    // become clips; image posts fall back to the game's cover art when no
    // explicit screenshot is given.
    const m = demoPostMedia[i] || {};
    const cover = coverBySlug.get(spec.game) || '';
    let media = [];
    if (m.clip) {
      media = [{
        url: m.clip.url,
        type: 'video',
        thumbnail: m.poster || cover || '',
        width: m.clip.width || 0,
        height: m.clip.height || 0,
        duration: m.clip.duration || 12,
      }];
    } else {
      const img = m.image || cover;
      if (img) media = [{ url: img, type: 'image' }];
    }
    const kind = m.clip ? 'clip' : spec.kind || 'post';

    const createdAt = daysAgoDate(spec.daysAgo);
    const existing = await Post.findOne({ author: author._id, content: spec.content });
    if (existing) {
      // Backfill media (or upgrade retired third-party sample URLs) cleanly.
      const hasStaleSample = existing.media?.some((x) =>
        String(x.url || '').includes('commondatastorage.googleapis.com')
      );
      if (media.length && (!existing.media || existing.media.length === 0 || hasStaleSample)) {
        existing.media = media;
        existing.kind = kind;
        await existing.save();
      }
      createdPosts.push(existing);
      continue;
    }

    const post = await Post.create({
      author: author._id,
      content: spec.content,
      kind,
      media,
      game: gamesBySlug.get(spec.game) || null,
      platform: spec.platform,
      tags: extractTags(spec.content),
      visibility: 'public',
      createdAt,
      updatedAt: createdAt,
    });
    createdPosts.push(post);
  }
  log(`    ${createdPosts.length} posts`);

  // --- Comments ------------------------------------------------------------
  let commentCount = 0;
  for (const spec of demoComments) {
    const post = createdPosts[spec.on];
    const author = userByUsername.get(spec.by);
    if (!post || !author) continue;

    const existing = await Comment.findOne({ post: post._id, author: author._id, content: spec.text });
    if (existing) continue;

    await Comment.create({
      post: post._id,
      author: author._id,
      content: spec.text,
      createdAt: new Date(new Date(post.createdAt).getTime() + 45 * 60 * 1000),
    });
    commentCount += 1;
  }
  log(`    ${commentCount} comments`);

  // --- Likes ---------------------------------------------------------------
  // Deterministic rather than random, so re-running the seed gives the same
  // numbers and "trending" stays stable while you develop against it.
  const allUsers = [...userByUsername.values()];
  let likeCount = 0;
  for (let p = 0; p < createdPosts.length; p += 1) {
    const post = createdPosts[p];
    for (let u = 0; u < allUsers.length; u += 1) {
      const liker = allUsers[u];
      if (String(liker._id) === String(post.author)) continue;
      // Older posts accumulate more likes; the pattern below just spreads them.
      if ((p + u * 3) % 4 === 0 || (p * 2 + u) % 5 === 0) {
        try {
          await Like.create({ user: liker._id, targetType: 'Post', target: post._id });
          likeCount += 1;
        } catch (err) {
          if (err.code !== 11000) throw err;
        }
      }
    }
  }
  log(`    ${likeCount} likes`);

  // --- Fix up every counter, then award achievements ----------------------
  log('  Recounting denormalised counters...');
  await recountAll({ log: () => {} });

  log('  Awarding achievements...');
  let unlockedTotal = 0;
  for (const user of allUsers) {
    // Two passes: reputation earned from the first pass can unlock milestones.
    const first = await syncAchievements(user._id);
    const second = await syncAchievements(user._id);
    unlockedTotal += first.length + second.length;
  }
  log(`    ${unlockedTotal} achievements unlocked across demo accounts`);

  // --- Squad Up (LFG) lobbies ---------------------------------------------
  const demoSquadSpecs = [
    {
      creator: 'aimlab_riya',
      game: 'valorant',
      platform: 'PC',
      description: 'Ascendant/Immortal 5-stack for ranked push tonight. Comms + good vibes.',
      micRequired: true,
      maxPlayers: 5,
      visibility: 'public',
      players: ['aimlab_riya', 'suyogplays'],
      invited: ['apex_dev', 'bgmi_arjun'],
    },
    {
      creator: 'suyogplays',
      game: 'elden-ring',
      platform: 'PC',
      description: 'Co-op Malenia & Haligtree run with friends — drop a summon sign!',
      micRequired: true,
      maxPlayers: 3,
      visibility: 'friends',
      players: ['suyogplays'],
      invited: ['trophyhunter_meera', 'blockbuilder_kabir'],
    },
    {
      creator: 'bgmi_arjun',
      game: 'battlegrounds-mobile-india',
      platform: 'Mobile',
      description: 'Erangel Conqueror push — need 1 aggressive assaulter and 1 support.',
      micRequired: true,
      maxPlayers: 4,
      visibility: 'followers',
      players: ['bgmi_arjun', 'apex_dev'],
      invited: ['aimlab_riya'],
    },
    {
      creator: 'blockbuilder_kabir',
      game: 'minecraft',
      platform: 'PC',
      description: 'Season 3 SMP mega-base build & Ender Dragon rematch. All builders welcome!',
      micRequired: false,
      maxPlayers: 6,
      visibility: 'public',
      players: ['blockbuilder_kabir', 'trophyhunter_meera'],
      invited: ['suyogplays'],
    },
  ];

  let squadCount = 0;
  for (const spec of demoSquadSpecs) {
    const creator = userByUsername.get(spec.creator);
    const gameId = gamesBySlug.get(spec.game);
    if (!creator || !gameId) continue;

    const existing = await Squad.findOne({ creator: creator._id, game: gameId, description: spec.description });
    if (existing) continue;

    const currentPlayers = spec.players
      .map((u) => userByUsername.get(u)?._id)
      .filter(Boolean);
    const invitedUsers = spec.invited
      .map((u) => userByUsername.get(u)?._id)
      .filter(Boolean);

    await Squad.create({
      creator: creator._id,
      game: gameId,
      platform: spec.platform,
      description: spec.description,
      micRequired: spec.micRequired,
      maxPlayers: spec.maxPlayers,
      visibility: spec.visibility,
      currentPlayers: currentPlayers.length ? currentPlayers : [creator._id],
      invitedUsers,
      status: currentPlayers.length >= spec.maxPlayers ? 'full' : 'open',
    });
    squadCount += 1;
  }
  log(`    ${squadCount} open LFG squads`);

  log('');
  log('  Demo sign-in:');
  log(`    username: suyogplays    password: ${DEMO_PASSWORD}`);
  log(`    (every demo account uses the same password)`);
}

export default seedDemoContent;
