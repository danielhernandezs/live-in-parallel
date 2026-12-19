"use strict";

// One shared graph for native videos and the short headphone check. Embedded
// YouTube players retain their own original stereo and volume controls.
function createStereo(cameras) {
  let ctx, output, width = .85, timer, tone, current;
  // Concerts have different numbers of cameras. Reuse the same audio
  // context and make additional channels only as their positions arrive.
  const lanes = [];
  const laneFor = c => lanes[c.i] ??= { x: 0, y: 0, pan: 0, visibility: 1 };
  const status = document.getElementById("testPosition");
  const bar = document.getElementById("testBar");

  function resume() {
    if (!ctx) {
      ctx = new AudioContext();
      output = ctx.createGain();
      output.gain.value = .85;
      output.connect(ctx.destination);
    }
    if (ctx.state !== "running") ctx.resume();
    return ctx;
  }

  function input(c) {
    const lane = laneFor(c);
    if (!lane.panner) {
      lane.panner = ctx.createStereoPanner();
      lane.panner.pan.value = lane.pan;
      lane.fade = ctx.createGain();
      lane.fade.gain.value = lane.visibility;
      lane.panner.connect(lane.fade).connect(output);
    }
    return lane.panner;
  }

  function position(c, x, y, visibility) {
    const lane = laneFor(c);
    const pan = width * Math.min(1, Math.max(-1, x / .34));
    if (lane.panner) {
      // Glide between positions. At the wrap, fade out with the tile before
      // bringing the same source back in from the opposite edge.
      if (pan !== lane.pan) lane.panner.pan.setTargetAtTime(pan, ctx.currentTime, .025);
      if (visibility !== lane.visibility) lane.fade.gain.setTargetAtTime(visibility, ctx.currentTime, .012);
    }
    Object.assign(lane, { x, y, pan, visibility });
    if (c.file || current === c) {
      const amount = Math.round(Math.abs(pan) * 100);
      const side = amount < 2 ? "Center" : (pan < 0 ? "L " : "R ") + amount;
      if (current === c) {
        const label = "Camera " + c.number + " · " + side;
        if (status.textContent !== label) status.textContent = label;
      }
      if (c.file && c.direction.textContent !== side) c.direction.textContent = side;
    }
  }

  function update(c) {
    const { x, y, visibility } = laneFor(c);
    position(c, x, y, visibility);
  }

  function stopTest() {
    clearTimeout(timer);
    if (tone) {
      tone.gain.cancelScheduledValues(ctx.currentTime);
      tone.gain.setTargetAtTime(0, ctx.currentTime, .009);
      tone = null;
    }
    current?.tile.classList.remove("listening");
    current = null;
    bar.hidden = true;
  }

  function test() {
    stopTest();
    resume();
    // Sweep the nearest row first. Re-evaluate each note's direction as the
    // scene moves, using the very same nodes that carry a local recording.
    const remaining = cameras.filter(c => !c.tile.inert);
    const outerColumns = remaining.length > 9 ? 4 : 3;
    let step = 0;
    function next() {
      if (!remaining.length) return stopTest();
      const columns = step < 3 ? 3 : outerColumns;
      const column = step < 3 ? step : (step - 3) % columns;
      const row = step < 3 ? 0 : 1 + Math.floor((step - 3) / columns);
      const score = c => {
        const { x, y, visibility } = lanes[c.i];
        return Math.hypot(x - (column / (columns - 1) - .5) * .68, y - [0, -.32, .32][row]) + 1 - visibility;
      };
      current?.tile.classList.remove("listening");
      remaining.sort((a, b) => score(a) - score(b));
      current = remaining.shift();
      current.tile.classList.add("listening");
      bar.hidden = false;
      update(current);
      const note = ctx.createOscillator();
      note.frequency.value = [330, 392, 494, 392, 494, 587, 247, 294, 330, 392, 494][step++];
      const env = tone = ctx.createGain(), now = ctx.currentTime;
      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(.12, now + .025);
      env.gain.exponentialRampToValueAtTime(.0001, now + .77);
      note.connect(env).connect(input(current));
      note.onended = () => { note.disconnect(); env.disconnect(); };
      note.start(now);
      note.stop(now + .8);
      timer = setTimeout(next, 835);
    }
    next();
  }

  return {
    resume, input, position, update, test, stopTest,
    get testing() { return !!current; },
    setWidth(value) { width = value; cameras.forEach(update); }
  };
}
