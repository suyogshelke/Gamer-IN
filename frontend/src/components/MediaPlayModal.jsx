import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';
import { SharePostPanel } from './SharePostModal.jsx';
import { postsApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { mediaUrl, timeAgo } from '../utils/format.js';

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatMediaTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function classifyAspect(w, h) {
  if (!w || !h) return 'Adaptive';
  const ratio = w / h;
  if (ratio < 0.8) return 'Reel · Portrait';
  if (ratio >= 0.8 && ratio <= 1.15) return 'Square · 1:1';
  if (ratio > 1.85) return 'Ultrawide';
  return 'Landscape';
}

function isSafeMediaSrc(url) {
  const s = String(url || '').trim();
  return /^(\/|https?:\/\/|blob:)/i.test(s);
}

function getStoredNum(key, fallback, min, max) {
  try {
    const raw = parseFloat(localStorage.getItem(key));
    if (!Number.isNaN(raw) && raw >= min && raw <= max) return raw;
  } catch { /* ignore storage errors */ }
  return fallback;
}

function getStoredBool(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch { /* ignore storage errors */ }
  return fallback;
}

/**
 * Telegram Desktop-inspired adaptive media lightbox & cinema video play box.
 * Resizes the central viewing box to match ANY video or image aspect ratio
 * (landscape 16:9, portrait 9:16 reel, 1:1 square, ultrawide) cleanly inside
 * the viewport without cropping.
 */
export default function MediaPlayModal({
  post,
  initialIndex = 0,
  startTime = 0,
  playlist = [],
  onSelectPlaylistPost,
  onClose,
  onBookmarkSync,
}) {
  const { isAuthed } = useAuth();
  const toast = useToast();

  const playlistIdx = Array.isArray(playlist)
    ? playlist.findIndex((p) => String(p._id) === String(post?._id))
    : -1;
  const hasPrevClip = playlistIdx > 0;
  const hasNextClip = playlistIdx >= 0 && playlistIdx < playlist.length - 1;
  const [autoNext, setAutoNext] = useState(() => getStoredBool('gamerin.player.autoplayNext', true));

  const toggleAutoNext = useCallback(() => {
    setAutoNext((prev) => {
      const next = !prev;
      try { localStorage.setItem('gamerin.player.autoplayNext', String(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const goPrevClip = useCallback(() => {
    if (hasPrevClip && onSelectPlaylistPost) onSelectPlaylistPost(playlist[playlistIdx - 1]);
  }, [hasPrevClip, onSelectPlaylistPost, playlist, playlistIdx]);

  const goNextClip = useCallback(() => {
    if (hasNextClip && onSelectPlaylistPost) onSelectPlaylistPost(playlist[playlistIdx + 1]);
  }, [hasNextClip, onSelectPlaylistPost, playlist, playlistIdx]);

  const mediaList = post?.media || [];
  const [index, setIndex] = useState(Math.min(Math.max(0, initialIndex), Math.max(0, mediaList.length - 1)));
  const current = mediaList[index] || null;
  const isVideo = current?.type === 'video';

  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const scrubRef = useRef(null);
  const hideTimerRef = useRef(null);

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const [dims, setDims] = useState(() => ({
    w: current?.width || 1280,
    h: current?.height || 720,
  }));

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(startTime || 0);
  const [duration, setDuration] = useState(current?.duration || 0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(() => getStoredNum('gamerin.player.volume', 0.85, 0, 1));
  const [muted, setMuted] = useState(() => getStoredBool('gamerin.player.muted', false));
  const [playbackRate, setPlaybackRate] = useState(() => getStoredNum('gamerin.player.rate', 1, 0.25, 4));
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [mediaError, setMediaError] = useState(false);
  const [retrySeed, setRetrySeed] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [saved, setSaved] = useState(Boolean(post?.isBookmarked));
  const [saveBusy, setSaveBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [hoverTime, setHoverTime] = useState(null); // { pct, secs }

  // Reset media state when switching items in carousel.
  useEffect(() => {
    setMediaError(false);
    setSpeedMenuOpen(false);
    setHoverTime(null);
    setBufferedEnd(0);
    setDims({
      w: current?.width || 1280,
      h: current?.height || 720,
    });
    if (index !== initialIndex) setCurrentTime(0);
  }, [index, current?.url, current?.width, current?.height, initialIndex]);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, []);

  // Lock body scroll while viewer is mounted.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    clearTimeout(hideTimerRef.current);
    if (isVideo) {
      hideTimerRef.current = setTimeout(() => {
        if (videoRef.current && !videoRef.current.paused && !speedMenuOpen && !shareOpen) {
          setControlsVisible(false);
        }
      }, 2800);
    }
  }, [isVideo, speedMenuOpen, shareOpen]);

  useEffect(() => {
    revealControls();
    return () => clearTimeout(hideTimerRef.current);
  }, [revealControls]);

  // Sync audio & speed attributes with video element.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = volume;
    v.muted = muted;
    v.playbackRate = playbackRate;
    try {
      localStorage.setItem('gamerin.player.volume', String(volume));
      localStorage.setItem('gamerin.player.muted', String(muted));
      localStorage.setItem('gamerin.player.rate', String(playbackRate));
    } catch { /* ignore */ }
  }, [volume, muted, playbackRate]);

  const togglePlay = useCallback(async () => {
    const v = videoRef.current;
    if (!v || mediaError) return;
    revealControls();
    if (v.paused) {
      try {
        await v.play();
      } catch {
        // Autoplay with sound rejected fallback -> retry muted
        v.muted = true;
        setMuted(true);
        v.play().catch(() => {});
      }
    } else {
      v.pause();
    }
  }, [mediaError, revealControls]);

  const toggleMute = useCallback(() => {
    revealControls();
    setMuted((m) => {
      const next = !m;
      if (!next && volume === 0) setVolume(0.75);
      return next;
    });
  }, [volume, revealControls]);

  const seekBy = useCallback((delta) => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration)) return;
    v.currentTime = Math.min(v.duration, Math.max(0, v.currentTime + delta));
    setCurrentTime(v.currentTime);
    revealControls();
  }, [revealControls]);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen?.().catch(() => {});
  }, []);

  const togglePip = async () => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch {
      toast.error('Picture-in-Picture unavailable');
    }
  };

  // Keyboard shortcuts matching Telegram Desktop media viewer.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest('input, textarea')) return;
      if (e.key === 'Escape') {
        if (shareOpen) { setShareOpen(false); return; }
        if (speedMenuOpen) { setSpeedMenuOpen(false); return; }
        onClose?.();
        return;
      }
      if (isVideo) {
        if (e.code === 'Space' || e.key.toLowerCase() === 'k') {
          e.preventDefault();
          togglePlay();
        } else if (e.key.toLowerCase() === 'm') {
          toggleMute();
        } else if (e.key.toLowerCase() === 'f') {
          toggleFullscreen();
        } else if (e.key.toLowerCase() === 'j') {
          seekBy(-5);
        } else if (e.key.toLowerCase() === 'l') {
          seekBy(5);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setMuted(false);
          setVolume((v) => Math.min(1, +(v + 0.1).toFixed(2)));
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setVolume((v) => Math.max(0, +(v - 0.1).toFixed(2)));
        }
      }
      if (e.key.toLowerCase() === 'n' && hasNextClip) {
        goNextClip();
      } else if (e.key.toLowerCase() === 'p' && hasPrevClip) {
        goPrevClip();
      }
      if (e.key === 'ArrowLeft') {
        if (mediaList.length > 1 && !isVideo) setIndex((i) => (i - 1 + mediaList.length) % mediaList.length);
        else if (isVideo) seekBy(-5);
      } else if (e.key === 'ArrowRight') {
        if (mediaList.length > 1 && !isVideo) setIndex((i) => (i + 1) % mediaList.length);
        else if (isVideo) seekBy(5);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isVideo, mediaList.length, shareOpen, speedMenuOpen, onClose, togglePlay, toggleMute, toggleFullscreen, seekBy, hasNextClip, hasPrevClip, goNextClip, goPrevClip]);

  // Compute Telegram-style adaptive play box geometry tailored to active media aspect ratio.
  const maxW = isFullscreen ? viewport.w : Math.min(viewport.w * (shareOpen ? 0.62 : 0.92), 1120);
  const maxH = isFullscreen ? viewport.h : Math.max(280, viewport.h - 170);
  const ratio = dims.w && dims.h ? dims.w / dims.h : 16 / 9;

  let boxW;
  let boxH;
  if (maxW / maxH > ratio) {
    boxH = maxH;
    boxW = Math.round(boxH * ratio);
  } else {
    boxW = maxW;
    boxH = Math.round(boxW / ratio);
  }
  const minControlW = Math.min(maxW, isVideo ? 360 : 280);
  const frameW = Math.max(boxW, minControlW);
  const frameH = Math.max(boxH, 240);

  const handleScrub = (clientX) => {
    const bar = scrubRef.current;
    const v = videoRef.current;
    if (!bar || !v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    const rect = bar.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    v.currentTime = pct * v.duration;
    setCurrentTime(v.currentTime);
  };

  const startScrubPointer = (e) => {
    e.preventDefault();
    handleScrub(e.clientX);
    const onMove = (ev) => handleScrub(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const toggleSavePost = async () => {
    if (!isAuthed) return toast.error('Sign in to save posts & clips');
    if (saveBusy) return;
    const next = !saved;
    setSaved(next);
    setSaveBusy(true);
    try {
      if (next) await postsApi.bookmark(post._id);
      else await postsApi.unbookmark(post._id);
      onBookmarkSync?.(post._id, next);
      toast.success(next ? 'Saved to Bookmarks' : 'Removed from saved');
    } catch (err) {
      setSaved(!next);
      toast.error(err.message || 'Could not update save');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleLoadedMetadata = (e) => {
    const v = e.currentTarget;
    if (v.videoWidth && v.videoHeight) {
      setDims({ w: v.videoWidth, h: v.videoHeight });
    }
    if (Number.isFinite(v.duration)) setDuration(v.duration);
    v.volume = volume;
    v.muted = muted;
    v.playbackRate = playbackRate;
    if (startTime > 0 && index === initialIndex && v.currentTime < 0.2) {
      v.currentTime = Math.min(startTime, Math.max(0, (v.duration || startTime) - 0.2));
    }
    // Start smoothly; if blocked with sound, fall back gracefully to muted playback.
    v.play()
      .then(() => setPlaying(true))
      .catch(() => {
        v.muted = true;
        setMuted(true);
        v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      });
  };

  const handleProgress = (e) => {
    const v = e.currentTarget;
    if (v.buffered.length > 0 && v.duration > 0) {
      setBufferedEnd(v.buffered.end(v.buffered.length - 1));
    }
  };

  if (!post || !current) return null;
  const author = post.author || {};
  const rawSrc = mediaUrl(current.url);
  const src = isSafeMediaSrc(rawSrc) ? rawSrc : '';
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;
  const volumeIcon = muted || volume === 0 ? 'mute' : volume < 0.5 ? 'volumeLow' : 'volumeHigh';

  return (
    <div
      ref={containerRef}
      className="tg-overlay"
      onMouseMove={revealControls}
      onClick={(e) => {
        if (e.target === containerRef.current) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Media player"
    >
      {/* Top Telegram-style frosted bar */}
      <header className="tg-topbar" onClick={(e) => e.stopPropagation()}>
        <div className="row gap-10" style={{ minWidth: 0 }}>
          <Link to={`/u/${author.username}`} onClick={onClose}>
            <Avatar user={author} size={36} link={false} />
          </Link>
          <div style={{ minWidth: 0 }}>
            <div className="row gap-8">
              <Link
                to={`/u/${author.username}`}
                onClick={onClose}
                style={{ fontWeight: 700, fontSize: 14, color: '#f8fafc' }}
                className="nowrap"
              >
                {author.displayName || author.username}
              </Link>
              <span className="tg-pill">
                {classifyAspect(dims.w, dims.h)}
                {dims.w && dims.h ? ` · ${dims.w}×${dims.h}` : ''}
              </span>
              {mediaList.length > 1 && (
                <span className="tg-pill">{index + 1} / {mediaList.length}</span>
              )}
            </div>
            <div className="text-xs" style={{ color: 'rgba(226,232,240,0.68)' }}>
              @{author.username} · {timeAgo(post.createdAt)}
            </div>
          </div>
        </div>

        <div className="row gap-8 wrap">
          {playlist.length > 1 && playlistIdx >= 0 && (
            <div className="row gap-6">
              <button
                type="button"
                className="tg-top-btn"
                disabled={!hasPrevClip}
                onClick={goPrevClip}
                title="Previous clip (P)"
                style={{ opacity: hasPrevClip ? 1 : 0.4 }}
              >
                <Icon name="chevronLeft" size={15} />
                <span>Prev</span>
              </button>
              <span className="tg-pill">
                Reel {playlistIdx + 1}/{playlist.length}
              </span>
              <button
                type="button"
                className="tg-top-btn"
                disabled={!hasNextClip}
                onClick={goNextClip}
                title="Next clip (N)"
                style={{ opacity: hasNextClip ? 1 : 0.4 }}
              >
                <span>Next</span>
                <Icon name="chevronRight" size={15} />
              </button>
              <button
                type="button"
                className={`tg-top-btn ${autoNext ? 'active' : ''}`}
                onClick={toggleAutoNext}
                title="Auto-advance to next clip when finished"
              >
                <span>Auto-Next</span>
              </button>
            </div>
          )}

          {!post.noSaveShare && (
            <>
              <button
                type="button"
                className={`tg-top-btn ${saved ? 'active' : ''}`}
                onClick={toggleSavePost}
                disabled={saveBusy}
                title={saved ? 'Saved in bookmarks' : 'Save post'}
              >
                <Icon name={saved ? 'bookmarkFilled' : 'bookmark'} size={16} />
                <span>{saved ? 'Saved' : 'Save'}</span>
              </button>

              <button
                type="button"
                className={`tg-top-btn ${shareOpen ? 'active' : ''}`}
                onClick={() => {
                  setShareOpen((s) => !s);
                  if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
                }}
                title="Share to Chat or Copy Link"
              >
                <Icon name="share" size={16} />
                <span>Share</span>
              </button>
            </>
          )}

          <a
            href={src}
            download
            target="_blank"
            rel="noopener noreferrer"
            className="tg-top-btn"
            title="Download file"
          >
            <Icon name="download" size={16} />
          </a>

          <button
            type="button"
            className="tg-top-btn"
            onClick={onClose}
            aria-label="Close player"
            title="Close (Esc)"
          >
            <Icon name="close" size={17} />
          </button>
        </div>
      </header>

      {/* Main layout: Adaptive play box + optional side Telegram Share drawer */}
      <div className="tg-main" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
        <div
          className="tg-stage-wrap"
          style={{ width: frameW, height: frameH }}
          onClick={(e) => e.stopPropagation()}
        >
          {mediaList.length > 1 && (
            <>
              <button
                type="button"
                className="tg-nav tg-nav-prev"
                aria-label="Previous media"
                onClick={() => setIndex((i) => (i - 1 + mediaList.length) % mediaList.length)}
              >
                <Icon name="chevronLeft" size={22} />
              </button>
              <button
                type="button"
                className="tg-nav tg-nav-next"
                aria-label="Next media"
                onClick={() => setIndex((i) => (i + 1) % mediaList.length)}
              >
                <Icon name="chevronRight" size={22} />
              </button>
            </>
          )}

          {isVideo ? (
            <div className="tg-video-box" onClick={togglePlay} onDoubleClick={toggleFullscreen}>
              <video
                key={`${src}-${retrySeed}`}
                ref={videoRef}
                src={src}
                playsInline
                preload="auto"
                poster={current.thumbnail ? mediaUrl(current.thumbnail) : undefined}
                onLoadedMetadata={handleLoadedMetadata}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onProgress={handleProgress}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => {
                  if (autoNext && hasNextClip) {
                    goNextClip();
                    return;
                  }
                  setPlaying(false);
                  setControlsVisible(true);
                }}
                onError={() => {
                  setMediaError(true);
                  setPlaying(false);
                }}
              />

              {mediaError ? (
                <div className="tg-center-state" onClick={(e) => e.stopPropagation()}>
                  <Icon name="alert" size={30} />
                  <div style={{ fontWeight: 700, fontSize: 15 }}>Unable to load this video clip</div>
                  <div className="text-xs" style={{ color: 'rgba(226,232,240,0.72)' }}>
                    Check your network connection or open the direct media URL.
                  </div>
                  <div className="row gap-8 mt-6">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setMediaError(false);
                        setRetrySeed((n) => n + 1);
                      }}
                    >
                      Retry playback
                    </button>
                    <a href={src} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                      Open link
                    </a>
                  </div>
                </div>
              ) : (
                !playing && (
                  <button
                    type="button"
                    className="tg-big-play"
                    aria-label="Play video"
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePlay();
                    }}
                  >
                    <Icon name="play" size={28} />
                  </button>
                )
              )}

              {/* Floating Telegram Desktop-style control pill */}
              {!mediaError && (
                <div
                  className={`tg-controls ${controlsVisible || !playing || speedMenuOpen ? 'visible' : ''}`}
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Interactive timeline */}
                  <div
                    ref={scrubRef}
                    className="tg-scrub"
                    onPointerDown={startScrubPointer}
                    onMouseMove={(e) => {
                      if (!duration) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                      setHoverTime({ pct: pct * 100, secs: pct * duration });
                    }}
                    onMouseLeave={() => setHoverTime(null)}
                  >
                    <div className="tg-scrub-track">
                      <div className="tg-scrub-buffer" style={{ width: `${bufferPct}%` }} />
                      <div className="tg-scrub-fill" style={{ width: `${progressPct}%` }} />
                      <div className="tg-scrub-thumb" style={{ left: `${progressPct}%` }} />
                    </div>
                    {hoverTime && (
                      <div className="tg-scrub-tip" style={{ left: `${hoverTime.pct}%` }}>
                        {formatMediaTime(hoverTime.secs)}
                      </div>
                    )}
                  </div>

                  <div className="tg-ctrl-row">
                    <div className="row gap-6">
                      <button
                        type="button"
                        className="tg-ctrl-btn"
                        onClick={togglePlay}
                        title={playing ? 'Pause (Space)' : 'Play (Space)'}
                        aria-label={playing ? 'Pause' : 'Play'}
                      >
                        <Icon name={playing ? 'pause' : 'play'} size={17} />
                      </button>

                      <button
                        type="button"
                        className="tg-ctrl-btn tg-skip-btn"
                        onClick={() => seekBy(-5)}
                        title="Back 5s (J)"
                      >
                        -5s
                      </button>
                      <button
                        type="button"
                        className="tg-ctrl-btn tg-skip-btn"
                        onClick={() => seekBy(5)}
                        title="Forward 5s (L)"
                      >
                        +5s
                      </button>

                      {/* Volume mute/unmute + smooth slider */}
                      <div className="tg-vol-group">
                        <button
                          type="button"
                          className="tg-ctrl-btn"
                          onClick={toggleMute}
                          title={muted ? 'Unmute (M)' : 'Mute (M)'}
                          aria-label={muted ? 'Unmute' : 'Mute'}
                        >
                          <Icon name={volumeIcon} size={17} />
                        </button>
                        <input
                          type="range"
                          className="tg-vol-slider"
                          min={0}
                          max={1}
                          step={0.02}
                          value={muted ? 0 : volume}
                          aria-label="Volume"
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            setVolume(val);
                            setMuted(val === 0);
                          }}
                        />
                      </div>

                      <span className="tg-time">
                        {formatMediaTime(currentTime)} / {formatMediaTime(duration)}
                      </span>
                    </div>

                    <div className="row gap-6" style={{ position: 'relative' }}>
                      {/* Playback Speed Menu (0.5x - 2x) */}
                      <div style={{ position: 'relative' }}>
                        <button
                          type="button"
                          className={`tg-ctrl-btn tg-rate-btn ${speedMenuOpen ? 'active' : ''}`}
                          onClick={() => setSpeedMenuOpen((v) => !v)}
                          title="Playback speed"
                        >
                          {playbackRate}x
                        </button>
                        {speedMenuOpen && (
                          <div className="tg-speed-menu">
                            <div className="text-xs" style={{ color: 'rgba(226,232,240,0.65)', padding: '4px 8px' }}>
                              Playback Speed
                            </div>
                            {SPEED_OPTIONS.map((rate) => (
                              <button
                                key={rate}
                                type="button"
                                className={`tg-speed-opt ${playbackRate === rate ? 'selected' : ''}`}
                                onClick={() => {
                                  setPlaybackRate(rate);
                                  setSpeedMenuOpen(false);
                                }}
                              >
                                <span>{rate === 1 ? 'Normal (1x)' : `${rate}x`}</span>
                                {playbackRate === rate && <Icon name="check" size={13} />}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {document.pictureInPictureEnabled && (
                        <button
                          type="button"
                          className="tg-ctrl-btn"
                          onClick={togglePip}
                          title="Picture in Picture"
                          aria-label="Picture in Picture"
                        >
                          <Icon name="pip" size={16} />
                        </button>
                      )}

                      <button
                        type="button"
                        className="tg-ctrl-btn"
                        onClick={toggleFullscreen}
                        title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
                        aria-label="Toggle fullscreen"
                      >
                        <Icon name={isFullscreen ? 'minimize' : 'maximize'} size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="tg-image-box">
              {!mediaError ? (
                <img
                  key={`${src}-${retrySeed}`}
                  src={src}
                  alt={current.alt || post.content || 'Post media'}
                  onLoad={(e) => {
                    if (e.currentTarget.naturalWidth && e.currentTarget.naturalHeight) {
                      setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight });
                    }
                  }}
                  onError={() => setMediaError(true)}
                />
              ) : (
                <div className="tg-center-state">
                  <Icon name="alert" size={28} />
                  <div className="text-sm">Image could not be loaded</div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setMediaError(false);
                      setRetrySeed((n) => n + 1);
                    }}
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Share Drawer directly beside the Play Box */}
        {shareOpen && (
          <SharePostPanel post={post} embedded onClose={() => setShareOpen(false)} />
        )}
      </div>

      {/* Caption footer when present */}
      {post.content && (
        <footer className="tg-caption" onClick={(e) => e.stopPropagation()}>
          <div className="tg-caption-inner">{post.content}</div>
        </footer>
      )}
    </div>
  );
}
