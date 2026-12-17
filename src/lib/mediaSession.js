// Media Session API — lock-screen / Control Center / headset / keyboard media-key
// controls for the podcast player. All functions are no-ops where the API is
// missing (older Safari, SSR, tests), so callers never need to feature-check.

const FALLBACK_ALBUM = "Feedbox";

/** Pure: episode → MediaMetadata init dict. */
export function buildMetadataInit(item) {
  const show = item?.source || FALLBACK_ALBUM;
  const init = {
    title: item?.title || "Podcast episode",
    artist: show,
    album: show,
  };
  if (item?.image) init.artwork = [{ src: item.image, sizes: "512x512" }];
  return init;
}

/**
 * Pure: clamp audio state into a valid setPositionState() argument, or null.
 * setPositionState throws on a non-finite/zero duration or position > duration,
 * which is common while an episode is still loading metadata.
 */
export function buildPositionState({ duration, currentTime, playbackRate }) {
  if (!Number.isFinite(duration) || duration <= 0) return null;
  const position = Math.min(Math.max(Number.isFinite(currentTime) ? currentTime : 0, 0), duration);
  const rate = Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1;
  return { duration, playbackRate: rate, position };
}

function supported() {
  return typeof navigator !== "undefined" && "mediaSession" in navigator && navigator.mediaSession;
}

function setHandler(action, fn) {
  try { navigator.mediaSession.setActionHandler(action, fn); } catch { /* action unsupported on this browser */ }
}

/**
 * Wire an <audio> element to the OS media controls. Returns a cleanup function.
 *   audio     — the HTMLAudioElement
 *   item      — the episode (title/source/image)
 *   skipBack / skipFwd — default seconds for the seek buttons
 *   getHasNext — () => boolean; the "next track" control only shows when true
 *   onNext    — () => void
 */
export function bindMediaSession({ audio, item, skipBack = 15, skipFwd = 30, getHasNext, onNext }) {
  if (!supported() || !audio || !item) return () => {};
  const ms = navigator.mediaSession;

  try {
    ms.metadata = typeof MediaMetadata === "function" ? new MediaMetadata(buildMetadataInit(item)) : null;
  } catch { ms.metadata = null; }

  const seekBy = (secs) => {
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + secs));
  };

  setHandler("play",  () => { audio.play().catch(() => {}); });
  setHandler("pause", () => { audio.pause(); });
  setHandler("stop",  () => { audio.pause(); });
  setHandler("seekbackward", (d) => seekBy(-(d?.seekOffset || skipBack)));
  setHandler("seekforward",  (d) => seekBy(d?.seekOffset || skipFwd));
  setHandler("seekto", (d) => {
    if (typeof d?.seekTime !== "number") return;
    audio.currentTime = d.seekTime;
  });
  setHandler("previoustrack", () => { audio.currentTime = 0; });

  // "Next" is only offered while the queue has something to go to; re-evaluated
  // on every state change because the queue can change mid-episode.
  let hasNextRegistered = false;
  const syncNext = () => {
    const want = !!(onNext && getHasNext?.());
    if (want === hasNextRegistered) return;
    hasNextRegistered = want;
    setHandler("nexttrack", want ? () => onNext() : null);
  };

  const syncPosition = () => {
    const s = buildPositionState({ duration: audio.duration, currentTime: audio.currentTime, playbackRate: audio.playbackRate });
    if (!s) return;
    try { ms.setPositionState(s); } catch { /* ignore */ }
  };
  const syncState = () => {
    ms.playbackState = audio.paused ? "paused" : "playing";
    syncNext();
    syncPosition();
  };

  const events = ["loadedmetadata", "durationchange", "ratechange", "seeked", "play", "playing", "pause", "ended"];
  events.forEach(ev => audio.addEventListener(ev, syncState));
  syncState();

  return () => {
    events.forEach(ev => audio.removeEventListener(ev, syncState));
    ["play", "pause", "stop", "seekbackward", "seekforward", "seekto", "previoustrack", "nexttrack"]
      .forEach(a => setHandler(a, null));
    try { ms.setPositionState(); } catch { /* ignore */ }
    ms.playbackState = "none";
    ms.metadata = null;
  };
}
