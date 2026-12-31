import mongoose from 'mongoose';
import slugify from 'slugify';
import env from '../config/env.js';
import connectDB from '../config/db.js';
import { Game } from '../models/index.js';

async function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function slugOf(text) {
  return slugify(text, { lower: true, strict: true });
}

async function run() {
  console.log('=== GameRIN Steam Store Seed ===');
  console.log('Connecting to database...');
  await connectDB();

  console.log('Fetching top games from SteamSpy...');
  const res = await fetch('https://steamspy.com/api.php?request=top100in2weeks');
  const data = await res.json();
  const gamesList = Object.values(data).slice(0, 50); // Get top 50 games to respect rate limits
  console.log(`Found top 50 games. Fetching details from Steam Store API...`);

  let created = 0;
  let updated = 0;
  let failed = 0;

  for (let i = 0; i < gamesList.length; i++) {
    const gameInfo = gamesList[i];
    try {
      console.log(`[${i + 1}/${gamesList.length}] Fetching ${gameInfo.name} (${gameInfo.appid})...`);
      const detailsRes = await fetch(`https://store.steampowered.com/api/appdetails?appids=${gameInfo.appid}`);
      if (!detailsRes.ok) {
        console.warn(`  ! Rate limited or error from Steam API (status ${detailsRes.status}). Skipping.`);
        failed += 1;
        await delay(2000);
        continue;
      }
      
      const detailsData = await detailsRes.json();
      const appData = detailsData[gameInfo.appid]?.data;

      if (!appData || appData.type !== 'game') {
        console.log(`  - No valid game data found, skipping.`);
        await delay(1500); // Respect rate limit
        continue;
      }

      const slug = slugOf(appData.name);
      
      const platforms = [];
      if (appData.platforms?.windows) platforms.push('PC');
      if (appData.platforms?.mac) platforms.push('PC');
      if (platforms.length === 0) platforms.push('PC');
      
      // Map Steam genres to GamerIN genres
      const mappedGenres = [];
      const steamGenres = appData.genres?.map(g => g.description) || [];
      if (steamGenres.includes('Action')) mappedGenres.push('Adventure');
      if (steamGenres.includes('Adventure')) mappedGenres.push('Adventure');
      if (steamGenres.includes('RPG')) mappedGenres.push('RPG');
      if (steamGenres.includes('Racing')) mappedGenres.push('Racing');
      if (steamGenres.includes('Simulation')) mappedGenres.push('Simulation');
      if (steamGenres.includes('Sports')) mappedGenres.push('Sports');
      if (steamGenres.includes('Strategy')) mappedGenres.push('Strategy');

      // Valid GamerIN genres filter
      const finalGenres = [...new Set(mappedGenres)].filter(g => 
        ['FPS', 'RPG', 'Racing', 'Open World', 'Horror', 'Simulation', 'Strategy', 'Adventure', 'Battle Royale', 'Sandbox', 'Sports'].includes(g)
      );

      const releaseDateRaw = appData.release_date?.date;
      const releaseDate = releaseDateRaw ? new Date(releaseDateRaw) : null;

      const payload = {
        title: appData.name,
        shortName: appData.name.substring(0, 24),
        slug,
        description: appData.short_description ? appData.short_description.replace(/<[^>]*>?/gm, '').substring(0, 2000) : '',
        cover: `https://cdn.cloudflare.steamstatic.com/steam/apps/${gameInfo.appid}/library_600x900.jpg`,
        developer: appData.developers?.[0] || gameInfo.developer,
        publisher: appData.publishers?.[0] || gameInfo.publisher,
        releaseDate: isNaN(releaseDate) ? null : releaseDate,
        platforms,
        genres: finalGenres,
      };

      const existing = await Game.findOne({ slug });
      if (existing) {
        const { counts, trendingScore, ...safe } = payload;
        Object.assign(existing, safe);
        await existing.save();
        updated += 1;
      } else {
        await Game.create(payload);
        created += 1;
      }
    } catch (e) {
      console.error(`  ! Failed to process game ${gameInfo.name}:`, e.message);
      failed += 1;
    }

    await delay(1500); // Respect Steam API rate limits
  }

  console.log(`\n=== Done ===`);
  console.log(`Games: ${created} created, ${updated} updated, ${failed} failed.`);
  await mongoose.connection.close();
  process.exit(0);
}

run().catch(async (err) => {
  console.error('\n[GameRIN] Steam seed failed:', err);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
