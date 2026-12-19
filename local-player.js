"use strict";

// Present a local video to the same transport and clock as the other cameras.
// The caller owns the shared audio context and the downstream stereo graph.
function createLocalPlayer(c, file, ctx, input, events) {
  const element = document.createElement("video");
  element.playsInline = true;
  element.controls = false;
  element.preload = "auto";
  element.setAttribute("aria-label", c.title);

  // Routing the media element through Web Audio replaces its native output.
  // Start silent and let the transport unmute only after the clock locks.
  const source = ctx.createMediaElementSource(element);
  const level = ctx.createGain();
  level.gain.value = 0;
  source.connect(level);
  level.connect(input);

  const url = URL.createObjectURL(file);
  const listeners = new AbortController();
  let ready = false, destroyed = false, failed = false;
  let muted = true, volume = 100, lastState = -1, request = 0;

  function updateGain() {
    if (destroyed) return;
    const gain = level.gain, now = ctx.currentTime;
    const value = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(value, now);
    gain.linearRampToValueAtTime(muted ? 0 : volume / 100, now + .01);
  }

  function getPlayerState() {
    if (!ready || failed || destroyed) return -1;
    if (element.ended) return 0;
    if (element.seeking) return 3;
    if (element.paused) return 2;
    return element.readyState >= element.HAVE_FUTURE_DATA ? 1 : 3;
  }

  function stateChanged() {
    const data = getPlayerState();
    if (data === -1 || data === lastState) return;
    lastState = data;
    events.onStateChange?.({ target: player, data });
  }

  function fail() {
    if (failed || destroyed) return;
    failed = true;
    player.mute();
    events.onError?.({ target: player, data: element.error?.code || 4 });
  }

  function seekTo(seconds) {
    if (destroyed || failed || !Number.isFinite(seconds)) return;
    const end = Number.isFinite(element.duration) ? element.duration : Infinity;
    element.currentTime = Math.max(0, Math.min(seconds, end));
  }

  const player = {
    element,
    getIframe: () => element,
    getPlayerState,
    getCurrentTime: () => element.currentTime,
    getDuration: () => Number.isFinite(element.duration) ? element.duration : 0,
    async playVideo() {
      if (destroyed || failed) return;
      const attempt = ++request;
      try {
        await element.play();
      } catch (error) {
        // The group warm-up routinely interrupts a pending play with pause.
        if (destroyed || failed || attempt !== request || error.name === "AbortError") return;
        if (error.name === "NotAllowedError") events.onAutoplayBlocked?.({ target: player });
        else fail();
      }
    },
    pauseVideo() {
      request++;
      element.pause();
    },
    seekTo,
    cueVideoById({ startSeconds = 0 }) {
      player.pauseVideo();
      seekTo(startSeconds);
    },
    mute() { muted = true; updateGain(); },
    unMute() { muted = false; updateGain(); },
    isMuted: () => muted,
    setVolume(value) {
      if (!Number.isFinite(value)) return;
      volume = Math.max(0, Math.min(value, 100));
      if (!muted) updateGain();
    },
    getVolume: () => volume,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      listeners.abort();
      player.pauseVideo();
      source.disconnect();
      level.disconnect();
      element.removeAttribute("src");
      element.load();
      element.remove();
      URL.revokeObjectURL(url);
    }
  };

  const { signal } = listeners;
  element.addEventListener("loadedmetadata", () => {
    ready = true;
    events.onReady?.({ target: player });
  }, { once: true, signal });
  for (const type of ["playing", "waiting", "pause", "seeking", "seeked", "canplay", "ended"]) {
    element.addEventListener(type, stateChanged, { signal });
  }
  element.addEventListener("error", fail, { signal });
  c.view.replaceChildren(element);
  element.src = url;
  return player;
}
