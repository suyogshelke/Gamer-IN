import mongoose from 'mongoose';
import { Post, User, Community } from '../models/index.js';
import env from '../config/env.js';

const DEFAULT_META = {
  title: 'GameRIN — Where Gamers Belong',
  description:
    'Share gameplay clips, screenshots, competitive ranks, and squad lobbies across PC, PlayStation, Xbox, Nintendo, and mobile.',
  type: 'website',
  twitterCard: 'summary_large_image',
  image: '',
  video: '',
  videoWidth: 0,
  videoHeight: 0,
};

/** Strictly escape HTML attribute / title text to prevent XSS injection into SSR meta tags. */
export function escapeHtmlAttr(value = '') {
  return String(value || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .trim();
}

function resolveOrigin(req) {
  if (env.publicBaseUrl) return env.publicBaseUrl;
  const host = String(req.get('host') || `localhost:${env.port}`).replace(/[^a-zA-Z0-9.:_-]/g, '');
  const proto = req.protocol === 'https' ? 'https' : 'http';
  return `${proto}://${host}`;
}

function toAbsoluteMediaUrl(origin, rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/')) return `${origin}${s}`;
  return '';
}

function truncateText(text, max = 160) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Resolve route-specific OpenGraph & Twitter meta tags (privacy-guarded). */
export async function resolveRouteMeta(req) {
  const origin = resolveOrigin(req);
  const path = req.path || '/';
  const pageUrl = `${origin}${req.originalUrl?.split('#')[0] || path}`;

  const postMatch = path.match(/^\/post\/([a-f0-9]{24})\/?$/i);
  if (postMatch && mongoose.isValidObjectId(postMatch[1])) {
    const post = await Post.findOne({
      _id: postMatch[1],
      visibility: 'public',
      isHidden: { $ne: true },
    })
      .select('content kind media counts author game')
      .populate('author', 'username displayName avatar isSuspended')
      .populate('game', 'title')
      .lean();

    if (post && post.author && !post.author.isSuspended) {
      const handle = `@${post.author.username}`;
      const display = post.author.displayName || post.author.username;
      const firstMedia = post.media?.[0];
      const isClip = post.kind === 'clip' || firstMedia?.type === 'video';
      const title = `${display} (${handle}) ${isClip ? 'shared a clip' : 'on GameRIN'}`;
      const description =
        truncateText(post.content, 170) ||
        (post.game?.title ? `${post.game.title} highlight on GameRIN` : DEFAULT_META.description);

      let image = '';
      let video = '';
      let videoWidth = 0;
      let videoHeight = 0;

      if (firstMedia?.type === 'video') {
        video = toAbsoluteMediaUrl(origin, firstMedia.url);
        image = toAbsoluteMediaUrl(origin, firstMedia.thumbnail || post.author.avatar);
        videoWidth = Number(firstMedia.width) || 1280;
        videoHeight = Number(firstMedia.height) || 720;
      } else if (firstMedia?.type === 'image') {
        image = toAbsoluteMediaUrl(origin, firstMedia.url);
      } else {
        image = toAbsoluteMediaUrl(origin, post.author.avatar);
      }

      return {
        ...DEFAULT_META,
        title,
        description,
        url: pageUrl,
        type: isClip ? 'video.other' : 'article',
        twitterCard: image || video ? 'summary_large_image' : 'summary',
        image,
        video,
        videoWidth,
        videoHeight,
      };
    }
  }

  const profileMatch = path.match(/^\/u\/([a-zA-Z0-9_]{3,20})(?:\/(posts|followers|following|achievements))?\/?$/i);
  if (profileMatch) {
    const user = await User.findOne({
      username: profileMatch[1].toLowerCase(),
      isSuspended: { $ne: true },
      onboardingCompleted: { $ne: false },
    })
      .select('username displayName bio avatar banner counts isCreator')
      .lean();

    if (user) {
      const display = user.displayName || user.username;
      const section = profileMatch[2] ? ` · ${profileMatch[2][0].toUpperCase()}${profileMatch[2].slice(1)}` : '';
      const statsDesc = `${user.counts?.followers || 0} Followers · ${user.counts?.posts || 0} Posts · ${user.counts?.clips || 0} Clips`;
      return {
        ...DEFAULT_META,
        title: `${display} (@${user.username})${section} — GameRIN`,
        description: truncateText(user.bio, 160) || `${statsDesc} on GameRIN`,
        url: pageUrl,
        type: 'profile',
        twitterCard: user.banner ? 'summary_large_image' : 'summary',
        image: toAbsoluteMediaUrl(origin, user.avatar || user.banner),
      };
    }
  }

  const commMatch = path.match(/^\/communities\/([a-zA-Z0-9_-]+)\/?$/i);
  if (commMatch) {
    const comm = await Community.findOne({ slug: commMatch[1].toLowerCase() })
      .select('name description banner counts')
      .lean();
    if (comm) {
      return {
        ...DEFAULT_META,
        title: `${comm.name} Community — GameRIN`,
        description:
          truncateText(comm.description, 160) ||
          `${comm.counts?.members || 0} gamers · ${comm.counts?.posts || 0} posts in ${comm.name} on GameRIN.`,
        url: pageUrl,
        type: 'website',
        twitterCard: comm.banner ? 'summary_large_image' : 'summary',
        image: toAbsoluteMediaUrl(origin, comm.banner),
      };
    }
  }

  if (path === '/privacy') {
    return {
      ...DEFAULT_META,
      title: 'Privacy Policy — GameRIN',
      description: 'Learn how GameRIN collects, secures, and protects your gamer account data.',
      url: pageUrl,
      twitterCard: 'summary',
    };
  }

  if (path === '/terms') {
    return {
      ...DEFAULT_META,
      title: 'Terms of Service — GameRIN',
      description: 'GameRIN platform rules, community standards, and terms of service.',
      url: pageUrl,
      twitterCard: 'summary',
    };
  }

  return { ...DEFAULT_META, url: pageUrl };
}

/** Build escaped OpenGraph + Twitter meta tag HTML block. */
export function buildMetaTagsHtml(meta) {
  const m = { ...DEFAULT_META, ...meta };
  const tags = [
    `<title>${escapeHtmlAttr(m.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(m.description)}" />`,
    `<meta property="og:site_name" content="GameRIN" />`,
    `<meta property="og:type" content="${escapeHtmlAttr(m.type)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(m.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(m.description)}" />`,
    m.url ? `<meta property="og:url" content="${escapeHtmlAttr(m.url)}" />` : '',
    m.image ? `<meta property="og:image" content="${escapeHtmlAttr(m.image)}" />` : '',
    m.video ? `<meta property="og:video" content="${escapeHtmlAttr(m.video)}" />` : '',
    m.video ? `<meta property="og:video:secure_url" content="${escapeHtmlAttr(m.video)}" />` : '',
    m.video ? `<meta property="og:video:type" content="video/mp4" />` : '',
    m.video && m.videoWidth ? `<meta property="og:video:width" content="${Number(m.videoWidth)}" />` : '',
    m.video && m.videoHeight ? `<meta property="og:video:height" content="${Number(m.videoHeight)}" />` : '',
    `<meta name="twitter:card" content="${escapeHtmlAttr(m.twitterCard)}" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(m.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(m.description)}" />`,
    m.image ? `<meta name="twitter:image" content="${escapeHtmlAttr(m.image)}" />` : '',
  ].filter(Boolean);

  return tags.join('\n    ');
}

/** Inject escaped dynamic OG/Twitter meta tags into a built index.html template string. */
export function injectMetaIntoHtml(html, meta) {
  const tagsBlock = buildMetaTagsHtml(meta);
  // Replace default static <title>...</title> + static description tag if present, else append before </head>.
  let out = String(html || '');
  out = out.replace(/<title>[\s\S]*?<\/title>/i, '');
  out = out.replace(/<meta\s+name=["']description["'][^>]*>/i, '');
  return out.replace(/<\/head>/i, `    ${tagsBlock}\n  </head>`);
}

export default { escapeHtmlAttr, resolveRouteMeta, buildMetaTagsHtml, injectMetaIntoHtml };

