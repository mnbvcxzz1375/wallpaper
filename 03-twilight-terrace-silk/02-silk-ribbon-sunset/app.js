/* ==========================================================================
   暮海 · 丝带 | Twilight Terrace · Silk Ribbon — Standalone Wallpaper Engine Web Runtime
   - Native 2K (2720x1530) coastal twilight artwork
   - Restrained wind-drifting shallow-DOF petals matching painting wind flow
   - Twilight sea-mist sparkles + gentle 3D mouse parallax + optional breathing
   - Offline procedural ocean-breeze Web Audio ambience (default off)
   - 400-weight 0.00px centered minimalist clock + Media Integration + FPS limiter
   ========================================================================== */

(function () {
  "use strict";

  const THEME = {
    petalHue: "warm",
    windDir: -1
  };

  const state = {
    customimage: "",
    customvideo: "",
    brightness: 100,
    vignette: 14,

    parallax: 26,
    breathing: true,
    showpetals: true,
    petaldensity: 12,
    petalspeed: 68,
    showsparkles: true,
    sparkledensity: 24,
    breezeaudio: false,
    breezevolume: 28,

    showclock: false,
    clock24h: true,
    showseconds: false,
    showdate: true,
    clockpos: "left-center",
    clocksize: 96,
    clockopacity: 88,

    showmedia: false,
    showvisualizer: false,
    audioreact: 30,

    fpsLimit: 0,
    isPaused: false,
    localObjectUrl: ""
  };

  const mediaState = {
    enabled: true,
    playing: false,
    title: "",
    artist: ""
  };

  const isWallpaperEngine =
    typeof window.wallpaperRegisterAudioListener === "function" ||
    typeof window.wallpaperRegisterMediaPropertiesListener === "function";

  if (isWallpaperEngine) {
    document.body.classList.add("in-wallpaper-engine");
  }

  const el = {
    bgLayer: document.getElementById("bg-layer"),
    bgCustom: document.getElementById("bg-custom"),
    bgVideo: document.getElementById("bg-video"),
    canvasMid: document.getElementById("canvas-mid"),
    canvasFg: document.getElementById("canvas-fg"),
    clockHud: document.getElementById("clock-hud"),
    clockTime: document.getElementById("clock-time"),
    clockMeta: document.getElementById("clock-meta"),
    clockDate: document.getElementById("clock-date"),
    clockWeekday: document.getElementById("clock-weekday"),
    audioCanvas: document.getElementById("audio-filament"),
    mediaCapsule: document.getElementById("media-capsule"),
    mediaCover: document.getElementById("media-cover"),
    mediaTitle: document.getElementById("media-title"),
    mediaArtist: document.getElementById("media-artist")
  };

  const ctxMid = el.canvasMid.getContext("2d");
  const ctxFg = el.canvasFg.getContext("2d");
  const ctxAudio = el.audioCanvas.getContext("2d");

  // --------------------------------------------------------------------------
  // 1. Offline Procedural Twilight Ocean-Breeze Ambience (Web Audio API)
  // --------------------------------------------------------------------------
  const breezeSound = {
    ctx: null,
    masterGain: null,
    swellGain: null,
    filter: null
  };

  function createSeaNoiseBuffer(audioCtx) {
    const duration = 6;
    const sr = audioCtx.sampleRate;
    const len = sr * duration;
    const buf = audioCtx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        let sample = lastOut * 2.5;
        const fade = sr * 0.3;
        if (i < fade) sample *= i / fade;
        else if (i > len - fade) sample *= (len - i) / fade;
        out[i] = sample;
      }
    }
    return buf;
  }

  function ensureBreezeAudio() {
    if (breezeSound.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      const ctx = new AudioCtx();
      const src = ctx.createBufferSource();
      src.buffer = createSeaNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 340;
      filter.Q.value = 0.65;

      const swellGain = ctx.createGain();
      swellGain.gain.value = 0.72;

      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.value = 0.11;
      lfoDepth.gain.value = 0.22;
      lfo.connect(lfoDepth);
      lfoDepth.connect(swellGain.gain);

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0;

      src.connect(filter);
      filter.connect(swellGain);
      swellGain.connect(masterGain);
      masterGain.connect(ctx.destination);

      src.start();
      lfo.start();

      breezeSound.ctx = ctx;
      breezeSound.filter = filter;
      breezeSound.swellGain = swellGain;
      breezeSound.masterGain = masterGain;
      return true;
    } catch (_) {
      return false;
    }
  }

  function syncBreezeAudio() {
    const shouldPlay = state.breezeaudio && !state.isPaused && state.breezevolume > 0;
    if (!shouldPlay) {
      if (breezeSound.ctx && breezeSound.masterGain) {
        breezeSound.masterGain.gain.setTargetAtTime(0, breezeSound.ctx.currentTime, 0.25);
      }
      return;
    }
    if (!ensureBreezeAudio()) return;
    if (breezeSound.ctx.state === "suspended") {
      breezeSound.ctx.resume().catch(function () {});
    }
    const targetGain = (state.breezevolume / 100) * 0.2;
    breezeSound.masterGain.gain.setTargetAtTime(targetGain, breezeSound.ctx.currentTime, 0.35);
  }

  // --------------------------------------------------------------------------
  // 2. Visual Settings & Custom Background Override
  // --------------------------------------------------------------------------
  function applyVisualSettings() {
    const root = document.documentElement;
    document.body.setAttribute("data-clock-pos", state.clockpos);

    root.style.setProperty("--bg-brightness", (state.brightness / 100).toFixed(2));
    root.style.setProperty("--vignette-alpha", (state.vignette / 100).toFixed(2));
    root.style.setProperty("--clock-scale", (state.clocksize / 100).toFixed(2));
    root.style.setProperty("--clock-opacity", (state.clockopacity / 100).toFixed(2));

    el.clockHud.classList.toggle("is-hidden", !state.showclock);
    el.clockMeta.classList.toggle("is-hidden", !state.showdate);
    el.audioCanvas.classList.toggle("is-hidden", !state.showvisualizer);

    const ctrlClock = document.getElementById("ctrl-clock");
    if (ctrlClock) ctrlClock.checked = state.showclock;

    updateMediaVisibility();
    syncBreezeAudio();
  }

  function applyBackgroundMedia() {
    if (state.customvideo) {
      const videoSrc = state.customvideo.startsWith("blob:")
        ? state.customvideo
        : "file:///" + state.customvideo;
      if (el.bgVideo.src !== videoSrc) el.bgVideo.src = videoSrc;
      el.bgLayer.classList.remove("has-custom");
      el.bgLayer.classList.add("has-video");
      const p = el.bgVideo.play();
      if (p && typeof p.catch === "function") p.catch(function () {});
      return;
    }

    el.bgLayer.classList.remove("has-video");
    el.bgVideo.pause();
    el.bgVideo.removeAttribute("src");

    if (state.customimage) {
      el.bgCustom.src = state.customimage.startsWith("blob:")
        ? state.customimage
        : "file:///" + state.customimage;
      el.bgLayer.classList.add("has-custom");
    } else {
      el.bgLayer.classList.remove("has-custom");
      el.bgCustom.removeAttribute("src");
    }
  }

  function updateMediaVisibility() {
    const shouldShow = state.showmedia && mediaState.enabled && mediaState.playing && Boolean(mediaState.title);
    el.mediaCapsule.classList.toggle("is-hidden", !state.showmedia);
    el.mediaCapsule.classList.toggle("is-idle", !shouldShow);
  }

  // --------------------------------------------------------------------------
  // 3. Minimalist Clock
  // --------------------------------------------------------------------------
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

  function updateClock() {
    const now = new Date();
    let hours = now.getHours();
    const mins = String(now.getMinutes()).padStart(2, "0");
    const secs = String(now.getSeconds()).padStart(2, "0");
    if (!state.clock24h) hours = hours % 12 || 12;

    const hh = String(hours).padStart(2, "0");
    el.clockTime.textContent = state.showseconds ? `${hh}:${mins}:${secs}` : `${hh}:${mins}`;
    el.clockDate.textContent = `${MONTHS[now.getMonth()]} ${String(now.getDate()).padStart(2, "0")}`;
    el.clockWeekday.textContent = WEEKDAYS[now.getDay()];
  }

  // --------------------------------------------------------------------------
  // 4. Optional Audio Spectrum
  // --------------------------------------------------------------------------
  const BAND_COUNT = 28;
  const smoothedBands = new Float32Array(BAND_COUNT);
  const rawAudio = new Float32Array(128);
  let bassEnergy = 0;
  let lastAudioEventTime = 0;

  function onWallpaperAudio(audioArray) {
    if (!audioArray || audioArray.length < 64) return;
    lastAudioEventTime = performance.now();
    for (let i = 0; i < 128 && i < audioArray.length; i++) {
      rawAudio[i] = Math.min(Math.max(audioArray[i] || 0, 0), 1.4);
    }
  }

  function updateAudioEnergy(dt) {
    const liveRecent = performance.now() - lastAudioEventTime < 1500;
    let bassSum = 0;
    for (let b = 0; b < BAND_COUNT; b++) {
      let target = 0;
      if (liveRecent) {
        const idxL = Math.min(63, Math.floor(b * 1.5));
        target = Math.min(1, ((rawAudio[idxL] || 0) + (rawAudio[64 + idxL] || 0)) * 0.5);
      }
      const rate = target > smoothedBands[b] ? Math.min(1, dt * 14) : Math.min(1, dt * 6);
      smoothedBands[b] += (target - smoothedBands[b]) * rate;
      if (b < 6) bassSum += smoothedBands[b];
    }
    bassEnergy = bassSum / 6;
  }

  function renderAudioFilament() {
    if (!state.showvisualizer || !state.showclock) return;
    const w = el.audioCanvas.width;
    const h = el.audioCanvas.height;
    ctxAudio.clearRect(0, 0, w, h);

    const gap = w / BAND_COUNT;
    const baseY = h * 0.72;
    ctxAudio.strokeStyle = "rgba(218, 236, 255, 0.22)";
    ctxAudio.lineWidth = 1;
    ctxAudio.beginPath();
    ctxAudio.moveTo(0, baseY);
    ctxAudio.lineTo(w, baseY);
    ctxAudio.stroke();

    for (let i = 0; i < BAND_COUNT; i++) {
      const v = smoothedBands[i];
      const barH = Math.max(1, v * (h * 0.62));
      const alpha = 0.24 + v * 0.62;
      ctxAudio.fillStyle = `rgba(236, 246, 255, ${alpha.toFixed(2)})`;
      ctxAudio.fillRect(i * gap + gap * 0.35, baseY - barH, 1.5, barH);
    }
  }

  // --------------------------------------------------------------------------
  // 5. Restrained Wind-Drifting Petals & Twilight Sparkles
  // --------------------------------------------------------------------------
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const mouse = { tx: 0, ty: 0, x: 0, y: 0, vx: 0 };
  let petals = [];
  let sparkles = [];

  function resizeCanvases() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    [el.canvasMid, el.canvasFg].forEach(function (c) {
      c.width = Math.floor(viewW * dpr);
      c.height = Math.floor(viewH * dpr);
      c.style.width = viewW + "px";
      c.style.height = viewH + "px";
    });
  }

  function createPetal(initialSpread) {
    const r = Math.random();
    const layer = r < 0.44 ? 0 : r < 0.86 ? 1 : 2;
    const size =
      layer === 0 ? 3.2 + Math.random() * 2.8 :
      layer === 1 ? 5.8 + Math.random() * 4.6 :
      12.5 + Math.random() * 9.5;

    const fromSide = !initialSpread && Math.random() < 0.72;
    let startX;
    if (initialSpread) {
      startX = Math.random() * (viewW + 160) - 80;
    } else if (fromSide) {
      startX = THEME.windDir < 0
        ? viewW + 25 + Math.random() * 90
        : -25 - Math.random() * 90;
    } else {
      startX = Math.random() * (viewW + 120) - 60;
    }

    return {
      layer: layer,
      x: startX,
      y: initialSpread
        ? Math.random() * (viewH + 80) - 40
        : fromSide
          ? Math.random() * viewH * 0.82 - 20
          : -25 - Math.random() * 90,
      size: size,
      vx: THEME.windDir * (0.34 + Math.random() * 0.42) * (layer === 2 ? 1.38 : layer === 1 ? 1.0 : 0.62),
      vy: (0.11 + Math.random() * 0.18) * (layer === 2 ? 1.15 : layer === 1 ? 0.88 : 0.55),
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.015,
      flipPhase: Math.random() * Math.PI * 2,
      flipSpeed: 0.48 + Math.random() * 0.9,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 0.14 + Math.random() * 0.28,
      alpha:
        layer === 0 ? 0.18 + Math.random() * 0.16 :
        layer === 1 ? 0.34 + Math.random() * 0.28 :
        0.14 + Math.random() * 0.16,
      tint: Math.random()
    };
  }

  function createSparkle() {
    return {
      x: Math.random() * viewW,
      y: Math.random() * viewH,
      r: 0.6 + Math.random() * 1.15,
      vx: THEME.windDir * (0.04 + Math.random() * 0.09),
      vy: -(0.02 + Math.random() * 0.08),
      phase: Math.random() * Math.PI * 2,
      speed: 0.45 + Math.random() * 1.15,
      alpha: 0.14 + Math.random() * 0.34,
      depth: 0.3 + Math.random() * 0.7,
      warm: Math.random() > 0.62
    };
  }

  function syncParticles() {
    const pTarget = state.showpetals ? state.petaldensity : 0;
    while (petals.length < pTarget) petals.push(createPetal(true));
    if (petals.length > pTarget) petals.length = pTarget;

    const sTarget = state.showsparkles ? state.sparkledensity : 0;
    while (sparkles.length < sTarget) sparkles.push(createSparkle());
    if (sparkles.length > sTarget) sparkles.length = sTarget;
  }

  function drawPetal(ctx, p, ox, oy, warmPalette) {
    const flip = 0.36 + 0.64 * Math.abs(Math.cos(p.flipPhase));
    const s = p.size;

    ctx.save();
    ctx.translate(p.x + ox, p.y + oy);
    ctx.rotate(p.rot);
    ctx.scale(1, flip);
    ctx.globalAlpha = p.alpha;

    if (p.layer === 2) {
      const grad = ctx.createRadialGradient(0, -s * 0.1, s * 0.04, 0, 0, s * 1.05);
      grad.addColorStop(0, warmPalette ? "rgba(255, 248, 238, 0.82)" : "rgba(240, 248, 255, 0.82)");
      grad.addColorStop(0.55, warmPalette ? "rgba(244, 224, 206, 0.42)" : "rgba(196, 222, 246, 0.44)");
      grad.addColorStop(1, "rgba(168, 198, 232, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.72, s * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const grad = ctx.createLinearGradient(0, -s * 0.85, 0, s * 0.48);
    if (warmPalette && p.tint > 0.45) {
      grad.addColorStop(0, "rgba(255, 251, 244, 0.95)");
      grad.addColorStop(0.62, "rgba(248, 226, 206, 0.84)");
      grad.addColorStop(1, "rgba(204, 174, 162, 0.64)");
    } else {
      grad.addColorStop(0, "rgba(250, 253, 255, 0.95)");
      grad.addColorStop(0.62, "rgba(214, 232, 248, 0.84)");
      grad.addColorStop(1, "rgba(154, 184, 214, 0.62)");
    }
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, s * 0.46);
    ctx.bezierCurveTo(-s * 0.68, s * 0.08, -s * 0.64, -s * 0.72, -s * 0.08, -s * 0.82);
    ctx.quadraticCurveTo(0, -s * 0.72, s * 0.08, -s * 0.82);
    ctx.bezierCurveTo(s * 0.64, -s * 0.72, s * 0.68, s * 0.08, 0, s * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function updateAndRenderParticles(dt, timeSec) {
    ctxMid.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxFg.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxMid.clearRect(0, 0, viewW, viewH);
    ctxFg.clearRect(0, 0, viewW, viewH);

    const speed = (state.petalspeed / 100) * 60 * dt;
    const parallaxPx = (state.parallax / 100) * 22;
    const reactBoost = 1 + bassEnergy * (state.audioreact / 100) * 1.1;
    const warmPalette = THEME.petalHue === "warm";

    if (state.showsparkles && sparkles.length > 0) {
      for (let i = 0; i < sparkles.length; i++) {
        const m = sparkles[i];
        m.phase += m.speed * dt;
        m.x += (m.vx + Math.sin(timeSec * 0.3 + m.phase) * 0.04) * 60 * dt;
        m.y += m.vy * 60 * dt;
        if (m.y < -12) { m.y = viewH + 10; m.x = Math.random() * viewW; }
        if (m.x < -12) m.x = viewW + 10;
        if (m.x > viewW + 12) m.x = -10;

        const twinkle = 0.34 + 0.66 * Math.sin(m.phase);
        const a = Math.min(0.76, m.alpha * twinkle * reactBoost);
        const px = m.x - mouse.x * parallaxPx * m.depth * 0.55;
        const py = m.y - mouse.y * parallaxPx * m.depth * 0.55;

        ctxMid.fillStyle = (m.warm || warmPalette)
          ? `rgba(255, 240, 214, ${a.toFixed(3)})`
          : `rgba(216, 236, 255, ${a.toFixed(3)})`;
        ctxMid.beginPath();
        ctxMid.arc(px, py, m.r, 0, Math.PI * 2);
        ctxMid.fill();
      }
    }

    if (state.showpetals && petals.length > 0) {
      const gust = Math.sin(timeSec * 0.32) * 0.14 + mouse.vx * 0.03;
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.swayPhase += 0.76 * dt;
        p.flipPhase += p.flipSpeed * dt;
        p.rot += p.rotSpeed * speed;
        p.x += (p.vx + Math.sin(p.swayPhase) * p.swayAmp + gust) * speed;
        p.y += (p.vy + Math.cos(p.swayPhase * 0.7) * 0.12) * speed;

        const outOfBounds =
          p.y > viewH + 60 ||
          (THEME.windDir < 0 ? p.x < -90 : p.x > viewW + 90);
        if (outOfBounds) {
          petals[i] = createPetal(false);
          continue;
        }

        const depth = p.layer === 0 ? 0.3 : p.layer === 1 ? 0.72 : 1.5;
        const ox = -mouse.x * parallaxPx * depth;
        const oy = -mouse.y * parallaxPx * depth;
        drawPetal(p.layer === 2 ? ctxFg : ctxMid, p, ox, oy, warmPalette);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 6. Gentle 3D Parallax & Ultra-Slow Breathing
  // --------------------------------------------------------------------------
  function updateParallax(dt, timeSec) {
    const smooth = Math.min(1, dt * 3.6);
    mouse.vx = (mouse.tx - mouse.x) * 10;
    mouse.x += (mouse.tx - mouse.x) * smooth;
    mouse.y += (mouse.ty - mouse.y) * smooth;

    const p = state.parallax / 100;
    const sx = -mouse.x * 15 * p;
    const sy = -mouse.y * 9 * p;
    const ry = mouse.x * 0.8 * p;
    const rx = -mouse.y * 0.65 * p;
    const scale = state.breathing ? 1.008 + Math.sin(timeSec * 0.28) * 0.006 : 1.0;

    el.bgLayer.style.transform =
      `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) ` +
      `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
  }

  window.addEventListener("mousemove", function (e) {
    mouse.tx = (e.clientX / Math.max(1, viewW) - 0.5) * 2;
    mouse.ty = (e.clientY / Math.max(1, viewH) - 0.5) * 2;
  });

  window.addEventListener("mouseleave", function () {
    mouse.tx = 0;
    mouse.ty = 0;
  });

  window.addEventListener("resize", resizeCanvases);

  // --------------------------------------------------------------------------
  // 7. Official Wallpaper Engine Global Listeners
  // --------------------------------------------------------------------------
  window.wallpaperPropertyListener = {
    applyUserProperties: function (properties) {
      if (!properties) return;
      if (properties.customimage !== undefined) {
        state.customimage = properties.customimage.value || "";
        applyBackgroundMedia();
      }
      if (properties.customvideo !== undefined) {
        state.customvideo = properties.customvideo.value || "";
        applyBackgroundMedia();
      }
      if (properties.brightness) state.brightness = Number(properties.brightness.value);
      if (properties.vignette) state.vignette = Number(properties.vignette.value);

      if (properties.parallax) state.parallax = Number(properties.parallax.value);
      if (properties.breathing !== undefined) state.breathing = Boolean(properties.breathing.value);
      if (properties.showpetals !== undefined) state.showpetals = Boolean(properties.showpetals.value);
      if (properties.petaldensity) state.petaldensity = Number(properties.petaldensity.value);
      if (properties.petalspeed) state.petalspeed = Number(properties.petalspeed.value);
      if (properties.showsparkles !== undefined) state.showsparkles = Boolean(properties.showsparkles.value);
      if (properties.sparkledensity) state.sparkledensity = Number(properties.sparkledensity.value);
      if (properties.breezeaudio !== undefined) state.breezeaudio = Boolean(properties.breezeaudio.value);
      if (properties.breezevolume) state.breezevolume = Number(properties.breezevolume.value);

      if (properties.showclock !== undefined) state.showclock = Boolean(properties.showclock.value);
      if (properties.clock24h !== undefined) state.clock24h = Boolean(properties.clock24h.value);
      if (properties.showseconds !== undefined) state.showseconds = Boolean(properties.showseconds.value);
      if (properties.showdate !== undefined) state.showdate = Boolean(properties.showdate.value);
      if (properties.clockpos) state.clockpos = properties.clockpos.value;
      if (properties.clocksize) state.clocksize = Number(properties.clocksize.value);
      if (properties.clockopacity) state.clockopacity = Number(properties.clockopacity.value);

      if (properties.showmedia !== undefined) state.showmedia = Boolean(properties.showmedia.value);
      if (properties.showvisualizer !== undefined) state.showvisualizer = Boolean(properties.showvisualizer.value);
      if (properties.audioreact) state.audioreact = Number(properties.audioreact.value);

      syncParticles();
      applyVisualSettings();
      updateClock();
    },

    applyGeneralProperties: function (properties) {
      if (properties && typeof properties.fps === "number") {
        state.fpsLimit = properties.fps;
      }
    },

    setPaused: function (isPaused) {
      state.isPaused = Boolean(isPaused);
      syncBreezeAudio();
      if (el.bgLayer.classList.contains("has-video")) {
        if (state.isPaused) el.bgVideo.pause();
        else {
          const p = el.bgVideo.play();
          if (p && typeof p.catch === "function") p.catch(function () {});
        }
      }
    }
  };

  if (typeof window.wallpaperRegisterAudioListener === "function") {
    window.wallpaperRegisterAudioListener(onWallpaperAudio);
  }
  if (typeof window.wallpaperRegisterMediaStatusListener === "function") {
    window.wallpaperRegisterMediaStatusListener(function (ev) {
      mediaState.enabled = Boolean(ev && ev.enabled);
      updateMediaVisibility();
    });
  }
  if (typeof window.wallpaperRegisterMediaPropertiesListener === "function") {
    window.wallpaperRegisterMediaPropertiesListener(function (ev) {
      if (!ev) return;
      mediaState.title = ev.title || "";
      mediaState.artist = ev.artist || ev.albumArtist || "";
      el.mediaTitle.textContent = mediaState.title;
      el.mediaArtist.textContent = mediaState.artist;
      if (mediaState.title) mediaState.playing = true;
      updateMediaVisibility();
    });
  }
  if (typeof window.wallpaperRegisterMediaThumbnailListener === "function") {
    window.wallpaperRegisterMediaThumbnailListener(function (ev) {
      if (!ev) return;
      if (ev.thumbnail) {
        el.mediaCover.src = ev.thumbnail;
        el.mediaCover.classList.add("has-src");
      } else {
        el.mediaCover.removeAttribute("src");
        el.mediaCover.classList.remove("has-src");
      }
      if (ev.primaryColor) document.documentElement.style.setProperty("--media-tint", ev.primaryColor);
      if (ev.textColor) document.documentElement.style.setProperty("--media-text", ev.textColor);
    });
  }
  if (typeof window.wallpaperRegisterMediaPlaybackListener === "function") {
    window.wallpaperRegisterMediaPlaybackListener(function (ev) {
      if (!ev) return;
      const playingVal =
        window.wallpaperMediaIntegration && window.wallpaperMediaIntegration.PLAYBACK_PLAYING !== undefined
          ? window.wallpaperMediaIntegration.PLAYBACK_PLAYING
          : 1;
      mediaState.playing = ev.state === playingVal;
      updateMediaVisibility();
    });
  }

  // --------------------------------------------------------------------------
  // 8. FPS-Limited Animation Loop
  // --------------------------------------------------------------------------
  let lastSec = performance.now() / 1000;
  let fpsThreshold = 0;

  function renderFrame() {
    window.requestAnimationFrame(renderFrame);
    const nowSec = performance.now() / 1000;
    const dt = Math.min(nowSec - lastSec, 0.1);
    lastSec = nowSec;
    if (state.isPaused) return;

    if (state.fpsLimit > 0) {
      fpsThreshold += dt;
      const budget = 1.0 / state.fpsLimit;
      if (fpsThreshold < budget) return;
      fpsThreshold %= budget;
    }

    updateAudioEnergy(dt);
    updateParallax(dt, nowSec);
    updateAndRenderParticles(dt, nowSec);
    renderAudioFilament();
  }

  // --------------------------------------------------------------------------
  // 9. Browser Preview Controls
  // --------------------------------------------------------------------------
  function initPreviewStudio() {
    if (isWallpaperEngine) return;

    const studio = document.getElementById("preview-studio");
    const toggleBtn = document.getElementById("studio-toggle");
    const closeBtn = document.getElementById("studio-close");
    const clockQuickBtn = document.getElementById("clock-quick-btn");
    const dropZone = document.getElementById("drop-zone");
    const fileInput = document.getElementById("local-file-input");
    const resetBtn = document.getElementById("reset-media-btn");
    const toast = document.getElementById("studio-toast");

    const ctrlClock = document.getElementById("ctrl-clock");
    const ctrlClockPos = document.getElementById("ctrl-clock-pos");
    const ctrlPetals = document.getElementById("ctrl-petals");
    const ctrlSparkles = document.getElementById("ctrl-sparkles");
    const ctrlBreathing = document.getElementById("ctrl-breathing");
    const ctrlBreezeAudio = document.getElementById("ctrl-breeze-audio");
    const ctrlVis = document.getElementById("ctrl-vis");
    const ctrlPetalDensity = document.getElementById("ctrl-petal-density");
    const ctrlParallax = document.getElementById("ctrl-parallax");

    function toggleStudio() { studio.classList.toggle("collapsed"); }
    toggleBtn.addEventListener("click", function () {
      this.blur();
      toggleStudio();
    });
    closeBtn.addEventListener("click", function () { studio.classList.add("collapsed"); });

    clockQuickBtn.addEventListener("click", function () {
      this.blur();
      state.showclock = !state.showclock;
      applyVisualSettings();
    });

    window.addEventListener("keydown", function (e) {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
      if (e.key === "c" || e.key === "C") {
        state.showclock = !state.showclock;
        applyVisualSettings();
      } else if (e.key === "h" || e.key === "H") {
        toggleStudio();
      }
    });

    ctrlClock.addEventListener("change", function () {
      state.showclock = ctrlClock.checked;
      applyVisualSettings();
    });

    ctrlClockPos.addEventListener("change", function () {
      state.clockpos = ctrlClockPos.value;
      applyVisualSettings();
    });

    ctrlPetals.addEventListener("change", function () {
      state.showpetals = ctrlPetals.checked;
      syncParticles();
    });

    ctrlSparkles.addEventListener("change", function () {
      state.showsparkles = ctrlSparkles.checked;
      syncParticles();
    });

    ctrlBreathing.addEventListener("change", function () {
      state.breathing = ctrlBreathing.checked;
    });

    ctrlBreezeAudio.addEventListener("change", function () {
      state.breezeaudio = ctrlBreezeAudio.checked;
      syncBreezeAudio();
    });

    ctrlVis.addEventListener("change", function () {
      state.showvisualizer = ctrlVis.checked;
      applyVisualSettings();
    });

    ctrlPetalDensity.addEventListener("input", function () {
      state.petaldensity = Number(ctrlPetalDensity.value);
      document.getElementById("val-petals").textContent = String(state.petaldensity);
      syncParticles();
    });

    ctrlParallax.addEventListener("input", function () {
      state.parallax = Number(ctrlParallax.value);
      document.getElementById("val-parallax").textContent = state.parallax + "%";
    });

    function loadFile(file) {
      if (!file) return;
      if (state.localObjectUrl) URL.revokeObjectURL(state.localObjectUrl);
      const url = URL.createObjectURL(file);
      state.localObjectUrl = url;
      if (file.type.startsWith("video/")) {
        state.customimage = "";
        state.customvideo = url;
        applyBackgroundMedia();
        toast.textContent = file.name.toLowerCase().endsWith(".mp4")
          ? "已载入视频预览（导入 Wallpaper Engine 网页壁纸时需转为 .webm）"
          : "已载入循环视频：" + file.name;
      } else if (file.type.startsWith("image/")) {
        state.customvideo = "";
        state.customimage = url;
        applyBackgroundMedia();
        toast.textContent = "已载入图片：" + file.name;
      }
    }

    fileInput.addEventListener("change", function () {
      if (fileInput.files && fileInput.files[0]) loadFile(fileInput.files[0]);
    });

    resetBtn.addEventListener("click", function () {
      state.customimage = "";
      state.customvideo = "";
      applyBackgroundMedia();
      applyVisualSettings();
      toast.textContent = "已恢复内置 2K 原画。";
    });

    ["dragenter", "dragover"].forEach(function (n) {
      window.addEventListener(n, function (e) { e.preventDefault(); dropZone.classList.add("drag-over"); });
    });
    ["dragleave", "drop"].forEach(function (n) {
      window.addEventListener(n, function (e) { e.preventDefault(); dropZone.classList.remove("drag-over"); });
    });
    window.addEventListener("drop", function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        loadFile(e.dataTransfer.files[0]);
      }
    });
  }

  resizeCanvases();
  syncParticles();
  applyVisualSettings();
  applyBackgroundMedia();
  updateClock();
  setInterval(updateClock, 1000);
  initPreviewStudio();
  window.requestAnimationFrame(renderFrame);
})();
