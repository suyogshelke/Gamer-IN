import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileToUrl } from '../middleware/upload.js';

const execFileAsync = promisify(execFile);
const FFPROBE_TIMEOUT_MS = 12_000;
const FFMPEG_THUMB_TIMEOUT_MS = 20_000;
const FFMPEG_OPT_TIMEOUT_MS = 120_000;

/** Probe natural displayed dimensions, duration, codec, and bitrate using ffprobe. */
export async function probeMedia(absPath) {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', absPath],
      { timeout: FFPROBE_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024 }
    );
    const meta = JSON.parse(stdout || '{}');
    const streams = Array.isArray(meta.streams) ? meta.streams : [];
    const videoStream = streams.find((s) => s.codec_type === 'video');
    if (!videoStream) return null;

    let width = Number(videoStream.width) || 0;
    let height = Number(videoStream.height) || 0;

    // Account for phone vertical rotation metadata (-90, 90, 270)
    const sideRotation = Array.isArray(videoStream.side_data_list)
      ? videoStream.side_data_list.find((d) => typeof d.rotation === 'number')?.rotation
      : 0;
    const tagRotation = Number(videoStream.tags?.rotate) || 0;
    const rot = Math.abs(sideRotation || tagRotation);
    if ((rot === 90 || rot === 270) && width && height) {
      [width, height] = [height, width];
    }

    const duration = Math.max(
      0,
      Math.round(Number(videoStream.duration || meta.format?.duration || 0))
    );
    const bitrate = Number(videoStream.bit_rate || meta.format?.bit_rate || 0);

    return {
      width,
      height,
      duration,
      codec: String(videoStream.codec_name || '').toLowerCase(),
      bitrate,
    };
  } catch {
    return null;
  }
}

async function generateVideoThumbnail(inputAbs, seekSeconds, dir, baseName) {
  const thumbName = `${baseName}-thumb.jpg`;
  const thumbAbs = path.join(dir, thumbName);
  try {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-ss',
        String(seekSeconds),
        '-i',
        inputAbs,
        '-frames:v',
        '1',
        '-vf',
        'scale=w=960:h=-2:force_original_aspect_ratio=decrease',
        '-q:v',
        '4',
        thumbAbs,
      ],
      { timeout: FFMPEG_THUMB_TIMEOUT_MS }
    );
    const stat = await fs.stat(thumbAbs);
    if (stat.size > 0) return `/uploads/posts/${thumbName}`;
  } catch {
    await fs.unlink(thumbAbs).catch(() => {});
  }
  return '';
}

async function transcodeClip(inputAbs, dir, baseName) {
  const optName = `${baseName}-opt.mp4`;
  const optAbs = path.join(dir, optName);
  try {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i',
        inputAbs,
        '-vf',
        "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '26',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        '-movflags',
        '+faststart',
        optAbs,
      ],
      { timeout: FFMPEG_OPT_TIMEOUT_MS }
    );
    const [origStat, optStat] = await Promise.all([fs.stat(inputAbs), fs.stat(optAbs)]);
    const isMp4 = inputAbs.toLowerCase().endsWith('.mp4');
    // Keep optimized output when input is non-mp4 (.mov/.webm) or compression saved bytes.
    if (optStat.size > 0 && (!isMp4 || optStat.size <= origStat.size)) {
      await fs.unlink(inputAbs).catch(() => {});
      return { absPath: optAbs, url: `/uploads/posts/${optName}` };
    }
    await fs.unlink(optAbs).catch(() => {});
  } catch {
    await fs.unlink(optAbs).catch(() => {});
  }
  return null;
}

/**
 * Inspect, generate poster thumbnails, and optimize uploaded post media files.
 * Gracefully falls back to original files if ffmpeg/ffprobe are unavailable.
 */
export async function processUploadedPostMedia(files = []) {
  if (!files?.length) return [];

  const processed = [];
  for (const file of files) {
    const baseName = path.basename(file.filename, path.extname(file.filename));
    const dir = path.dirname(file.path);

    if (!file.mimetype.startsWith('video/')) {
      const info = await probeMedia(file.path);
      processed.push({
        url: fileToUrl(file, 'posts'),
        type: 'image',
        thumbnail: '',
        width: info?.width || 0,
        height: info?.height || 0,
        duration: 0,
      });
      continue;
    }

    let finalUrl = fileToUrl(file, 'posts');
    let finalAbs = file.path;
    let info = await probeMedia(finalAbs);

    const seek = info?.duration >= 2 ? Math.min(1.5, +(info.duration * 0.25).toFixed(2)) : 0;
    const thumbnail = await generateVideoThumbnail(finalAbs, seek, dir, baseName);

    const needsOptimization =
      !file.filename.toLowerCase().endsWith('.mp4') ||
      (info && info.codec !== 'h264') ||
      (info && Math.max(info.width, info.height) > 1280) ||
      file.size > 4 * 1024 * 1024 ||
      (info && info.bitrate > 2_500_000);

    if (needsOptimization) {
      const optimized = await transcodeClip(finalAbs, dir, baseName);
      if (optimized) {
        finalAbs = optimized.absPath;
        finalUrl = optimized.url;
        info = (await probeMedia(finalAbs)) || info;
      }
    }

    processed.push({
      url: finalUrl,
      type: 'video',
      thumbnail,
      width: info?.width || 0,
      height: info?.height || 0,
      duration: info?.duration || 0,
    });
  }

  return processed;
}

export default { probeMedia, processUploadedPostMedia };
