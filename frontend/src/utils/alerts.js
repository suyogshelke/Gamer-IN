/**
 * Subtle synthesized notification chime using Web Audio API (zero external audio files)
 * plus optional browser Desktop Notification delivery.
 */

let audioCtx = null;

export function playNotificationChime() {
  try {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return;
    if (!audioCtx) audioCtx = new AudioContextCtor();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(659.25, now); // E5
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.09); // A5

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  } catch {
    /* ignore Web Audio restriction */
  }
}

export function triggerDesktopAlert({ title, body, url = '/', sound = false, desktop = false }) {
  if (sound) playNotificationChime();
  if (!desktop || typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return;
  }
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    return;
  }
  try {
    const n = new Notification(title || 'GameRIN', {
      body: String(body || '').slice(0, 140),
      tag: `gamerin-${title}`,
    });
    n.onclick = () => {
      window.focus();
      if (url) window.location.assign(url);
      n.close();
    };
  } catch {
    /* ignore notification errors */
  }
}
