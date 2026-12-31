/**
 * GameRIN seed script.
 *
 *   npm run seed              add/update games, communities and achievements
 *   npm run seed -- --demo    also create demo gamers, posts, likes, comments
 *   npm run seed:reset        wipe every collection first, then seed
 *
 * Seeding is idempotent: games are matched on slug and achievements on key, so
 * running it twice updates rather than duplicates.
 */
import mongoose from 'mongoose';
import slugify from 'slugify';

import env from '../config/env.js';
import connectDB from '../config/db.js';
import {
  Game,
  Community,
  CommunityMember,
  Achievement,
  UserAchievement,
  User,
  Post,
  Comment,
  Like,
  Follow,
  Notification,
  Squad,
  SquadMessage,
  Conversation,
  DirectMessage,
  Block,
  Mute,
  ModerationLog,
  Owner,
  OtpChallenge,
  OAuthExchange,
} from '../models/index.js';
import { games, platformCommunities, genreCommunities, gameCommunitySlugs, achievements } from './data.js';
import { seedDemoContent } from './demo.js';

const args = process.argv.slice(2);
const shouldReset = args.includes('--reset');
const withDemo = args.includes('--demo');

function slugOf(text) {
  return slugify(text, { lower: true, strict: true });
}

async function reset() {
  console.log('  Wiping collections...');
  await Promise.all([
    Game.deleteMany({}),
    Community.deleteMany({}),
    CommunityMember.deleteMany({}),
    Achievement.deleteMany({}),
    UserAchievement.deleteMany({}),
    User.deleteMany({}),
    Post.deleteMany({}),
    Comment.deleteMany({}),
    Like.deleteMany({}),
    Follow.deleteMany({}),
    Notification.deleteMany({}),
    Squad.deleteMany({}),
    SquadMessage.deleteMany({}),
    Conversation.deleteMany({}),
    DirectMessage.deleteMany({}),
    Block.deleteMany({}),
    Mute.deleteMany({}),
    ModerationLog.deleteMany({}),
    OtpChallenge.deleteMany({}),
    OAuthExchange.deleteMany({}),
  ]);
}

async function seedOwner() {
  const existingCount = await Owner.countDocuments();
  if (existingCount > 0) {
    console.log(`  Owner: ${existingCount} existing (kept unchanged)`);
    return;
  }

  const username = process.env.OWNER_USERNAME?.trim();
  const password = process.env.OWNER_PASSWORD;
  if (!username || !password) {
    console.log('  Owner: none (set OWNER_USERNAME and OWNER_PASSWORD in backend/.env to seed)');
    return;
  }

  await Owner.create({
    username,
    displayName: 'Platform Owner',
    password,
    role: 'owner',
  });
  console.log(`  Owner: created default owner "${username}"`);
}

async function seedGames() {
  let created = 0;
  let updated = 0;

  for (const game of games) {
    const slug = slugOf(game.title);
    const existing = await Game.findOne({ slug });
    const payload = {
      ...game,
      slug,
      releaseDate: game.releaseDate ? new Date(game.releaseDate) : null,
    };

    if (existing) {
      // Don't clobber live counters with seed defaults.
      const { counts, trendingScore, ...safe } = payload;
      Object.assign(existing, safe);
      await existing.save();
      updated += 1;
    } else {
      await Game.create(payload);
      created += 1;
    }
  }

  console.log(`  Games: ${created} created, ${updated} updated`);
}

async function seedAchievements() {
  let created = 0;
  let updated = 0;

  for (const achievement of achievements) {
    const existing = await Achievement.findOne({ key: achievement.key });
    if (existing) {
      Object.assign(existing, achievement);
      await existing.save();
      updated += 1;
    } else {
      await Achievement.create(achievement);
      created += 1;
    }
  }

  console.log(`  Achievements: ${created} created, ${updated} updated`);
}

async function seedCommunities() {
  let created = 0;

  const upsert = async (payload) => {
    const slug = slugOf(payload.name);
    const existing = await Community.findOne({ slug });
    if (existing) {
      const { counts, ...safe } = payload;
      Object.assign(existing, safe);
      await existing.save();
      return false;
    }
    await Community.create({ ...payload, slug, isOfficial: true });
    return true;
  };

  for (const community of platformCommunities) {
    if (await upsert({ ...community, type: 'platform' })) created += 1;
  }
  for (const community of genreCommunities) {
    if (await upsert({ ...community, type: 'genre' })) created += 1;
  }

  // One community per marquee game, linked back to the game document.
  for (const slug of gameCommunitySlugs) {
    const game = await Game.findOne({ slug });
    if (!game) {
      console.warn(`  ! No game found for community slug "${slug}" - skipped`);
      continue;
    }
    const made = await upsert({
      name: game.title,
      type: 'game',
      game: game._id,
      emoji: '🎮',
      description: `Everything ${game.shortName || game.title}: clips, screenshots, builds, questions and squad-ups.`,
    });
    if (made) created += 1;
  }

  // Keep each game's community counter in step with reality.
  const gameCommunityCounts = await Community.aggregate([
    { $match: { type: 'game', game: { $ne: null } } },
    { $group: { _id: '$game', total: { $sum: 1 } } },
  ]);
  await Promise.all(
    gameCommunityCounts.map((row) =>
      Game.findByIdAndUpdate(row._id, { $set: { 'counts.communities': row.total } })
    )
  );

  const total = await Community.countDocuments();
  console.log(`  Communities: ${created} created, ${total} total`);
}

async function run() {
  console.log('\n=== GameRIN seed ===');
  console.log(`  Target: ${env.mongoUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await connectDB();

  if (shouldReset) await reset();

  await seedOwner();
  await seedGames();
  await seedAchievements();
  await seedCommunities();

  if (withDemo) {
    await seedDemoContent();
  } else {
    console.log('  (run with --demo to also create demo gamers and posts)');
  }

  console.log('=== Done ===\n');
  await mongoose.connection.close();
  process.exit(0);
}

run().catch(async (err) => {
  console.error('\n[GameRIN] Seed failed:', err);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
