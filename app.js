"use strict";

const lineup = Object.keys(concerts);
function songFromURL() {
  const key = new URLSearchParams(location.search).get("song");
  return lineup.includes(key) ? key : "my-hero";
}
let song, concert, recordings, duration, sessionKey, cameraCount, fileRange, sphere;
const cams = [];
const $ = id => document.getElementById(id);
const mainView = document.querySelector("main");
// Screen size, not window size: rotating a phone keeps the same cameras and
// a narrow window on a computer still shows all of them.
const phone = Math.min(screen.width, screen.height) <= 540;
const openedAsFile = location.protocol === "file:";
const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>';
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const clock = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
for (const [key, show] of Object.entries(concerts)) {
  const link = document.createElement("a");
  link.href = "?song=" + key;
  link.dataset.song = key;
  const thumbnail = show.recordings[show.first][0];
  link.innerHTML = `<img src="https://i.ytimg.com/vi/${thumbnail}/mqdefault.jpg" alt="" width="80" height="45">
    <span><strong>${show.title}</strong> · ${show.artist}
    <small><span>${show.venue} · </span>${show.city} · ${show.date}</small></span>${icon("check")}`;
  $("songMenu").append(link);
  const choice = document.createElement("a");
  choice.href = link.href;
  choice.dataset.song = key;
  choice.innerHTML = `<span class="songNumber">${String($("lineup").children.length + 1).padStart(2,"0")}</span>
    <span><strong>${show.title}</strong><small>${show.artist} · ${show.city}, ${show.date.slice(-4)}</small></span>`;
  $("lineup").append(choice);
  choice.onclick = e => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || openedAsFile || started) return;
    e.preventDefault();
    if (key === song) return;
    history.pushState(null, "", choice.href);
    switchIntro(key);
  };
  link.onclick = e => {
    if (key !== song) return;
    e.preventDefault();
    $("songMenu").hidePopover();
  };
}
const fill = range => range.style.setProperty("--fill", (range.value / range.max * 100) + "%");
let primary = 0, solo = -1, muted = false;
let overview = false;
const CENTER_LEVEL = 60, ROOM_LEVEL = 25, FADE_MS = 400;
let mixMode = "center", featured = -1, fade = null;
let openingMix = false;
const presets = document.querySelectorAll("[data-mix]");
let started = false, running = false, scrubbing = false;
let pendingPlay = false, apiTimer, apiFailed = false;
let stadiumGain = 1;
let time = 0, lastTick = 0, apiReady = false;
let preparing = false, deadline = 0, reference = null, lastDisplay = 0;
let awaitingClock = false, launchedAt = 0, holding = false;
let eager = false, mixBy = 0;
const PLAYING = 1, PAUSED = 2, BUFFERING = 3;
let noticeTimer;
function setupConcert(key, switching = false) {
  avatarObserver.disconnect();
  pendingAvatars.clear();
  song = key;
  concert = concerts[key];
  ({ recordings, duration, storage: sessionKey } = concert);
  const opening = recordings[concert.first][0];
  if (phone) recordings = concert.phone.map(id => recordings.find(r => r[0] === id));
  cameraCount = recordings.length;
  fileRange = "01–" + String(cameraCount).padStart(2, "0");
  document.title = concert.title + " · " + concert.artist + " in " + concert.city + " — Parallel";
  $("songArtist").textContent = concert.artist;
  $("songTitle").textContent = concert.title;
  $("songVenue").textContent = concert.venue;
  $("songVenue").hidden = !concert.venue;
  $("songCity").textContent = concert.city;
  $("songDate").textContent = concert.date;
  $("position").max = duration;
  $("total").textContent = clock(duration);
  $("fileRange").textContent = fileRange;
  $("songTitle").classList.toggle("long", concert.title.length > 14);
  for (const el of document.querySelectorAll("[data-song]")) {
    if (el.dataset.song === key) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  }
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(sessionKey)) || {}; } catch {}
  cams.splice(0, cams.length, ...recordings.map(([id, author, title, offset, length, audioMs, image = "maxresdefault"], i) => ({
    id, author, title, offset, length, audioMs, shift: 0, i, number: String(i+1).padStart(2, "0"),
    source: recordings[i], cut: concert.cuts?.[id],
    poster: "https://i.ytimg.com/vi/" + id + "/" + image + ".jpg",
    trim: clamp(Number(saved[id]?.trim) || 0, -30, 30),
    customVolume: clamp(Number(saved[id]?.volume ?? (i === 0 ? 85 : 0)) || 0, 0, 100),
    volume: i === 0 ? 85 : 0, oldVolume: i === 0 ? 85 : 12,
    ready: false, error: 0, active: false, checkAfter: 0,
    locked: false, good: 0, bad: 0, lead: 0.055, lastSeek: -Infinity
  })));
  cams.forEach(build);
  sphere = createSphere($("stage"), cams, select, activate,
    c => !started || (!c.error && !c.blocked && covered(c)), stereo.position);
  select(recordings.findIndex(r => r[0] === opening), !switching);
  preset("center");
  jump(0);
}

// The controls stay in place. Retain just the outgoing posters for one
// orbit, never a second group of YouTube embeds or a second song clock.
let finishIntro;
function switchIntro(key) {
  finishIntro?.();
  about.close(true);
  if (pendingPlay) cancelPending();
  stereo.stopTest();
  $("notice").hidden = true;
  const direction = Math.sign(lineup.indexOf(key) - lineup.indexOf(song));
  const outgoing = sphere, oldStage = $("stage");
  outgoing.retire();
  for (const c of cams) {
    const player = c.player;
    c.player = null;
    player?.destroy();
  }
  const stage = oldStage.cloneNode(false);
  oldStage.removeAttribute("id");
  oldStage.className = "leaving";
  oldStage.style.setProperty("--toward", direction > 0 ? "to top right" : "to bottom left");
  stage.append($("tourPlay"));
  oldStage.after(stage);
  $("channels").replaceChildren();
  $("fileStatus").textContent = "Files stay on this device.";
  $("restore").hidden = true;
  $("stereoInfo").hidden = false;
  $("localStereoInfo").hidden = true;
  const buttonY = $("join").getBoundingClientRect().top;
  setupConcert(key, true);
  about.setConcert();

  let frame;
  const animations = [];
  finishIntro = () => {
    cancelAnimationFrame(frame);
    animations.forEach(animation => animation.cancel());
    oldStage.remove();
    sphere.introPose(0);
    finishIntro = null;
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finishIntro();
  } else {
    const ms = 760;
    const dy = buttonY - $("join").getBoundingClientRect().top;
    for (const el of $("headline").children) {
      animations.push(el.animate([{ translate: "0 " + dy + "px" }, { translate: "0 0" }],
        { duration: ms, easing: "cubic-bezier(.22,.75,.2,1)" }));
    }
    const start = performance.now();
    function sweep(now) {
      const t = clamp((now - start) / ms, 0, 1);
      if (t === 1) return finishIntro();
      const progress = t * t * (3 - 2 * t);
      outgoing.introPose(-direction * progress);
      sphere.introPose(direction * (1 - progress));
      oldStage.style.setProperty("--edge", (progress * 154 - 27) + "%");
      frame = requestAnimationFrame(sweep);
    }
    sweep(start);
  }
  if (apiReady) cams.forEach(mount);
  else loadAPI();
}

window.addEventListener("popstate", () => {
  const key = songFromURL();
  if (key === song) return;
  if (started) return location.reload();
  $("mix").close();
  switchIntro(key);
});

function save() {
  const mix = Object.fromEntries(cams.map(c => [c.id, { volume: c.customVolume, trim: c.trim }]));
  try { localStorage.setItem(sessionKey, JSON.stringify(mix)); } catch {}
}

function notify(message) {
  clearTimeout(noticeTimer);
  $("notice").textContent = message;
  $("notice").hidden = false;
  noticeTimer = setTimeout(() => $("notice").hidden = true, 5000);
}

function setIcon(el, image, label) {
  el.innerHTML = icon(image);
  el.setAttribute("aria-label", label);
  el.title = label;
}

// Grid and Mix share each channel's thumbnail. Request visible ones first and
// stagger new requests so opening a panel does not burst-load every profile.
const pendingAvatars = new Set();
const requestedAvatars = new Set();
let avatarTimer;
const avatarObserver = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) pendingAvatars.add(target);
    else pendingAvatars.delete(target);
  }
  if (!avatarTimer) loadNextAvatar();
}, { rootMargin: "48px" });

function loadNextAvatar() {
  avatarTimer = null;
  for (const img of pendingAvatars) {
    pendingAvatars.delete(img);
    avatarObserver.unobserve(img);
    if (!img.isConnected || !img.dataset.src) continue;
    img.src = img.dataset.src;
    if (requestedAvatars.has(img.src)) continue;
    requestedAvatars.add(img.src);
    avatarTimer = setTimeout(loadNextAvatar, 240);
    break;
  }
}

function sourceMarkup(mixer = false) {
  return `<div class="source">
    <div class="byline">
      <a class="owner" target="_blank" rel="noopener">
        <span class="avatar" aria-hidden="true"><span></span><img loading="lazy" decoding="async" fetchpriority="low" alt=""></span>
        <strong dir="auto"></strong>
      </a>
      ${mixer ? '<small class="local" hidden>Local · <span></span></small>' : ""}
    </div>
    <a class="original" target="_blank" rel="noopener"><span dir="auto"></span>${icon("link")}</a>
  </div>`;
}

// Attribution belongs to the current upload. The Sphere keeps its short camera labels.
function showCredit(c, [id, author]) {
  const credit = window.youtubeCredits?.[id];
  const name = credit?.name || author;
  const user = c.file ? c.file.name : credit?.handle || name;
  const title = credit?.title || "Watch on YouTube";
  c.creditName = user;
  for (const source of [c.tile, c.row]) {
    const owner = source.querySelector(".owner");
    const original = source.querySelector(".original");
    const avatar = owner.querySelector("img");
    owner.querySelector("strong").textContent = user;
    owner.title = c.file ? user : name === user ? name : name + " · " + user;
    if (c.file) owner.removeAttribute("href");
    else owner.href = "https://www.youtube.com/watch?v=" + id;
    owner.querySelector(".avatar span").textContent = Array.from(c.file ? user : name)[0]?.toUpperCase() || "•";
    const src = c.file ? "" : credit?.avatar || "";
    if (avatar.dataset.src !== src) {
      avatarObserver.unobserve(avatar);
      pendingAvatars.delete(avatar);
      avatar.classList.remove("loaded");
      avatar.removeAttribute("src");
      avatar.dataset.src = src;
      avatar.onload = () => avatar.classList.toggle("loaded", avatar.naturalWidth > 0);
      avatar.onerror = () => avatar.classList.remove("loaded");
      if (src) avatarObserver.observe(avatar);
    }
    original.hidden = !!c.file;
    original.href = "https://www.youtube.com/watch?v=" + id;
    original.title = title;
    original.querySelector("span").textContent = title;
    original.setAttribute("aria-label", "Watch " + title + " on YouTube");
  }
  const key = c.i < 9 ? c.i + 1 : "Shift+" + (c.i - 8);
  c.choose.title = "Center camera " + c.number + " · " + user + " (" + key + ")";
  c.choose.setAttribute("aria-label", c.choose.title);
  c.range.setAttribute("aria-label", "Volume for " + user);
  c.row.querySelector(".solo").setAttribute("aria-label", "Solo " + user);
  c.row.querySelector(".minus").setAttribute("aria-label", "Delay " + user + " by 5 milliseconds");
  c.row.querySelector(".plus").setAttribute("aria-label", "Advance " + user + " by 5 milliseconds");
  for (const button of c.sounds) {
    const audible = button.classList.contains("audible");
    setIcon(button, audible ? "volume" : "mute", (audible ? "Mute " : "Unmute ") + user);
  }
}

function build(c) {
  const tile = c.tile = document.createElement("article");
  tile.className = "cam";
  tile.classList.toggle("sideways", c.id === concert.sideways);
  tile.innerHTML = `
    <div class="view">
      <button class="poster" data-number="${c.number}">
        <img alt="" src="${c.poster}">
        <span class="cover" aria-hidden="true"><span>${concert.artist}</span>${concert.title}</span>
        <span class="start">${icon("play")}</span>
      </button>
    </div>
    <div class="bar">
      <span class="index">${c.number}</span>
      ${sourceMarkup()}
      <span class="state"></span><button class="retry" hidden>Retry</button>
      <button class="sound"></button>
      <button class="choose">${icon("recenterIcon")}</button>
    </div>`;
  c.view = tile.querySelector(".view");
  c.choose = tile.querySelector(".choose");
  c.state = tile.querySelector(".state");
  c.retry = tile.querySelector(".retry");
  c.retry.onclick = () => retry(c);
  const img = tile.querySelector(".poster img");
  img.draggable = false;
  // Show the small thumbnail while the full poster is in flight.
  img.style.background = "center / cover url(https://i.ytimg.com/vi/" + c.id + "/mqdefault.jpg)";
  // Missing high-resolution thumbnails can load as a 120px placeholder.
  img.onload = () => { if (img.naturalWidth <= 120) fallbackPoster(); };
  img.onerror = fallbackPoster;
  function fallbackPoster() {
    img.onload = img.onerror = null;
    c.poster = "https://i.ytimg.com/vi/" + c.id + "/hqdefault.jpg";
    img.src = c.poster;
  }
  c.choose.onclick = () => {
    if (overview) setOverview(false);
    select(c.i);
  };
  tile.querySelector(".poster").onclick = c.choose.onclick;
  tile.addEventListener("keydown", e => {
    if (!overview && e.key === "Enter") activate(c.i);
  });
  tile.addEventListener("click", e => {
    if (!overview && !e.detail && e.target === tile) activate(c.i);
  });
  $("stage").append(tile);

  const row = c.row = document.createElement("div");
  row.className = "channel";
  row.innerHTML = `
    <span class="index">${c.number}</span>
    ${sourceMarkup(true)}
    <button class="sound"></button>
    <input type="range" min="0" max="100">
    <output class="level"></output>
    <button class="solo" title="Solo this camera">Solo</button>
    <div class="adjustment">
      <button class="minus">−</button>
      <output class="trim" title="Manual timing adjustment"></output>
      <button class="plus">+</button>
      <small class="timing"></small>
    </div>`;
  $("channels").append(row);
  c.range = row.querySelector("input");
  c.level = row.querySelector(".level");
  c.direction = row.querySelector(".local span");
  c.sounds = [row, tile].map(el => el.querySelector(".sound"));
  showCredit(c, sourceAt(c, 0));
  c.sounds.forEach(b => b.onclick = () => {
    if (muted || (solo !== -1 && solo !== c.i)) {
      muted = false;
      solo = -1;
      if (!c.volume) c.volume = c.oldVolume;
    } else {
      if (c.volume) c.oldVolume = c.volume;
      c.volume = c.volume ? 0 : c.oldVolume;
      solo = -1;
    }
    editMix();
  });
  c.range.oninput = () => {
    if (c.volume) c.oldVolume = c.volume;
    c.volume = Number(c.range.value);
    muted = false;
    solo = -1;
    editMix();
  };
  row.querySelector(".solo").onclick = () => {
    solo = solo === c.i ? -1 : c.i;
    muted = false;
    mix();
  };
  row.querySelector(".minus").onclick = () => trim(c, -1);
  row.querySelector(".plus").onclick = () => trim(c, 1);
}

// Changing the direction of view must never remount or seek an iframe.
function activate(index) {
  if (index === primary) toggle();
  else {
    select(index);
  }
}

function select(index, reframe = true) {
  primary = index;
  sphere.focus(index, reframe);
  followCenter(performance.now());
  $("aura").style.backgroundImage = 'url("' + cams[index].poster + '")';
  updateGuide();
  for (const c of cams) {
    const main = c.i === index;
    c.tile.classList.toggle("main", main);
    c.choose.setAttribute("aria-pressed", main);
    c.tile.setAttribute("aria-label", "Camera " + c.number + " · " + (overview ? c.creditName : c.title) + (main ? " · Main" : ""));
    c.tile.setAttribute("role", overview ? "article" : "button");
    c.tile.tabIndex = overview ? -1 : 0;
    // In the sphere each plane is a navigation target. The flat view
    // exposes individual native controls and the original video links.
    c.view.inert = !overview;
    const poster = c.tile.querySelector(".poster");
    poster?.setAttribute("aria-label", "Center " + c.title);
  }
}

function setOverview(show) {
  overview = show;
  mainView.classList.toggle("overview", show);
  const button = $("mosaic");
  button.setAttribute("aria-pressed", show);
  button.setAttribute("aria-label", show ? "Sphere" : "Grid");
  button.title = (show ? "Sphere" : "Grid with YouTube controls") + " (V)";
  button.innerHTML = icon(show ? "focus" : "grid") + "<span>" + (show ? "Sphere" : "Grid") + "</span>";
  sphere.enable(!show);
  select(primary, false);
  revealControls();
}

function requested(c) {
  if (solo === -1) return c.volume;
  if (solo !== c.i) return 0;
  return mixMode === "center" ? CENTER_LEVEL : c.volume || c.oldVolume;
}

function gain(c) { return muted ? 0 : requested(c); }

function showLevel(c) {
  c.range.value = c.volume;
  fill(c.range);
  c.level.textContent = gain(c);
}

// A camera change redistributes a fixed amount of volume. Interpolate
// from the current mix so a second turn can interrupt an ongoing fade.
function followCenter(now) {
  if (mixMode !== "center") return;
  const live = running && !preparing && !openingMix && !muted && solo === -1;
  const available = c => c?.ready && c.active && c.locked && !c.error;
  let next = primary;
  if (live && !available(cams[next])) {
    // Keep the previous lead while the new angle buffers or falls outside
    // its recording. Fall back to the first synchronized source if needed.
    next = available(cams[featured]) ? featured : cams.find(available)?.i ?? next;
  }
  if (next !== featured) {
    fade = live && available(cams[featured])
      ? { start: now, from: cams.map(c => c.volume) } : null;
    featured = next;
  } else if (!fade) return;
  const progress = fade && live ? clamp((now - fade.start) / FADE_MS, 0, 1) : 1;
  const amount = progress * progress * (3 - 2 * progress);
  for (const c of cams) {
    const target = c.i === featured ? CENTER_LEVEL : ROOM_LEVEL;
    const start = fade ? fade.from[c.i] : target;
    const level = Math.round(start + (target - start) * amount);
    if (c.volume === level) continue;
    c.volume = level;
    showLevel(c);
    sound(c);
  }
  if (progress === 1) fade = null;
}

function preset(mode) {
  mixMode = mode;
  solo = -1;
  fade = null;
  featured = mode === "center" ? primary : -1;
  for (const c of cams) {
    if (mode === "center") c.volume = c.i === featured ? CENTER_LEVEL : ROOM_LEVEL;
    else if (mode === "custom") c.volume = c.customVolume;
    else c.volume = c.i === 0 ? 85 : mode === "crowd" && c.i === 2 ? 12 : 0;
    c.oldVolume = c.volume || (c.i === 0 ? 85 : 12);
  }
  mix();
}

function editMix() {
  mixMode = "custom";
  fade = null;
  for (const c of cams) c.customVolume = c.volume;
  save();
  mix();
}

function sound(c) {
  if (c.preroll || !c.ready || c.error) return;
  const level = running && !preparing && !openingMix && c.active && c.locked
    ? Math.round(gain(c) * stadiumGain) : 0;
  const previous = c.lastGain;
  if (previous === level) return;
  c.lastGain = level;
  if (!level) return c.player.mute();
  c.player.setVolume(level);
  if (!previous) c.player.unMute();
}

function mix() {
  $("centerInfo").hidden = mixMode !== "center";
  $("centerSound").hidden = mixMode !== "center" || muted || solo !== -1;
  presets.forEach(button => button.setAttribute("aria-pressed", button.dataset.mix === mixMode));
  cams.forEach(c => {
    // A global mute keeps the timebase intact. Only move a player when it
    // enters or leaves the mix, never during a volume fade or a camera cut.
    const shift = mixMode === "center" || requested(c) ? c.audioMs / 1000 : 0;
    if (c.shift !== shift) {
      c.shift = shift;
      if (started || c.ready) align(c);
    }
    sound(c);
    const level = gain(c);
    c.row.querySelector(".timing").textContent = !c.i ? "Reference" : shift ? "+" + c.audioMs + " ms auto" : "";
    showLevel(c);
    c.row.querySelector(".solo").setAttribute("aria-pressed", solo === c.i);
    c.row.querySelector(".trim").textContent = (c.trim > 0 ? "+" : "") + Math.round(c.trim * 1000) + " ms";
    c.sounds.forEach(b => {
      b.classList.toggle("audible", level > 0);
      setIcon(b, level ? "volume" : "mute", (level ? "Mute " : "Unmute ") + c.creditName);
    });
  });
  updateMuteButton();
}

function updateJoin() {
  if (started) return;
  const button = $("join"), ready = cams.filter(warmed).length;
  const loading = !openedAsFile && !apiFailed && ready < cameraCount;
  const text = loading ? "Loading cameras" : muted ? "Step inside muted" : "Step inside";
  const label = button.querySelector("span");
  button.classList.toggle("loading", loading);
  button.style.setProperty("--ready", ready / cameraCount * 100 + "%");
  if (label.textContent !== text) label.textContent = text;
}

function updateMuteButton() {
  const quiet = muted;
  setIcon($("silence"), quiet ? "mute" : "volume", (quiet ? "Unmute" : "Mute") + " mix (M)");
  updateJoin();
}

function localTime(c) {
  return time + c.offset + c.trim + c.shift;
}
function covered(c) { return localTime(c) >= 0 && localTime(c) < c.length - 0.15; }

function updateGuide() {
  const selected = cams[primary];
  const status = selected.state.textContent;
  const caption = selected.number + "   " + selected.title + (status ? " · " + status : "");
  if ($("currentCam").textContent !== caption) $("currentCam").textContent = caption;
  $("centerRetry").hidden = !selected.error;
}

function display() {
  if (!scrubbing) {
    $("position").value = time;
    fill($("position"));
    $("elapsed").textContent = clock(time);
  }
  let playing = 0, locked = 0, expected = 0;
  for (const c of cams) {
    if (covered(c)) expected++;
    let label = "";
    c.retry.hidden = !c.error;
    if (c.error) label = "";
    else if (started && !c.ready) label = c.player ? "Loading" : "";
    else if (started && localTime(c) < 0) label = "Starts in " + Math.ceil(-localTime(c)) + "s";
    else if (started && !covered(c)) label = "Ended";
    else if (preparing) label = c.parked ? "Ready" : "Preparing";
    else if (running && c.player.getPlayerState() === PLAYING) {
      playing++;
      if (c.locked) locked++;
      else label = "Syncing";
    }
    else if (running && holding && c !== reference) label = "Waiting";
    else if (running) label = c.blocked || c.player.getPlayerState() === PAUSED ? "Press ▶" : "Loading";
    if (c.state.textContent !== label) {
      c.state.textContent = label;
    }
  }
  updateGuide();
  $("count").textContent = running ? playing + " of " + cameraCount + " playing" : cameraCount + " cameras";
  const status = $("syncStatus");
  status.hidden = !running;
  status.textContent = preparing || openingMix ? "Preparing " + expected + " cameras"
    : holding ? "Waiting for 01" : locked + "/" + expected + " in sync";
  status.classList.toggle("pending", preparing || locked < expected);
  const joining = running && reference && locked < expected && performance.now() - launchedAt < 5500;
  const syncing = preparing || openingMix || joining;
  const loading = $("loading");
  loading.hidden = !pendingPlay && !syncing;
  if (!loading.hidden) {
    const count = preparing ? cams.filter(c => c.active && c.parked).length : locked;
    const text = syncing ? "Syncing cameras · " + count + "/" + expected : "Starting";
    if (loading.textContent !== text) loading.textContent = text;
  }
  $("launch").hidden = loading.hidden;
  if (!started) {
    const prepared = cams.filter(c => !c.error && warmed(c)).length;
    const failed = cams.filter(c => c.error || (!c.file && apiFailed)).length;
    const status = pendingPlay ? "Connecting…" :
      failed ? prepared + " ready · " + failed + " unavailable" :
      prepared === cameraCount ? "" :
      "Loading cameras · " + prepared + "/" + cameraCount;
    if ($("preload").textContent !== status) $("preload").textContent = status;
    $("join").disabled = pendingPlay;
    updateJoin();
  }
}

function unlock(c) {
  c.locked = false;
  c.good = c.bad = 0;
  sound(c);
}

// Before the first play, YouTube players buffer and park behind the poster.
function warming(c) { return !started && !running && !c.file; }
function warmed(c) {
  return c.file || c.error || c.blocked || c.parked ||
    c.ready && (!covered(c) || performance.now() > c.warmBy);
}

function park(c) {
  if (!c.ready || !preparing && !warming(c) || c.parked) return;
  c.player.pauseVideo();
  c.player.seekTo(localTime(c), true);
  c.parking = true;
  c.checkAfter = performance.now() + 170;
}

// Warm up each visible player muted. Park on the requested frame before
// releasing the group. A slow or blocked video may still join afterwards.
function prepare(c) {
  const slack = c.parked ? 0.035 : 0.012;
  c.warmBy = performance.now() + 8000;
  c.nudgeAt = performance.now() + 700;
  c.parked = c.parking = false;
  c.active = covered(c);
  c.blocked = false;
  c.lastSeek = -Infinity;
  unlock(c);
  if (!c.ready) return;
  if (!c.active) return c.player.pauseVideo();
  const state = c.player.getPlayerState();
  if (state === PAUSED && Math.abs(c.player.getCurrentTime() - localTime(c)) < slack) {
    c.parked = true;
  } else if (state === PAUSED || state === PLAYING) {
    park(c);
  } else {
    c.player.seekTo(localTime(c), true);
    c.player.playVideo();
  }
}

// The first start only waits for camera 01. Seeking waits for the group.
function prepareGroup(first = false) {
  preparing = true;
  eager = first;
  sphere.pauseAuto(true);
  openingMix = false;
  followCenter(performance.now());
  holding = false;
  deadline = performance.now() + 5500;
  reference = null;
  cams.forEach(prepare);
  display();
}

function parkGroup(group, now) {
  for (const c of group) {
    if (!c.ready || c.parked) continue;
    if (c.player.getPlayerState() === PLAYING) {
      if (!c.parking || now > c.checkAfter) park(c);
    } else if (c.player.getPlayerState() === PAUSED && now >= c.checkAfter) {
      const delta = c.player.getCurrentTime() - localTime(c);
      if (Math.abs(delta) < 0.035) c.parked = true;
      else park(c);
    } else if (!c.blocked && now > c.nudgeAt && now < c.warmBy &&
        [-1, 5].includes(c.player.getPlayerState())) {
      // YouTube's mobile player can drop the first play request. Ask again.
      c.nudgeAt = now + 700;
      c.player.playVideo();
    }
  }
}

function releaseGroup(now) {
  const group = cams.filter(c => c.active && !c.error);
  parkGroup(group, now);
  const ready = group.filter(c => c.ready && !c.blocked);
  if (!ready.length && now < deadline) return;
  const leadReady = eager && group.includes(cams[0]) && cams[0].parked;
  if (now < deadline && !leadReady && group.some(c => !c.parked && !c.blocked)) return;
  preparing = false;
  if (ready.length) sphere.pauseAuto(false);
  openingMix = mixMode === "center" && solo === -1;
  revealControls();
  reference = ready.includes(cams[0]) ? cams[0] : null;
  launchedAt = lastTick = now;
  mixBy = now + (eager ? 400 : 1600);
  awaitingClock = true;
  for (const c of ready) {
    c.parking = false;
    c.checkAfter = now + 100;
    c.player.playVideo();
  }
  if (!ready.length) {
    toggle();
    notify(cams.some(c => !c.file && c.error === 153)
      ? "YouTube needs the site’s referrer. Allow referrers for this site and reload."
      : "No cameras could start. Press play to retry.");
  } else if (!reference && gain(cams[0])) notify("Camera 01 isn’t ready yet. Select Solo to hear another camera.");
}

function align(c) {
  if (preparing || warming(c)) return prepare(c);
  if (!c.ready || c.error) return;
  c.active = covered(c);
  c.blocked = false;
  c.lastSeek = -Infinity;
  unlock(c);
  if (!c.active) return c.player.pauseVideo();
  if (!running && c.player.getPlayerState() !== PAUSED) {
    c.player.cueVideoById({videoId: c.source[0], startSeconds: localTime(c)});
    return;
  }
  c.checkAfter = performance.now() + 160;
  c.player.seekTo(localTime(c) + (running && c !== reference ? c.lead : 0), true);
  if (running) c.player.playVideo();
}

// A channel can use a second recording from this performance at one end
// of the song. Keep mix settings and local file matching on the channel.
function sourceAt(c, position = time) {
  if (c.cut && !c.file) {
    const extra = position < c.cut.at ? c.cut.before : c.cut.after;
    if (extra) return extra;
  }
  return recordings[c.i];
}

function useSource(c, source) {
  c.source = source;
  const [id, author, title, offset, length] = source;
  Object.assign(c, { author, title, offset, length });
  c.tile.classList.toggle("portrait", id === concert.portrait);
  showCredit(c, source);
  c.tile.setAttribute("aria-label", "Camera " + c.number + " · " + (overview ? c.creditName : title) + (c.i === primary ? " · Main" : ""));
}

function mount(c) {
  useSource(c, sourceAt(c));
  c.ready = false;
  c.error = 0;
  c.lastGain = undefined;
  const events = {
    onReady({target}) {
      if (target !== c.player) return;
      c.ready = true;
      target.getIframe().title = c.file?.name || window.youtubeCredits?.[c.source[0]]?.title || c.author;
      // YouTube initially reports whole seconds. A rounded-up duration
      // could let an outgoing source end before its planned handoff.
      const length = target.getDuration();
      if (length > 0) c.length = c.file || !c.cut ? length : Math.min(c.length, length);
      sound(c);
      align(c);
      display();
    },
    onAutoplayBlocked({target}) {
      if (target !== c.player) return;
      c.blocked = true;
    },
    onStateChange({data, target}) {
      if (target !== c.player || !c.ready) return;
      if (data !== PLAYING) {
        if (data === BUFFERING || data === PAUSED || data === 0) unlock(c);
        return;
      }
      c.blocked = false;
      if (!running && !warming(c) || !covered(c)) return target.pauseVideo();
      if (preparing || warming(c)) {
        c.parked = false;
        park(c);
      } else {
        c.checkAfter = Math.max(c.checkAfter, performance.now() + 90);
      }
    },
    onError({data, target}) {
      if (target !== c.player) return;
      c.error = data;
      c.locked = c.ready = false;
      // Retry a transient HTML5 playback failure once, without restarting
      // the other cameras. Keep the manual retry available on failure.
      if (!c.file && data === 5 && !c.retried) {
        c.retried = true;
        setTimeout(() => {
          if (c.player === target && c.error === 5) retry(c);
        }, 950);
      }
      c.retry.title = "Retry camera " + c.number + (c.file ? " · File error " : " · YouTube error ") + data;
      if (c.file) notify("Can’t play camera " + c.number + ". Choose another file in Mix.");
      display();
    },
  };
  if (c.file) {
    c.player = createLocalPlayer(c, c.file, stereo.resume(), stereo.input(c), events);
    return;
  }
  if (!apiReady) return loadAPI();
  const placeholder = document.createElement("div");
  if (started) c.view.replaceChildren(placeholder);
  else c.view.prepend(placeholder);
  c.events = events;
  c.player = youtube(placeholder, c.source[0], localTime(c), events);
}

function youtube(placeholder, videoId, start, events) {
  return new YT.Player(placeholder, {
    videoId,
    playerVars: { origin: location.origin, hl: "en", playsinline: 1, start: Math.max(0,Math.floor(start)), rel: 0 },
    events
  });
}

function cancelCut(c) {
  if (!c.next) return;
  c.next.player.destroy();
  c.next.host.remove();
  c.next = null;
}

// Start the next angle silently in the overlap. Reuse the same clock
// correction as the visible players, then hand over the existing channel.
function rollCut(c, now) {
  if (!c.cut || c.file || !c.player || c.source !== sourceAt(c, 0)) return;
  const source = sourceAt(c, duration);
  const [id, author, , offset, length] = source;
  if (time < c.cut.at - 6 || time + offset + c.trim < 0) return;
  if (!c.next) {
    const host = document.createElement("div");
    host.inert = true;
    host.className = "preroll";
    const slot = host.appendChild(document.createElement("div"));
    c.view.append(host);
    const take = c.next = {
      host, preroll: true, offset, length, shift: 0, trim: c.trim,
      lead: .055, lastSeek: -Infinity, checkAfter: 0, good: 0, bad: 0,
      volume: ROOM_LEVEL, i: c.i
    };
    take.player = youtube(slot, id, localTime(take), {
      ...c.events,
      onReady({target}) {
        if (c.next !== take) return;
        take.ready = true;
        target.mute();
        target.getIframe().title = window.youtubeCredits?.[id]?.title || author;
        target.seekTo(localTime(take), true);
        target.playVideo();
      }
    });
    return;
  }
  const next = c.next;
  next.trim = c.trim;
  const playing = next.ready && next.player.getPlayerState() === PLAYING;
  if (playing) correct(next, now);
  if (time < c.cut.at) return;
  if (!playing || !next.locked || Math.abs(next.player.getCurrentTime() - localTime(next)) > .022) {
    if (covered(c)) return;
    // A stalled or blocked incoming video still has the normal Retry path.
    return retry(c);
  }
  if (c.ready) c.player.mute();
  c.player.destroy();
  // Moving a live iframe in the DOM reloads it. Reveal it in place.
  next.host.inert = false;
  next.host.className = "";
  useSource(c, source);
  Object.assign(c, {
    player: next.player, next: null, lead: next.lead, lastSeek: next.lastSeek,
    active: true, ready: true, locked: true, good: 2, bad: 0, error: 0,
    blocked: false, retried: false, lastGain: 0
  });
  sound(c);
}

// A file takes the place of a complete recording, including its picture.
// Its timeline uses the same start and percussion offsets as the original.
function setFiles(changes, skipped = 0) {
  if (changes.size && pendingPlay) cancelPending();
  if (changes.size && running) toggle();
  for (const [c, file] of changes) {
    cancelCut(c);
    c.player?.destroy();
    c.player = null;
    c.file = file;
    useSource(c, sourceAt(c));
    c.lead = file ? .008 : .055;
    c.active = c.ready = c.locked = c.blocked = false;
    c.retried = false;
    c.error = 0;
    c.row.querySelector(".local").hidden = !file;
    c.row.querySelector(".local").title = file?.name || "";
    c.row.querySelector(".timing").hidden = !!file;
    stereo.update(c);
    if ((started && file) || (!started && !file && apiReady)) mount(c);
    if (started && !file) {
      // Leave YouTube's first seek to the group warm-up at the next Play.
      const preview = new Image();
      preview.src = c.poster;
      preview.alt = c.title;
      preview.className = "poster";
      c.view.replaceChildren(preview);
    }
  }
  const count = cams.filter(c => c.file).length;
  $("restore").hidden = !count;
  $("fileStatus").textContent = skipped ? skipped + " skipped. Use " + fileRange + "."
    : count ? count + " of " + cameraCount + " local" : "Files stay on this device.";
  $("stereoInfo").hidden = !!count;
  $("localStereoInfo").hidden = !count;
  display();
}

$("addFiles").onclick = () => {
  stereo.resume();
  $("localFiles").click();
};
$("localFiles").onchange = e => {
  const changes = new Map();
  for (const file of e.target.files) {
    const number = file.name.match(/^(?:cam(?:era)?[ _-]*)?(\d{1,2})(?:[. _-]|$)/i);
    const c = cams.find(c => file.name.includes(c.id)) || (number && cams[+number[1] - 1]);
    if (c && !changes.has(c) && (!file.type || file.type.startsWith("video/"))) changes.set(c, file);
  }
  setFiles(changes, e.target.files.length - changes.size);
  e.target.value = "";
};
$("restore").onclick = () => setFiles(new Map(cams.filter(c => c.file).map(c => [c, null])));

function retry(c) {
  cancelCut(c);
  c.player?.destroy();
  mount(c);
}

function resetCuts() {
  for (const c of cams) {
    if (!c.cut) continue;
    cancelCut(c);
    if (c.player && c.source !== sourceAt(c)) retry(c);
  }
}

function jump(seconds) {
  time = clamp(seconds, 0, duration);
  resetCuts();
  lastTick = performance.now();
  if (running) prepareGroup();
  else if (started) cams.forEach(align);
  display();
}

function trim(c, delta) {
  c.trim = clamp(Math.round(c.trim * 1000 + delta * 5) / 1000, -30, 30);
  save();
  // Moving the origin of the clock already shifts the other players.
  if (c !== reference || !running) align(c);
  mix();
  display();
}

function loadAPI() {
  if (openedAsFile || $("ytApi")) return;
  apiFailed = false;
  const script = document.createElement("script");
  script.id = "ytApi";
  script.src = "https://www.youtube.com/iframe_api";
  script.onerror = () => {
    apiFailed = true;
    script.remove();
    clearTimeout(apiTimer);
    cancelPending();
    notify("Couldn’t connect to YouTube. Check your connection and press play again.");
  };
  apiTimer = setTimeout(() => {
    if (apiReady) return;
    apiFailed = true;
    script.remove();
    cancelPending();
    notify("YouTube is taking too long. Press play to retry.");
  }, 12000);
  document.head.append(script);
}

// A file: page cannot supply the HTTP referrer YouTube requires. Check
// Parallel's own icon before switching to the server, even if the port
// is in use by another project. Never send the file path to localhost.
function openServer() {
  const link = $("serverLink");
  const icon = new Image();
  const timeout = setTimeout(finish, 2200);
  function finish() {
    clearTimeout(timeout);
    icon.onload = icon.onerror = null;
    if (icon.naturalWidth === 42 && icon.naturalHeight === 32 && !cams.some(c => c.file)) {
      location.replace(link.href + "?song=" + song);
    } else if (!$("mix").open) {
      $("localStart").showModal();
    }
  }
  icon.onload = icon.onerror = finish;
  icon.referrerPolicy = "no-referrer";
  icon.src = link.href + "parallel.svg?check=" + Date.now();
}

$("useLocal").onclick = () => {
  $("localStart").close();
  $("mixToggle").click();
};

// Buffer muted players while the listener chooses a concert.
// Nothing advances the song clock until a playback control is used.
function cancelPending() {
  pendingPlay = false;
  updateTransport();
  display();
}

function updateTransport() {
  const playing = running || pendingPlay;
  setIcon($("toggle"), playing ? "pause" : "play", playing ? "Pause all" : "Play all");
  setIcon($("mixPlay"), playing ? "pause" : "play", playing ? "Pause all" : "Play all");
}

function toggle() {
  stereo.stopTest();
  if (pendingPlay) return cancelPending();
  if (!running && !apiReady && cams.some(c => !c.file)) {
    if (openedAsFile) {
      $("mix").close();
      $("localStart").showModal();
      return;
    }
    pendingPlay = true;
    updateTransport();
    display();
    loadAPI();
    return;
  }
  running = !running;
  revealControls();
  updateTransport();
  if (running) {
    if (cams.some(c => c.file) || !$("about").hidden && $("personalVideo").hasAttribute("src")) stereo.resume();
    const replay = time >= duration - 0.1;
    if (replay) time = 0;
    resetCuts();
    // A new concert or replay starts in Auto. Resuming keeps the listener's mode.
    if (!started || replay) {
      finishIntro?.();
      sphere.startAuto();
    }
    const first = !started;
    if (first) {
      started = true;
      mainView.classList.add("started");
      mainView.classList.remove("welcome");
      if ($("contact").matches(":popover-open")) $("contact").hidePopover();
      $("byline").removeAttribute("popovertarget");
      about.labelByline();
      $("stage").inert = false;
      for (const c of cams) c.view.querySelector(".poster")?.remove();
      if (!$("mix").open) $("toggle").focus({preventScroll:true});
    }
    for (const c of cams) {
      if (!c.player) mount(c);
      else if (c.error && !c.file) retry(c);
    }
    prepareGroup(first);
    // Launch parked players inside the click that asked for sound.
    if (first) releaseGroup(performance.now());
  } else {
    sphere.pauseAuto(true);
    preparing = false;
    openingMix = false;
    followCenter(performance.now());
    for (const c of cams) {
      cancelCut(c);
      unlock(c);
      if (c.ready) c.player.pauseVideo();
    }
  }
  display();
}

let correctionFrame = -1, seeksThisFrame = 0;
function correct(c, now) {
  if (now < c.checkAfter) return;
  const error = c.player.getCurrentTime() - localTime(c);
  const distance = Math.abs(error);
  // Tighter lock for a second microphone. Hysteresis avoids chopping the
  // ambience on small fluctuations in YouTube's reported play position.
  const tolerance = requested(c) ? (c.locked ? 0.022 : 0.015) : 0.055;
  if (distance <= tolerance) {
    c.bad = 0;
    if (++c.good >= 2 && !c.locked) {
      c.locked = true;
      sound(c);
    }
    return;
  }

  c.good = 0;
  if (++c.bad < 3 && distance < 0.14) return;
  const stagger = cameraCount > 9 && !c.file;
  // A continuing small error is usually seek latency. Learn it per player,
  // without learning from a long network stall or a newly unbuffered seek.
  if (!stagger && c.bad === 3 && now - c.lastSeek < 550 && distance < .16) {
    c.lead = clamp(c.lead - error * .7, 0, .145);
  }
  if (now - c.lastSeek < 420 && distance < 0.25) return;
  unlock(c);
  // With eleven simultaneous streams, issuing all drift corrections in
  // one frame can leave the whole audience mix buffering at once.
  if (stagger) {
    if (correctionFrame !== now) {
      correctionFrame = now;
      seeksThisFrame = 0;
    }
    if (seeksThisFrame >= 2) return;
    seeksThisFrame++;
  }
  if (stagger && now - c.lastSeek < 850 && distance < 0.16) {
    c.lead = clamp(c.lead - error * 0.7, 0, 0.145);
  }
  c.lastSeek = now;
  c.checkAfter = now + 180;
  c.player.seekTo(Math.min(c.length - 0.05, localTime(c) + c.lead), true);
}

// Camera 01 owns the song clock. A follower can seek itself into place,
// but its buffering, mix level and framing never move the reference.
function followMusic(active, now) {
  if (reference && reference !== cams[0]) {
    if (cams[0].locked && active.includes(cams[0])) reference = cams[0];
    else if (!active.includes(reference) || !covered(reference)) reference = null;
  }
  const master = reference || cams[0];
  const elapsed = (now - lastTick) / 1000;
  const playing = active.includes(master);
  const progress = playing ? master.player.getCurrentTime() - localTime(master) : 0;
  if (reference && (!master.ready || master.blocked || !covered(master))) reference = null;

  // If the reference stalls mid-song, keep any already synchronized
  // microphones on the running clock. Camera 01 can rejoin like a late start.
  if (reference && !playing && !awaitingClock && !holding &&
      active.some(c => c.locked && requested(c))) reference = null;

  if (reference && !playing) {
    // Mute the mix immediately. Pause video only for an extended stall.
    if (!holding) {
      for (const c of active) if (c.locked && requested(c)) unlock(c);
      // The first PLAYING event can arrive after 250 ms even when the
      // players started together. Don't pause and re-seek the other cameras
      // while YouTube is still reporting the initial frame.
      if (elapsed < (awaitingClock ? 0.9 : 0.25)) return false;
      holding = true;
      for (const c of cams) {
        if (c === master || !c.ready || !c.active) continue;
        unlock(c);
        c.player.pauseVideo();
      }
    }
    if (elapsed < 3) return false;
    reference = null;
    notify("Camera 01 stopped. The others are still in sync. Select Solo to hear another camera.");
  }

  // A stale position after a seek must not rewind the entire group.
  if (reference && awaitingClock && (progress < -0.06 || progress > elapsed + 0.15)) {
    if (now - launchedAt < 900) return false;
    reference = null;
  }
  // A late 01 is a follower until it catches up with the current position.
  if (!reference && playing && Math.abs(progress - elapsed) <= 0.025) reference = master;
  if (reference) {
    time = clamp(time + progress, 0, duration);
    if (!master.locked) {
      master.locked = true;
      sound(master);
    }
  } else if (!holding && active.length && !awaitingClock) {
    // If 01 fails to load, keep the available cameras usable until retry.
    time += elapsed;
  }
  if (holding) {
    holding = false;
    for (const c of cams) if (c !== master && c.active) align(c);
  }
  awaitingClock = false;
  lastTick = now;
  return true;
}

function tick() {
  const now = performance.now();
  if (!running) {
    if (started) return;
    parkGroup(cams.filter(c => c.active && !c.error && warming(c)), now);
    if (now - lastDisplay >= 100) {
      display();
      lastDisplay = now;
    }
    return;
  }
  if (preparing) {
    releaseGroup(now);
  } else {
    const active = cams.filter(c => c.ready && c.active && c.player.getPlayerState() === PLAYING);
    if (!active.length && !holding && now - launchedAt > 1500 &&
        cams.every(c => !c.active || c.error || c.blocked)) {
      toggle();
      notify("Playback was blocked. Press play to retry.");
      return;
    }
    if (!followMusic(active, now)) {
      if (now - lastDisplay >= 100) {
        display();
        lastDisplay = now;
      }
      return;
    }
    if (time >= duration) {
      time = duration;
      toggle();
      return;
    }
    for (const c of cams) rollCut(c, now);
    const selected = cams[primary];
    if (!sphere.automatic && selected.active && !covered(selected)) {
      const fallback = active.find(covered);
      if (fallback) select(fallback.i);
    }
    for (const c of cams) {
      if (!c.ready) continue;
      if (covered(c) !== c.active) align(c);
      else if (c !== reference && active.includes(c)) correct(c, now);
    }
    // Give the other microphones time to lock before opening the mix.
    // Otherwise the reference briefly plays at full lead level on its own.
    if (openingMix && (mixMode !== "center" || now >= mixBy ||
        cams.every(c => !c.active || c.error || c.blocked || c.locked))) {
      openingMix = false;
      cams.forEach(sound);
    }
    followCenter(now);
  }
  if (now - lastDisplay >= 100) {
    display();
    lastDisplay = now;
  }
}

const stereo = createStereo(cams);
setupConcert(songFromURL());
$("toggle").onclick = $("tourPlay").onclick = toggle;
$("mixPlay").onclick = $("join").onclick = toggle;
$("centerRetry").onclick = () => retry(cams[primary]);
$("mosaic").onclick = () => setOverview(!overview);
$("back").onclick = () => jump(time - 5);
$("next").onclick = () => jump(time + 5);
$("align").onclick = () => {
  if (started) {
    jump(time);
    if (!running) notify("Cameras will sync when playback resumes.");
  } else notify("Cameras sync when playback starts.");
};
$("silence").onclick = () => {
  stereo.stopTest();
  muted = !muted;
  mix();
};
$("width").oninput = () => {
  stereo.setWidth(Number($("width").value) / 100);
  $("widthValue").value = $("width").value + "%";
  fill($("width"));
};
$("width").oninput();
$("stereoTest").onclick = () => {
  if (pendingPlay) cancelPending();
  if (running) toggle();
  $("mix").close();
  if (overview) setOverview(false);
  if (+$("zoom").value > 130) sphere.reset();
  stereo.test();
};
$("stopTest").onclick = stereo.stopTest;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stereo.stopTest();
});
presets.forEach(button => button.onclick = () => preset(button.dataset.mix));
$("mixToggle").onclick = () => {
  stereo.stopTest();
  $("mix").showModal();
  $("mixToggle").setAttribute("aria-expanded", true);
};
$("mix").onclose = () => $("mixToggle").setAttribute("aria-expanded", false);
$("closeMix").onclick = $("doneMix").onclick = () => $("mix").close();
$("mix").onclick = e => {
  if (e.target === $("mix") && e.clientX < $("mix").getBoundingClientRect().left) $("mix").close();
};
$("reset").onclick = () => {
  muted = false;
  $("width").value = $("width").defaultValue;
  $("width").oninput();
  preset("center");
  for (const c of cams) {
    if (!c.trim) continue;
    c.trim = 0;
    if (c !== reference || !running) align(c);
  }
  save();
  mix();
};
$("position").oninput = e => {
  scrubbing = true;
  fill(e.target);
  $("elapsed").textContent = clock(Number(e.target.value));
};
$("position").onchange = e => {
  scrubbing = false;
  jump(Number(e.target.value));
};
$("fullscreen").hidden = !document.fullscreenEnabled;
$("fullscreen").onclick = () => document.fullscreenElement
  ? document.exitFullscreen() : document.documentElement.requestFullscreen();
document.addEventListener("fullscreenchange", () => {
  const full = !!document.fullscreenElement;
  setIcon($("fullscreen"), full ? "exit" : "full", full ? "Exit full screen (F)" : "Full screen (F)");
  revealControls();
});

let idleTimer;
function revealControls() {
  mainView.classList.remove("quiet");
  clearTimeout(idleTimer);
  if (!running || overview || preparing) return;
  idleTimer = setTimeout(() => {
    if (!$("mix").open && !$("songMenu").matches(":popover-open") && !scrubbing) mainView.classList.add("quiet");
  }, 4000);
}
for (const event of ["pointermove", "pointerdown", "focusin", "keydown", "wheel"]) {
  document.addEventListener(event, revealControls, { passive: true });
}
document.addEventListener("keydown", e => {
  if ($("localStart").open || $("songMenu").matches(":popover-open")) return;
  if (e.key === "Escape" && !$("mix").open && !$("about").hidden) return about.close();
  if (e.code === "Space" && e.target.closest("button:not(#toggle,#mixPlay)")) return;
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches("textarea,select")) return;
  if (e.target.matches("input") && e.target.type !== "range") return;
  if (e.key === "Escape" && stereo.testing) return stereo.stopTest();
  if (!started && !["Space", "KeyM"].includes(e.code)) return;
  if (!$("mix").open) {
    if (!overview && e.key.toLowerCase() === "a" && !e.repeat) $("autoMode").click();
    if (!overview && ["+", "=", "-", "0"].includes(e.key)) {
      e.preventDefault();
      if (e.key === "0") sphere.reset();
      else sphere.zoomBy(e.key === "-" ? -1 : 1);
      return;
    }
    if (overview && e.key === "Escape") setOverview(false);
    const number = e.shiftKey && /^Digit[12]$/.test(e.code) ? 9 + Number(e.code.at(-1))
      : /^[1-9]$/.test(e.key) ? Number(e.key) : 0;
    if (number && number <= cameraCount) {
      if (overview) setOverview(false);
      select(number - 1);
    }
    const arrows = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] };
    if (!e.target.matches("input") && Object.hasOwn(arrows, e.key)) {
      e.preventDefault();
      if (overview) setOverview(false);
      sphere.move(...arrows[e.key]);
    }
    if (e.key.toLowerCase() === "v" && !e.repeat) setOverview(!overview);
    if (e.key.toLowerCase() === "f" && !e.repeat && document.fullscreenEnabled) $("fullscreen").click();
  }
  if (e.code === "Space" && !e.repeat) {
    e.preventDefault();
    toggle();
  }
  if (e.key.toLowerCase() === "m") $("silence").click();
  if (e.key.toLowerCase() === "r") $("align").click();
});
window.onYouTubeIframeAPIReady = () => {
  apiReady = true;
  apiFailed = false;
  clearTimeout(apiTimer);
  if (pendingPlay) {
    pendingPlay = false;
    toggle();
  } else if (!started) cams.filter(c => !c.player && !c.file).forEach(mount);
};
if (openedAsFile) openServer();
else loadAPI();
const about = createAbout();
setInterval(() => { tick(); about.update(); }, 50);
