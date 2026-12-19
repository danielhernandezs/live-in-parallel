"use strict";

let nextMaskId = 0;

// A flat camera maps onto the screen through a 2D perspective transform.
// Keep perspective but discard the output depth before inverting that map.
function screenMap(slot) {
  if (!slot.map) {
    const m = new DOMMatrix(slot.tile.style.transform);
    m.m13 = m.m23 = m.m43 = m.m31 = m.m32 = m.m34 = 0;
    m.m33 = 1;
    slot.map = m;
  }
  return slot.map;
}

// Express the back camera's outline in the front camera's local coordinates.
// No layout reads or copies of the video are needed.
function overlapOutline(front, back, width) {
  const height = width * 9 / 16;
  const map = screenMap(front).inverse().multiply(screenMap(back));
  const points = [];
  for (const [u,v] of [[-1,-1], [1,-1], [1,1], [-1,1]]) {
    const p = map.transformPoint({ x: u * width / 2, y: v * height / 2 });
    if (!(p.w > 0)) return;
    points.push([.5 + p.x / p.w / width, .5 + p.y / p.w / height]);
  }
  if ([0,1].some(axis => points.every(p => p[axis] < 0) || points.every(p => p[axis] > 1))) return;
  return points;
}

function makeMask(stage) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "symbols");
  svg.setAttribute("aria-hidden", "true");
  // Both stages can coexist while changing concerts. IDs must be unique.
  svg.innerHTML = `<defs><mask id="overlap-${++nextMaskId}" maskContentUnits="objectBoundingBox"
    x="-.25" y="-.5" width="1.5" height="2" mask-type="luminance">
    <rect x="-.25" y="-.5" width="1.5" height="2" fill="white"/>
  </mask></defs>`;
  stage.append(svg);
  return svg.querySelector("mask");
}

// Feather from the neighbour's edge to our own. The gradient is local to the
// shared strip, so the rest of the image keeps its original contrast.
function fadeOverlap(mask, index, points, front, back, strength) {
  let layer = mask.children[index];
  if (!layer) {
    const id = mask.id + "-" + index;
    layer = document.createElementNS(mask.namespaceURI, "g");
    layer.innerHTML = `<linearGradient id="${id}" gradientUnits="userSpaceOnUse">
      <stop stop-color="white"/><stop offset="1" stop-color="black"/>
    </linearGradient><polygon fill="url(#${id})"/>`;
    mask.append(layer);
  }
  const [gradient, shape] = layer.children;
  const dx = back.u - front.u, dy = back.v - front.v;
  const horizontal = Math.abs(dx) > Math.abs(dy);
  const edge = (horizontal ? dx : dy) > 0 ? 1 : 0;
  const coords = points.map(p => p[horizontal ? 0 : 1]);
  const start = edge ? Math.max(0, Math.min(...coords)) : Math.min(1, Math.max(...coords));
  gradient.setAttribute("x1", horizontal ? start : 0);
  gradient.setAttribute("y1", horizontal ? 0 : start);
  gradient.setAttribute("x2", horizontal ? edge : 0);
  gradient.setAttribute("y2", horizontal ? 0 : edge);
  shape.setAttribute("points", points.join(" "));
  shape.setAttribute("fill-opacity", strength.toFixed(4));
}

// The nearer camera stays on top as a single rectangle. At equal distances
// the blend reaches the middle of the overlap before the order reverses.
// On phones the neighbours stay blended even when the view is at rest.
function stackCameras(stage, slots, width, span, blended) {
  const layers = slots.slice().sort((a,b) => b.distance - a.distance);
  for (const [i, front] of layers.entries()) {
    const style = front.tile.style;
    style.zIndex = String(i + 1);
    if (typeof DOMMatrix === "undefined") continue;
    let count = 0;
    for (let j = i - 1; j >= 0 && front.opacity > 0; --j) {
      const back = layers[j];
      if (!back.opacity || Math.abs(front.u-back.u) > 1.6 || Math.abs(front.v-back.v) > 1.6) continue;
      const spacing = (front.px-back.px)**2 + (front.py-back.py)**2;
      const t = blended ? 0 : (back.distance - front.distance) / (spacing * span);
      if (t >= 1) continue;
      const outline = overlapOutline(front, back, width);
      if (!outline) continue;
      const mask = front.mask ??= makeMask(stage);
      fadeOverlap(mask, ++count, outline, front, back, 1 - 1.5*t + .5*t*t*t);
    }
    if (front.mask) {
      while (front.mask.children.length > count + 1) front.mask.lastElementChild.remove();
      if (count) style.setProperty("--overlap", "url(#" + front.mask.id + ")");
      else style.removeProperty("--overlap");
    }
  }
}

// Place the fixed player nodes on inward-facing planes. The two
// coordinates are continuous camera steps, with one step per neighbour.
function createSphere(stage, cameras, onFocus, onActivate, canFeature, onPosition) {
  const ring = [0, 7, 9, 6, 1, 4, 5, 2, 8, 10, 3];
  const staggered = cameras.length === ring.length;
  // Five cameras on a phone form one loop: a column in portrait, a row in
  // landscape. Its seam stays outside the screen.
  const loop = cameras.length === 5;
  const single = staggered || loop;
  const period = single ? cameras.length : 3;
  const wrap = n => n - period * Math.round(n / period);
  const slots = cameras.map(({ tile }, i) => ({
    tile,
    x: staggered ? wrap(ring.indexOf(i)) : loop ? wrap(i) : i % 3 - 1,
    y: single ? 0 : wrap(Math.floor(i / 3))
  }));
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp01 = n => Math.min(1, Math.max(0, n));
  const lerp = (a, b, n) => a + (b - a) * n;
  const face = (center, side, pole, corner, a, b) =>
    lerp(lerp(center, side, a), lerp(pole, corner, a), b);

  // Keyframes of the projection, expressed as fractions of stage width
  // (sizes and x) or height (y). The front planes slightly overlap the
  // outer edges of their neighbours. The players always remain 16:9.
  // In portrait the long orbit runs vertically, with two staggered columns
  // beside the central one. All eleven videos retain their aspect ratio.
  const tallFraming = [
    [0.460,     .796, .69, .805, .74,    .27, .209, .253, .215,   6, 25, 22, 16],
    [0.700,     .655, .55, .660, .56,    .27, .220, .246, .230,   7, 27, 23, 17],
    [0.990,     .570, .51, .550, .48,    .27, .233, .245, .234,   8, 30, 23, 16]
  ];
  const squareFraming = [
    // aspect    main  side  pole  corner   sideX poleY  cornerX/Y    roll yaw tilt cornerTilt
    [0.460,     .673, .315, .677, .499,    .380, .307, .244, .154,   16, 36, 30, 19],
    [0.685,     .560, .281, .524, .450,    .367, .342, .235, .179,   16, 36, 30, 19],
    [0.865,     .520, .301, .395, .341,    .354, .268, .309, .193,   14, 36, 30, 19],
    [1.030,     .480, .328, .389, .330,    .341, .231, .316, .229,   15, 36, 30, 19],
    [1.250,     .460, .336, .386, .329,    .337, .264, .315, .267,   15, 36, 30, 19],
    [1.520,     .449, .348, .373, .326,    .333, .300, .316, .302,   13, 36, 30, 19],
    [1.880,     .424, .355, .334, .312,    .338, .343, .317, .317,   10, 33, 33, 21],
    [2.100,     .415, .348, .339, .325,    .338, .350, .324, .326,   9, 30, 36, 27],
    [2.400,     .397, .359, .332, .333,    .335, .355, .327, .346,   7, 29, 41, 33],
    [2.800,     .375, .360, .320, .339,    .330, .370, .326, .360,   7, 26, 47, 41]
  ];
  // The centre camera sits over larger neighbours that bleed off the screen,
  // so five videos cover a phone as one overlapping collage.
  function loopFraming(ratio) {
    if (ratio >= 1) return [ratio, .66, .84, .84, .84, .47, .3, .47, .3, 0, 12, 10, 10];
    const step = .43 * ratio;
    return [ratio, .98, 1.3, 1.3, 1.3, .3, step, .3, step, 0, 0, 12, 12];
  }
  // Neighbours stay close to the centre while the seam, halfway between the
  // second camera on each side, is pushed past the edge of the screen.
  function spread(n) {
    const size = layout[3] * .5625 * width / height;
    const near = layout[6], seam = Math.max(2.5 * near, .46 + size / 2);
    return n * (near + (seam / 2.5 - near) * (Math.abs(n) - 1) / 1.5);
  }
  const zoomInput = document.getElementById("zoom");
  const zoomValue = document.getElementById("magnification");
  const minus = document.getElementById("zoomOut"), plus = document.getElementById("zoomIn");
  const orbit = document.getElementById("orbitMode"), pan = document.getElementById("panMode");
  const auto = document.getElementById("autoMode");
  const minZoom = +zoomInput.min / 100;
  const defaultZoom = +zoomInput.defaultValue / 100;
  let maxZoom = 3, fillZoom = 1;
  const pointers = new Map();
  let width, height, nativeWidth, layout, verticalOrbit;
  let view = { yaw: 0, pitch: 0, x: 0, y: 0, zoom: defaultZoom };
  let focused = slots.findIndex(s => s.x === 0 && s.y === 0), nearest = focused;
  let animation = 0, zoomTarget = defaultZoom, gesture = null, wheelTimer;
  let enabled = true, panning = false, retired = false;
  let tour = null, tourFrame = 0, lean = 0, push = 0;

  // Three views across the center and four on each staggered outer row.
  // Wrap using the nearest row so each player stays mounted exactly once.
  function relative(x, y) {
    if (loop) {
      const u = wrap(x);
      return { u, v: y, opacity: clamp01((2.5 - Math.abs(u)) / .16) };
    }
    if (!staggered) {
      const u = wrap(x), v = wrap(y);
      return { u, v, opacity: clamp01((1.5 - Math.max(Math.abs(u), Math.abs(v))) / .16) };
    }
    const row = Math.round(y);
    let u, v, best = Infinity, next = Infinity;
    for (let k = row - 1; k <= row + 1; k++) {
      const dx = wrap(x + 3.5 * k), dy = y - k;
      const distance = dx * dx + .75 * dy * dy;
      if (distance < best) { u = dx; v = dy; next = best; best = distance; }
      else next = Math.min(next, distance);
    }
    return { u, v, opacity: clamp01((next - best) / .42) };
  }

  function project(x, y) {
    const pos = relative(x, y);
    if (verticalOrbit) [pos.u, pos.v] = [pos.v, pos.u];
    return pos;
  }

  function resize() {
    if (!enabled) {
      // Grid columns can change at breakpoints and when the main tile spans a row.
      for (const [i, { tile }] of slots.entries()) {
        const rect = tile.getBoundingClientRect();
        onPosition(cameras[i], (rect.left + rect.width / 2) / innerWidth - .5, 0, 1);
      }
      return;
    }
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (!width || !height) return;
    const ratio = width / height;
    verticalOrbit = single && ratio < 1;
    const framing = verticalOrbit ? tallFraming : squareFraming;
    const i = framing.findLastIndex(row => row[0] <= ratio);
    const index = Math.max(0, Math.min(i, framing.length - 2));
    const start = framing[index], end = framing[index + 1];
    const fraction = clamp01((ratio - start[0]) / (end[0] - start[0]));
    layout = loop ? loopFraming(ratio) : start.map((value, j) => lerp(value, end[j], fraction));
    if (staggered && !verticalOrbit) {
      // Overlap the outer edges more on tall viewports, where a
      // landscape camera otherwise leaves open bands between rows.
      const bleed = lerp(.06, .43, clamp01((1.8 - ratio) / .8));
      for (let j = 2; j <= 4; j++) layout[j] *= 1 + bleed;
      layout[7] = .253;
      layout[8] = layout[6];
      layout[9] *= .6;
    }
    // Leave a tiny bleed at the four rounded corners, even in portrait.
    const filling = zoomTarget === fillZoom && fillZoom > 1;
    fillZoom = Math.ceil(102 * Math.max(1, 16 / (9 * ratio)) / layout[1]) / 100;
    maxZoom = Math.max(3, fillZoom);
    zoomInput.max = Math.round(100 * maxZoom);
    zoomInput.style.removeProperty("--fill");
    if (filling || view.zoom > maxZoom) {
      stop();
      view.zoom = zoomTarget = fillZoom;
    }
    nativeWidth = Math.max(384, Math.round(width * .52));
    stage.style.setProperty("--native", nativeWidth + "px");
    updatePosters();
    draw();
  }

  function updatePosters() {
    if (!layout) return;
    const end = slots[focused];
    for (const { tile, x, y } of slots) {
      if (!tile.querySelector(".poster")) continue;
      const { u, v } = project(x - end.x, y - end.y);
      tile.classList.toggle("above", v < 0);
      tile.classList.toggle("right", u > 0);
      const size = width * face(layout[1], layout[2], layout[3], layout[4],
        clamp01(Math.abs(u)), clamp01(Math.abs(v)));
      tile.style.setProperty("--label", Math.max(10, width * .009) * nativeWidth / size + "px");
      const inset = v ? Math.min(47, (v > 0 ? 32 : 19) + (u ? -9 : 6)
        + Math.max(0, width / height - 1.75) * 21) : 8;
      tile.style.setProperty("--label-edge", inset + "%");
    }
  }

  function draw() {
    if (!enabled || !width || !height) return;
    const [, center, side, pole, diagonal, sx, py, cx, cy, roll, turn, tilt, cornerTilt] = layout;
    const { yaw, pitch, x: panX, y: panY } = view;
    const zoom = Math.min(maxZoom, view.zoom * (1 + push));
    const focal = width * .83 * zoom;
    const cos = Math.cos(lean * Math.PI / 180), sin = Math.sin(lean * Math.PI / 180);
    let best = Infinity;
    for (const [i, slot] of slots.entries()) {
      const { u, v, opacity } = project(slot.x - yaw, slot.y - pitch);
      const a = Math.min(1, Math.abs(u)), b = Math.min(1, Math.abs(v));
      // The side planes curve towards the viewer. A camera truck moves
      // these closer planes faster, while the lens changes the whole field.
      const depth = 1 - .075 * (a*a + b*b);
      // A zigzag keeps the five-camera column from looking like a list.
      const sway = loop && verticalOrbit ? .11 * width * Math.sin(v * Math.PI * 2 / 3) : 0;
      const x = u * width * lerp(sx, cx, b) + sway;
      const y = height * (loop && verticalOrbit ? spread(v) : v * lerp(py, cy, a));
      const tx = width * panX / depth, ty = height * panY / depth;
      const size = width * face(center, side, pole, diagonal, a, b);
      const tiltY = -(loop ? Math.sign(u) * a : u) * lerp(turn, loop ? 0 : 22, b);
      const tiltX = (loop ? Math.sign(v) * b : v) * lerp(tilt, cornerTilt, a);
      const bank = loop && verticalOrbit ? 5 * Math.sin(v * Math.PI * 2 / 3) : -u * v * roll;
      slot.px = (x + tx) / width;
      slot.py = (y + ty) / height;
      slot.u = u;
      slot.v = v;
      slot.opacity = opacity;
      slot.map = null;
      const distance = slot.distance = slot.px ** 2 + slot.py ** 2;
      const style = slot.tile.style;
      style.transform = `rotateZ(${lean}deg) translate3d(${x * zoom}px,${y * zoom}px,0) perspective(${focal}px)
        translate3d(${tx * zoom}px,${ty * zoom}px,0)
        rotateZ(${bank}deg) rotateY(${tiltY}deg) rotateX(${tiltX}deg) scale(${size * zoom / nativeWidth})`;
      // Share the projected center with the mixer without reading layout each frame.
      if (!retired) onPosition(cameras[i], ((x + tx) * cos - (y + ty) * sin) * zoom / width,
        ((x + tx) * sin + (y + ty) * cos) * zoom / height, opacity);
      style.opacity = String(opacity);
      style.pointerEvents = opacity < .1 ? "none" : "";
      if (opacity > .3 && distance < best && (!tour || canFeature(cameras[i]))) {
        nearest = i;
        best = distance;
      }
    }
    stackCameras(stage, slots, nativeWidth, animation ? .44 : .14, loop);
    if (retired) return;
    const percent = Math.round(view.zoom * 100);
    if (zoomValue.textContent !== percent + "%" || !zoomInput.style.getPropertyValue("--fill")) {
      stage.classList.toggle("closeUp", view.zoom * center > .95);
      zoomValue.textContent = percent + "%";
      zoomValue.title = percent >= Math.round(fillZoom * 100)
        ? "Return to " + zoomInput.defaultValue + "%" : "Fill screen with this camera";
      zoomValue.setAttribute("aria-label", zoomValue.title);
      zoomInput.value = percent;
      zoomInput.style.setProperty("--fill", (view.zoom - minZoom) / (maxZoom - minZoom) * 100 + "%");
      minus.disabled = percent <= +zoomInput.min;
      plus.disabled = percent >= +zoomInput.max;
    }
  }

  function stop() {
    cancelAnimationFrame(animation);
    animation = 0;
    clearTimeout(wheelTimer);
    zoomTarget = view.zoom;
  }

  function adoptNearest() {
    if (nearest !== focused) onFocus(nearest, false);
  }

  // An explicit selection frames a take. Free navigation updates the
  // highlighted camera and the mix without pulling the view into a slot.
  function flyTo(target, ms, done) {
    stop();
    zoomTarget = target.zoom;
    const start = performance.now(), from = { ...view };
    const duration = enabled && !reducedMotion.matches ? ms : 0;
    const { u: dyaw, v: dpitch } = relative(target.yaw - from.yaw, target.pitch - from.pitch);
    const rotating = dyaw !== 0 || dpitch !== 0;
    function step(now) {
      const t = duration ? clamp01((now - start) / duration) : 1;
      // Ease into a camera change as well as out of it. Zoom stays immediate.
      const s = rotating ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3;
      view = t === 1 ? target : {
        yaw: from.yaw + dyaw * s, pitch: from.pitch + dpitch * s,
        x: lerp(from.x, target.x, s), y: lerp(from.y, target.y, s),
        zoom: lerp(from.zoom, target.zoom, s)
      };
      draw();
      if (t < 1) animation = requestAnimationFrame(step);
      else {
        animation = 0;
        done?.();
      }
    }
    step(start);
  }

  function focus(index, frame = true, resetZoom = false) {
    focused = index;
    updatePosters();
    if (!frame) return;
    if (tour) setMode("orbit");
    const { x, y } = slots[index];
    const { u, v } = relative(x - view.yaw, y - view.pitch);
    const zoom = resetZoom ? defaultZoom : view.zoom;
    const dist = Math.hypot(u, v, view.x, view.y, zoom - view.zoom);
    flyTo({ yaw: x, pitch: y, x: 0, y: 0, zoom },
      490 * Math.min(1, Math.sqrt(dist)));
  }

  function move(dx, dy) {
    if (loop) {
      onFocus((focused + (verticalOrbit ? dy : dx) + period) % period);
      return;
    }
    if (staggered) {
      if (verticalOrbit) [dx, dy] = [dy, dx];
      onFocus(ring[(ring.indexOf(focused) + dx + 4 * dy + period) % period]);
      return;
    }
    const x = wrap(slots[focused].x + dx), y = wrap(slots[focused].y + dy);
    onFocus(slots.findIndex(s => s.x === x && s.y === y));
  }

  // One row of the staggered layout already visits all eleven lenses.
  function drift(now) {
    const dt = Math.min(80, Math.max(0, now - tour.last)) / 1000;
    tour.last = now;
    tour.seconds += dt;
    const s = tour.seconds;
    const t = (s - .65 * (1 - Math.exp(-s / .65))) / 9 % slots.length;
    const theta = Math.PI * 2 * t / period;
    const bend = (1 + 2 / Math.sqrt(3) * Math.sin(theta - 2 * Math.PI / 3)) / 3;
    const horizontal = single ? t : 2 * t / 3 + bend;
    const vertical = single ? (loop ? .08 : .16) * Math.sin(theta * 2) : t - horizontal;
    const ramp = clamp01(s / 3.5);
    const blend = ramp * ramp * (3 - 2 * ramp);
    const { origin, from, offset } = tour;
    view = {
      yaw: wrap(origin.x + horizontal + (1 - blend) * offset.u),
      pitch: origin.y + vertical + (1 - blend) * offset.v,
      x: from.x * (1 - blend), y: from.y * (1 - blend),
      zoom: lerp(view.zoom, zoomTarget, 1 - Math.exp(-dt * 15))
    };
    // Ease forward as a column or row wraps behind the viewer.
    const seam = 1 - (Math.cos(view.yaw * Math.PI) * Math.cos(view.pitch * Math.PI)) ** 2;
    lean = lerp(tour.lean, 3 * Math.sin(theta) + 1.5 * Math.sin(single ? theta * 2 : theta / 3), blend);
    const approach = loop ? .05 : staggered ? lerp(.24, .40, clamp01(1.6 - width / height)) : .14;
    push = lerp(tour.push, .035 + approach * seam, blend);
    draw();
    adoptNearest();
    tourFrame = requestAnimationFrame(drift);
  }

  function pauseAuto(paused) {
    if (!tour) return;
    cancelAnimationFrame(tourFrame);
    tour.paused = paused;
    if (!paused) {
      tour.last = performance.now();
      tourFrame = requestAnimationFrame(drift);
    }
  }

  function endTour() {
    cancelAnimationFrame(tourFrame);
    tour = null;
    // Let the lens settle without snapping the camera back to a preset.
    const start = performance.now(), angle = lean, depth = push;
    function level(now) {
      const remaining = !enabled || reducedMotion.matches ? 0 : (1 - clamp01((now - start) / 850)) ** 3;
      lean = angle * remaining;
      push = depth * remaining;
      draw();
      if (remaining) tourFrame = requestAnimationFrame(level);
    }
    level(start);
  }

  function setMode(mode) {
    const cruising = mode === "auto";
    panning = mode === "pan";
    auto.setAttribute("aria-pressed", cruising);
    auto.title = cruising ? "Stop automatic orbit (A)" : "Start automatic orbit (A)";
    orbit.setAttribute("aria-pressed", mode === "orbit");
    pan.setAttribute("aria-pressed", panning);
    stage.classList.toggle("panning", panning);
    stage.classList.toggle("auto", cruising);
    if (cruising) {
      stop();
      cancelAnimationFrame(tourFrame);
      const origin = slots[focused];
      const offset = relative(view.yaw - origin.x, view.pitch - origin.y);
      tour = { origin, offset, from: view, seconds: 0, lean, push };
      pauseAuto(false);
    } else if (tour) endTour();
  }

  // Keep a point under the pointer or the midpoint of a pinch. Pan is in
  // fractions of the unzoomed stage so resizing keeps the same composition.
  function frameAt(source, factor, anchor = { x: 0, y: 0 }, dx = 0, dy = 0) {
    const zoom = Math.min(maxZoom, Math.max(minZoom, factor));
    const limit = .45 - .16 / zoom;
    const bound = p => Math.max(-limit, Math.min(limit, p));
    const shift = 1 / zoom - 1 / source.zoom;
    return { ...source, zoom,
      x: bound(source.x + anchor.x * shift + dx / (width * zoom)),
      y: bound(source.y + anchor.y * shift + dy / (height * zoom)) };
  }

  function anchorAt(x, y) {
    const rect = stage.getBoundingClientRect();
    return { x: (x - rect.left) / width - .5, y: (y - rect.top) / height - .5 };
  }

  function zoomBy(direction) {
    const factor = Math.round(zoomTarget * 100 + direction * 15) / 100;
    if (tour) {
      zoomTarget = Math.min(maxZoom, Math.max(minZoom, factor));
      if (tour.paused) {
        view = frameAt(view, zoomTarget);
        draw();
      }
      return;
    }
    flyTo(frameAt(view, factor), 185, adoptNearest);
  }

  function reset() {
    setMode("orbit");
    focus(focused, true, true);
  }

  auto.onclick = () => setMode(tour ? "orbit" : "auto");
  orbit.onclick = () => setMode("orbit");
  pan.onclick = () => setMode("pan");
  minus.onclick = () => zoomBy(-1);
  plus.onclick = () => zoomBy(1);
  zoomValue.onclick = () => {
    if (Math.round(view.zoom * 100) >= Math.round(fillZoom * 100)) return reset();
    setMode("orbit");
    const { x, y } = slots[focused];
    flyTo({ yaw: x, pitch: y, x: 0, y: 0, zoom: fillZoom }, 520);
  };
  document.getElementById("recenter").onclick = reset;
  zoomInput.oninput = () => {
    stop();
    view = frameAt(view, +zoomInput.value / 100);
    zoomTarget = view.zoom;
    draw();
  };
  zoomInput.onchange = adoptNearest;

  function pinch() {
    const [a, b] = pointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  stage.addEventListener("contextmenu", e => { if (enabled) e.preventDefault(); });
  stage.addEventListener("pointerdown", e => {
    if (!enabled || pointers.size >= 2 || e.button > 2) return;
    stop();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      const middle = pinch();
      gesture = { ...middle, from: view, moved: true, anchor: anchorAt(middle.x, middle.y) };
      return;
    }
    // A tap while the controls are hidden should only bring them back.
    const reveal = e.pointerType === "touch" && stage.closest(".quiet");
    const tile = !reveal && e.target.closest(".cam");
    gesture = { x: e.clientX, y: e.clientY, from: view, moved: false,
      play: e.button === 0 && e.target.closest("#tourPlay"),
      tile: e.button === 0 ? slots.findIndex(s => s.tile === tile) : -1,
      pan: panning || e.shiftKey || e.button !== 0 };
  });

  stage.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    const point = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, point);
    const pos = pointers.size === 2 ? pinch() : point;
    const dx = pos.x - gesture.x, dy = pos.y - gesture.y;
    if (!gesture.moved && Math.hypot(dx, dy) < 5) return;
    if (tour && pointers.size === 1) {
      gesture.from = view;
      setMode("orbit");
    }
    gesture.moved = true;
    stage.classList.add("turning");
    const from = gesture.from;
    if (pointers.size === 2) {
      const factor = from.zoom * pos.distance / gesture.distance;
      view = tour ? frameAt(view, factor) : frameAt(from, factor, gesture.anchor, dx, dy);
    } else if (gesture.pan) {
      view = frameAt(from, from.zoom, undefined, dx, dy);
    } else {
      const hor = dx / (width * layout[5] * from.zoom), vert = dy / (height * layout[6] * from.zoom);
      view = { ...from, yaw: wrap(from.yaw - (verticalOrbit ? vert : hor)),
        pitch: from.pitch - (loop ? 0 : verticalOrbit ? hor : vert) };
    }
    zoomTarget = view.zoom;
    draw();
  });

  function finish(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) {
      // Lifting either finger must not trigger play or jump back to orbit.
      gesture = { ...pointers.values().next().value, moved: true, pan: true, from: view };
      return;
    }
    const { moved, tile, play } = gesture;
    gesture = null;
    stage.classList.remove("turning");
    if (moved) adoptNearest();
    else if (e.type === "pointerup" && play) play.click();
    else if (e.type === "pointerup" && tile >= 0) onActivate(tile);
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    stage.addEventListener(type, finish);
  }

  stage.addEventListener("wheel", e => {
    if (!enabled || pointers.size || e.metaKey) return;
    e.preventDefault();
    stop();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1;
    if (!e.ctrlKey && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
      if (tour) setMode("orbit");
      const dx = (e.deltaX || e.deltaY) * unit;
      const step = dx / (width * layout[5] * view.zoom);
      view = verticalOrbit && !loop ? { ...view, pitch: view.pitch + step } : { ...view, yaw: wrap(view.yaw + step) };
    } else {
      const delta = -e.deltaY * unit * (e.ctrlKey ? .01 : .0016);
      view = frameAt(view, view.zoom * Math.exp(delta), tour ? undefined : anchorAt(e.clientX, e.clientY));
    }
    zoomTarget = view.zoom;
    draw();
    wheelTimer = setTimeout(adoptNearest, 120);
  }, { passive: false });

  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  return {
    focus, move, zoomBy, reset, pauseAuto,
    closestCamera() {
      // Measure once at the click, including pan and perspective. The
      // selected camera can still be travelling across the screen.
      let closest = focused, best = Infinity;
      for (const [i, slot] of slots.entries()) {
        if (enabled && slot.opacity < .3) continue;
        const box = cameras[i].view.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        const dx = box.left + box.width / 2 - innerWidth / 2;
        const dy = box.top + box.height / 2 - innerHeight / 2;
        const distance = dx * dx + dy * dy;
        if (distance < best) { closest = i; best = distance; }
      }
      return closest;
    },
    startAuto() {
      if (enabled && !tour) setMode("auto");
    },
    // Sweep both sets of posters along the same screen diagonal, even
    // when the eleven-camera layout swaps its axes on a phone.
    introPose(offset) {
      const step = verticalOrbit ? -offset : offset;
      view.yaw = slots[focused].x + step;
      view.pitch = slots[focused].y - (loop ? 0 : step);
      // Cover the outer seams while both rows wrap at the half-step.
      const portrait = single ? 0 : clamp01((1.1 - width / height) / .64);
      push = (.31 + .38 * portrait) * Math.sin(Math.PI * offset) ** 2;
      draw();
    },
    retire() {
      stop();
      observer.disconnect();
      // Only the incoming stage can move the audio or update the controls.
      retired = true;
    },
    get automatic() { return !!tour; },
    enable(value) {
      enabled = value;
      if (tour) setMode("orbit");
      stop();
      pointers.clear();
      gesture = null;
      stage.classList.remove("turning");
      resize();
    }
  };
}
