"use strict";

// Camera 12 is a guest of the concert clock. It never seeks a concert
// player or joins the normal mixer, even when a recording is present.
function createAbout() {
  const layer = $("about"), frame = $("extraAngle"), video = $("personalVideo");
  const button = $("aboutToggle");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let config, host, transition;
  const controls = $("personalTools"), offsetBox = $("personalOffset");
  let preview = "", offset = 0;
  let failed = false, blocked = false, trying = false;
  let mic, audio, levelsAt = 0, lastGain = -1;
  let epoch = 0, unseekableSince = 0;
  let introOpen = false;

  // The stage is inert before the first play. Open it for the credit links
  // while keeping the cameras themselves out of the tab order.
  function openIntro(show) {
    if (introOpen === show) return;
    introOpen = show;
    $("stage").inert = !show && !started;
    for (const c of cams) {
      c.tile.tabIndex = show || overview ? -1 : 0;
      c.tile.querySelector(".bar").inert = show;
    }
  }
  function setConcert() {
    config = creator.performances[song] || {};
    if (preview) URL.revokeObjectURL(preview);
    preview = "";
    $("personalFile").value = "";
    offset = Number(config.offset) || 0;
    reloadTake();
  }

  const signature = $("signature");
  if (creator.name) {
    const name = document.createElement(creator.url ? "a" : "strong");
    name.textContent = creator.name;
    if (creator.url) {
      name.href = creator.url;
      name.target = "_blank";
      name.rel = "noopener";
      name.insertAdjacentHTML("beforeend", icon("link"));
    }
    const roles = document.createElement("div");
    roles.className = "roles";
    signature.append(name, roles);
    for (const role of creator.roles) {
      const line = document.createElement("span");
      line.textContent = role;
      roles.append(line);
    }
    const links = document.createElement("div");
    links.className = "links";
    for (const { label, icon: symbol, url } of creator.links) {
      const link = document.createElement("a");
      link.href = url;
      link.title = label;
      link.setAttribute("aria-label", label);
      if (!url.startsWith("mailto:")) {
        link.target = "_blank";
        link.rel = "noopener";
      }
      link.innerHTML = icon(symbol);
      links.append(link);
    }
    signature.append(links);
    // The same links open from the byline before the show.
    for (const link of links.children) $("contact").append(link.cloneNode(true));
    signature.hidden = false;
  }

  function reloadTake() {
    epoch++;
    failed = blocked = trying = false;
    unseekableSince = 0;
    video.pause();
    video.muted = true;
    video.hidden = true;
    if (video.hasAttribute("src")) {
      video.removeAttribute("src");
      video.load();
    }
    $("voiceRetry").hidden = true;
    $("personalInfo").textContent = preview ? "Local preview · " + $("personalFile").files[0].name
      : "Try your recording in About. Your file stays on this device.";
    $("clearPersonal").hidden = !preview;
    $("offsetTools").hidden = !preview && !config.src;
    offsetBox.value = offset;
    $("angleStatus").textContent = "";
    if (host) loadTake();
  }
  // The preview tools are available on localhost, never on the public page.
  controls.hidden = !openedAsFile && !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  $("browsePersonal").onclick = () => $("personalFile").click();
  $("personalFile").onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    if (preview) URL.revokeObjectURL(preview);
    preview = URL.createObjectURL(file);
    offset = 0;
    reloadTake();
  };
  $("clearPersonal").onclick = () => {
    URL.revokeObjectURL(preview);
    preview = "";
    offset = Number(config.offset) || 0;
    $("personalFile").value = "";
    reloadTake();
  };
  offsetBox.oninput = () => { offset = Number(offsetBox.value) || 0; };
  setConcert();

  function loadTake() {
    if (!preview && !config.src) return;
    if (!video.hasAttribute("src")) {
      video.preload = "auto";
      video.src = preview || config.src;
    }
    connectVoice();
  }
  function connectVoice() {
    if (!host || !video.hasAttribute("src")) return;
    audio = stereo.resume();
    if (!mic) {
      mic = audio.createGain();
      mic.gain.value = 0;
      audio.createMediaElementSource(video).connect(mic);
    }
    // Use the same panner and wraparound fade as this position in the Sphere.
    mic.disconnect();
    mic.connect(stereo.input(host));
  }
  function levels(vocal, immediate) {
    const now = performance.now();
    const weight = vocal ? clamp(host.volume / CENTER_LEVEL, 0, 1) : 0;
    const gain = weight * clamp(config.level ?? .85, 0, 1);
    if (mic && lastGain !== gain) {
      mic.gain.setTargetAtTime(gain, audio.currentTime, gain ? .09 : .012);
      lastGain = gain;
    }
    video.muted = !gain;
    const target = gain > 0 ? 1 - .46 * weight : 1;
    const step = immediate ? 1 : clamp((now - levelsAt) / 650, 0, 1);
    levelsAt = now;
    if (stadiumGain === target) return;
    stadiumGain += clamp(target - stadiumGain, -step, step);
    if (Math.abs(stadiumGain - target) < .001) stadiumGain = target;
    cams.forEach(sound);
  }

  function startVoice() {
    if (trying || blocked || !video.paused) return;
    const current = epoch;
    trying = true;
    video.play().catch(err => {
      if (current === epoch && err.name !== "AbortError") blocked = true;
    }).finally(() => { if (current === epoch) trying = false; });
  }
  function syncVoice() {
    const t = time + offset;
    const inRange = video.readyState > 0 && t >= 0 && t < video.duration;
    const moving = running && !holding && !preparing && !awaitingClock;
    const drift = t - video.currentTime;
    // Some hosts report a duration but only allow playback from zero.
    // Do not repeatedly seek or let an unsynchronized voice join the mix.
    const needsSeek = inRange && Math.abs(drift) > (moving ? .09 : .018);
    const noRange = needsSeek && video.readyState >= 2 && video.seekable.length &&
      video.seekable.end(video.seekable.length - 1) === 0;
    unseekableSince = noRange ? unseekableSince || performance.now() : 0;
    if (unseekableSince && performance.now() - unseekableSince > 1200) {
      failed = true;
      if (!controls.hidden) $("angleStatus").textContent = "Seeking unavailable. Try your file in Mix or use Start Parallel.command.";
    }
    const active = inRange && moving && !failed;
    // Mobile browsers sometimes skip metadata until the first play gesture.
    const priming = !video.readyState && running && !failed && t >= 0;
    if (priming) startVoice();
    else if (!active && !video.paused) video.pause();
    if (inRange && !failed && !video.seeking && !noRange) {
      if (needsSeek) video.currentTime = t;
      else if (moving) video.playbackRate = 1 + clamp(drift * .6, -.03, .03);
    }
    if (active && !video.ended) startVoice();
    const show = inRange && !failed && !noRange && video.readyState >= 2;
    video.hidden = !show;
    $("voiceRetry").hidden = !blocked || !(active || priming);
    const voice = active && show && !blocked && !video.paused && !video.seeking &&
      audio?.state === "running" &&
      !openingMix && !muted && solo === -1 && Math.abs(drift) < .045 && cams.some(c => c.locked);
    levels(voice, !running || muted);
  }
  video.onerror = () => {
    if (!video.hasAttribute("src")) return;
    failed = true;
    if (preview) $("personalInfo").textContent = "Can’t play this file. Try an MP4 with H.264 video and AAC audio.";
    if (!controls.hidden) $("angleStatus").textContent = "Video unavailable";
  };
  $("voiceRetry").onclick = () => {
    connectVoice();
    blocked = false;
    startVoice();
  };

  function update() {
    if (introOpen && started) openIntro(false);
    if (host && video.hasAttribute("src")) syncVoice();
    else if (stadiumGain !== 1) levels(false, !running);
  }

  function fadeTo(opacity, done) {
    const from = Number(getComputedStyle(frame).opacity);
    transition?.cancel();
    frame.style.opacity = opacity;
    if (reducedMotion.matches || from === opacity) {
      done?.();
      return;
    }
    transition = frame.animate([{opacity: from}, {opacity}], {
      duration: (opacity ? 780 : 520) * Math.abs(opacity - from),
      easing: "ease-in-out"
    });
    transition.onfinish = done;
  }

  function open() {
    stereo.stopTest();
    if ($("mix").open) $("mix").close();
    if (!host) {
      // Pick one slot exactly once. Its own DOM transform, mask and stacking
      // order carry the guest through the rest of the orbit and into Grid.
      host = cams[sphere.closestCamera()];
      host.tile.append(layer);
      frame.style.opacity = 0;
      layer.hidden = false;
      if (!started) openIntro(true);
      loadTake();
      levelsAt = performance.now();
    }
    button.setAttribute("aria-expanded", "true");
    labelByline();
    fadeTo(1);
    update();
  }

  function close(immediate = false) {
    if (!host) return;
    button.setAttribute("aria-expanded", "false");
    labelByline();
    function finish() {
      openIntro(false);
      video.pause();
      video.hidden = layer.hidden = true;
      levels(false, !running);
      mic?.disconnect();
      unseekableSince = 0;
      blocked = false;
      host = null;
      mainView.append(layer);
    }
    if (immediate) {
      transition?.cancel();
      finish();
    } else fadeTo(0, finish);
  }

  button.onclick = () => button.getAttribute("aria-expanded") === "true" ? close() : open();
  $("previewPersonal").onclick = open;
  // Inside the show the byline puts the credits on the current camera.
  $("byline").onclick = e => {
    if (!started) return;
    e.preventDefault();
    button.click();
  };
  function labelByline() {
    if (started) $("byline").setAttribute("aria-expanded", button.getAttribute("aria-expanded"));
  }
  for (const event of ["pointerdown", "keydown"]) {
    layer.addEventListener(event, e => {
      if (e.target.closest("button,a")) e.stopPropagation();
    });
  }
  return { update, setConcert, close, labelByline };
}
