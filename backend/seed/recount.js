/**
 * Recompute every denormalised counter from the source collections.
 *
 * GameRIN keeps counts on documents (user.counts.posts, post.counts.likes, ...)
 * so reading a feed doesn't cost a dozen count() queries. Those counters are
 * maintained incrementally at write time, which is fast but can drift if a
 * process dies mid-request or data is edited directly in the database.
 *
 * This is the repair tool for that:
 *   node seed/recount.js
 * It is also run at the end of demo seeding, so the demo data has honest numbers.
 */
import mongoose from 'mongoose';
import env from '../config/env.js';
import connectDB from '../config/db.js';
import {
  User,
  Post,
  Comment,
  Like,
  Follow,
  Community,
  CommunityMember,
  Game,
  UserAchievement,
} from '../models/index.js';

/** Build a Map of _id -> count from an aggregation that groups by some field. */
async function countMap(Model, pipeline) {
  const rows = await Model.aggregate(pipeline);
  return new Map(rows.map((r) => [String(r._id), r.total]));
}

export async function recountAll({ log = console.log } = {}) {
  // --- Post and comment like/comment counters -----------------------------
  const [postLikes, commentLikes, postComments, commentReplies] = await Promise.all([
    countMap(Like, [
      { $match: { targetType: 'Post' } },
      { $group: { _id: '$target', total: { $sum: 1 } } },
    ]),
    countMap(Like, [
      { $match: { targetType: 'Comment' } },
      { $group: { _id: '$target', total: { $sum: 1 } } },
    ]),
    countMap(Comment, [{ $group: { _id: '$post', total: { $sum: 1 } } }]),
    countMap(Comment, [
      { $match: { parent: { $ne: null } } },
      { $group: { _id: '$parent', total: { $sum: 1 } } },
    ]),
  ]);

  const posts = await Post.find({}).select('_id counts author kind game community').lean();
  const postOps = posts.map((p) => ({
    updateOne: {
      filter: { _id: p._id },
      update: {
        $set: {
          'counts.likes': postLikes.get(String(p._id)) || 0,
          'counts.comments': postComments.get(String(p._id)) || 0,
        },
      },
    },
  }));
  if (postOps.length) await Post.bulkWrite(postOps);

  const comments = await Comment.find({}).select('_id').lean();
  const commentOps = comments.map((c) => ({
    updateOne: {
      filter: { _id: c._id },
      update: {
        $set: {
          'counts.likes': commentLikes.get(String(c._id)) || 0,
          'counts.replies': commentReplies.get(String(c._id)) || 0,
        },
      },
    },
  }));
  if (commentOps.length) await Comment.bulkWrite(commentOps);

  // --- Per-user counters --------------------------------------------------
  const [
    userPosts,
    userClips,
    followers,
    following,
    communities,
    commentsWritten,
    unlocked,
    likesOnPosts,
    likesOnComments,
  ] = await Promise.all([
    countMap(Post, [{ $group: { _id: '$author', total: { $sum: 1 } } }]),
    countMap(Post, [
      { $match: { kind: 'clip' } },
      { $group: { _id: '$author', total: { $sum: 1 } } },
    ]),
    countMap(Follow, [{ $group: { _id: '$following', total: { $sum: 1 } } }]),
    countMap(Follow, [{ $group: { _id: '$follower', total: { $sum: 1 } } }]),
    countMap(CommunityMember, [{ $group: { _id: '$user', total: { $sum: 1 } } }]),
    countMap(Comment, [{ $group: { _id: '$author', total: { $sum: 1 } } }]),
    countMap(UserAchievement, [{ $group: { _id: '$user', total: { $sum: 1 } } }]),
    // Likes received = likes on this author's posts...
    countMap(Post, [{ $group: { _id: '$author', total: { $sum: '$counts.likes' } } }]),
    // ...plus likes on their comments.
    countMap(Comment, [{ $group: { _id: '$author', total: { $sum: '$counts.likes' } } }]),
  ]);

  const users = await User.find({}).select('_id favoriteGames').lean();
  const userOps = users.map((u) => {
    const id = String(u._id);
    return {
      updateOne: {
        filter: { _id: u._id },
        update: {
          $set: {
            'counts.posts': userPosts.get(id) || 0,
            'counts.clips': userClips.get(id) || 0,
            'counts.followers': followers.get(id) || 0,
            'counts.following': following.get(id) || 0,
            'counts.communities': communities.get(id) || 0,
            'counts.commentsWritten': commentsWritten.get(id) || 0,
            'counts.achievements': unlocked.get(id) || 0,
            'counts.games': (u.favoriteGames || []).length,
            'counts.likesReceived':
              (likesOnPosts.get(id) || 0) + (likesOnComments.get(id) || 0),
          },
        },
      },
    };
  });
  if (userOps.length) await User.bulkWrite(userOps);

  // --- Community counters -------------------------------------------------
  const [communityMembers, communityPosts] = await Promise.all([
    countMap(CommunityMember, [{ $group: { _id: '$community', total: { $sum: 1 } } }]),
    countMap(Post, [
      { $match: { community: { $ne: null } } },
      { $group: { _id: '$community', total: { $sum: 1 } } },
    ]),
  ]);

  const allCommunities = await Community.find({}).select('_id').lean();
  const communityOps = allCommunities.map((c) => ({
    updateOne: {
      filter: { _id: c._id },
      update: {
        $set: {
          'counts.members': communityMembers.get(String(c._id)) || 0,
          'counts.posts': communityPosts.get(String(c._id)) || 0,
        },
      },
    },
  }));
  if (communityOps.length) await Community.bulkWrite(communityOps);

  // --- Game counters ------------------------------------------------------
  const [gamePosts, gameCommunities, favouritedBy, playedBy] = await Promise.all([
    countMap(Post, [
      { $match: { game: { $ne: null } } },
      { $group: { _id: '$game', total: { $sum: 1 } } },
    ]),
    countMap(Community, [
      { $match: { game: { $ne: null } } },
      { $group: { _id: '$game', total: { $sum: 1 } } },
    ]),
    countMap(User, [
      { $unwind: '$favoriteGames' },
      { $group: { _id: '$favoriteGames', total: { $sum: 1 } } },
    ]),
    countMap(User, [
      { $match: { 'currentlyPlaying.game': { $ne: null } } },
      { $group: { _id: '$currentlyPlaying.game', total: { $sum: 1 } } },
    ]),
  ]);

  const allGames = await Game.find({}).select('_id').lean();
  const gameOps = allGames.map((g) => {
    const id = String(g._id);
    return {
      updateOne: {
        filter: { _id: g._id },
        update: {
          $set: {
            'counts.posts': gamePosts.get(id) || 0,
            'counts.communities': gameCommunities.get(id) || 0,
            // A "player" is anyone who favourited it or is playing it now.
            'counts.players': (favouritedBy.get(id) || 0) + (playedBy.get(id) || 0),
            trendingScore: gamePosts.get(id) || 0,
          },
        },
      },
    };
  });
  if (gameOps.length) await Game.bulkWrite(gameOps);

  log(
    `  Recounted: ${users.length} users, ${posts.length} posts, ${comments.length} comments, ` +
      `${allCommunities.length} communities, ${allGames.length} games`
  );
}

/** Allow running this file directly: node seed/recount.js */
const isDirectRun = process.argv[1] && process.argv[1].endsWith('recount.js');
if (isDirectRun) {
  (async () => {
    console.log('\n=== GameRIN recount ===');
    console.log(`  Target: ${env.mongoUri.replace(/\/\/[^@]*@/, '//***@')}`);
    await connectDB();
    await recountAll();
    console.log('=== Done ===\n');
    await mongoose.connection.close();
    process.exit(0);
  })().catch(async (err) => {
    console.error('[GameRIN] Recount failed:', err);
    await mongoose.connection.close().catch(() => {});
    process.exit(1);
  });
}

export default recountAll;
