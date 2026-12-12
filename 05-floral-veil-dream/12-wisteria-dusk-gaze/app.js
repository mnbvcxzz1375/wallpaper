/* ==========================================================================
   花掩容 · 紫藤梦境 | Floral Veil · Wisteria Dusk Dream — Standalone 4K+ Wallpaper Engine Web Runtime
   - Native 4K+ (5440x3060) floral artwork, zero blackout transition
   - Tailored shallow-DOF botanical particles & luminous motes (mode: wisteria)
   - Gentle 3D mouse parallax + ultra-slow breathing + offline breeze Web Audio
   - Unified Clock & Media HUD hidden by default (centered at 24.8% x 47.2%)
   ========================================================================== */

(function () {
  "use strict";

  const THEME = {
    mode: "wisteria",
    windDir: -1,
    currentNum: 12,
    demoSong: "Lilac Twilight Cascade",
    siblings: [{"num": 1, "slug": "01-sakura-daisy-veil"}, {"num": 2, "slug": "02-meadow-dew-veil"}, {"num": 3, "slug": "03-moonlit-magnolia-veil"}, {"num": 4, "slug": "04-crimson-candle-veil"}, {"num": 5, "slug": "05-blush-daisy-macro"}, {"num": 6, "slug": "06-summer-grass-macro"}, {"num": 7, "slug": "07-autumn-maple-dew"}, {"num": 8, "slug": "08-lotus-water-dream"}, {"num": 9, "slug": "09-sakura-branch-gaze"}, {"num": 10, "slug": "10-magnolia-mist-gaze"}, {"num": 11, "slug": "11-nocturne-rose-veil"}, {"num": 12, "slug": "12-wisteria-dusk-gaze"}]
  };

  const state = {
    customimage: "",
    customvideo: "",
    brightness: 100,
    vignette: 10,

    parallax: 24,
    breathing: true,
    showpetals: true,
    petaldensity: 14,
    petalspeed: 68,
    showsparkles: true,
    sparkledensity: 24,
    breezeaudio: false,
    breezevolume: 26,

    showclock: false,
    clock24h: true,
    showseconds: false,
    showdate: true,
    clockpos: "left-center",
    clocksize: 94,
    clockopacity: 90,

    showmedia: false,
    previewMediaDemo: false,
    showvisualizer: false,
    audioreact: 28,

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
  // 1. Offline Procedural Gentle Garden Breeze Ambience (Web Audio API)
  // --------------------------------------------------------------------------
  const breezeSound = { ctx: null, masterGain: null };

  function createBreezeNoiseBuffer(audioCtx) {
    const duration = 6;
    const sr = audioCtx.sampleRate;
    const len = sr * duration;
    const buf = audioCtx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.018 * white) / 1.018;
        let sample = lastOut * 2.2;
        const fade = sr * 0.35;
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
      src.buffer = createBreezeNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 420;
      filter.Q.value = 0.7;

      const swellGain = ctx.createGain();
      swellGain.gain.value = 0.7;

      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.value = 0.1;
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
    const targetGain = (state.breezevolume / 100) * 0.18;
    breezeSound.masterGain.gain.setTargetAtTime(targetGain, breezeSound.ctx.currentTime, 0.35);
  }

  // --------------------------------------------------------------------------
  // 2. Visual Settings & Custom Background Override
  // --------------------------------------------------------------------------
  function updateMediaVisibility() {
    const weLive = state.showmedia && mediaState.enabled && mediaState.playing && Boolean(mediaState.title);
    const demoLive = !isWallpaperEngine && state.previewMediaDemo;
    const show = weLive || demoLive;

    if (demoLive && !mediaState.title) {
      el.mediaTitle.textContent = THEME.demoSong;
      el.mediaArtist.textContent = "Floral Dream · Preview";
    }

    el.mediaCapsule.classList.toggle("is-hidden", !show);
    el.mediaCapsule.classList.toggle("is-idle", !show);
  }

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
    const ctrlMedia = document.getElementById("ctrl-media");
    if (ctrlMedia) ctrlMedia.checked = state.previewMediaDemo;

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

  // --------------------------------------------------------------------------
  // 3. Minimalist Clock (400-weight, 0.00px centered meta)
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
  // 4. Optional Hairline Audio Spectrum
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
    ctxAudio.strokeStyle = "rgba(255, 242, 248, 0.24)";
    ctxAudio.lineWidth = 1;
    ctxAudio.beginPath();
    ctxAudio.moveTo(0, baseY);
    ctxAudio.lineTo(w, baseY);
    ctxAudio.stroke();

    for (let i = 0; i < BAND_COUNT; i++) {
      const v = smoothedBands[i];
      const barH = Math.max(1, v * (h * 0.62));
      const alpha = 0.28 + v * 0.62;
      ctxAudio.fillStyle = `rgba(255, 248, 252, ${alpha.toFixed(2)})`;
      ctxAudio.fillRect(i * gap + gap * 0.35, baseY - barH, 1.5, barH);
    }
  }

  // --------------------------------------------------------------------------
  // 5. Tailored Shallow-DOF Botanical Particles, Luminous Motes & Lotus Ripples
  // --------------------------------------------------------------------------
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const mouse = { tx: 0, ty: 0, x: 0, y: 0, vx: 0 };
  let petals = [];
  let sparkles = [];
  let ripples = [];

  const PALETTES = {
    sakura: {
      fg0: "rgba(255, 244, 248, 0.76)", fg1: "rgba(248, 204, 218, 0.36)",
      p0: "rgba(255, 250, 252, 0.94)", p1: "rgba(250, 212, 224, 0.86)", p2: "rgba(232, 168, 190, 0.66)",
      sparkWarm: "255, 242, 218", sparkCool: "255, 232, 242"
    },
    meadow: {
      fg0: "rgba(255, 252, 234, 0.72)", fg1: "rgba(236, 240, 198, 0.34)",
      p0: "rgba(255, 253, 242, 0.92)", p1: "rgba(242, 244, 206, 0.82)", p2: "rgba(196, 216, 152, 0.56)",
      sparkWarm: "255, 246, 204", sparkCool: "230, 246, 202"
    },
    magnolia: {
      fg0: "rgba(246, 252, 255, 0.76)", fg1: "rgba(206, 226, 242, 0.36)",
      p0: "rgba(252, 254, 255, 0.95)", p1: "rgba(228, 240, 248, 0.84)", p2: "rgba(174, 202, 220, 0.62)",
      sparkWarm: "238, 248, 255", sparkCool: "198, 226, 248"
    },
    crimson: {
      fg0: "rgba(214, 68, 86, 0.64)", fg1: "rgba(148, 28, 46, 0.32)",
      p0: "rgba(224, 86, 102, 0.92)", p1: "rgba(166, 30, 50, 0.86)", p2: "rgba(96, 14, 28, 0.72)",
      sparkWarm: "255, 214, 154", sparkCool: "248, 178, 140"
    },
    maple: {
      fg0: "rgba(244, 128, 72, 0.66)", fg1: "rgba(186, 62, 34, 0.32)",
      p0: "rgba(248, 156, 86, 0.92)", p1: "rgba(204, 68, 36, 0.86)", p2: "rgba(132, 34, 22, 0.72)",
      sparkWarm: "255, 226, 172", sparkCool: "242, 188, 142"
    },
    lotus: {
      fg0: "rgba(255, 242, 246, 0.68)", fg1: "rgba(232, 206, 218, 0.30)",
      p0: "rgba(255, 248, 250, 0.92)", p1: "rgba(244, 214, 226, 0.82)", p2: "rgba(196, 166, 184, 0.60)",
      sparkWarm: "226, 248, 246", sparkCool: "248, 236, 244"
    },
    wisteria: {
      fg0: "rgba(250, 242, 255, 0.74)", fg1: "rgba(220, 194, 244, 0.36)",
      p0: "rgba(252, 246, 255, 0.94)", p1: "rgba(226, 200, 246, 0.84)", p2: "rgba(184, 152, 218, 0.64)",
      sparkWarm: "255, 242, 214", sparkCool: "234, 214, 255"
    },
    rose_warm: {
      fg0: "rgba(255, 242, 236, 0.74)", fg1: "rgba(248, 204, 198, 0.36)",
      p0: "rgba(255, 248, 244, 0.94)", p1: "rgba(250, 208, 206, 0.86)", p2: "rgba(224, 164, 166, 0.66)",
      sparkWarm: "255, 238, 198", sparkCool: "255, 226, 220"
    },
    cosmos: {
      fg0: "rgba(255, 240, 246, 0.72)", fg1: "rgba(250, 198, 218, 0.34)",
      p0: "rgba(255, 248, 252, 0.94)", p1: "rgba(252, 202, 222, 0.86)", p2: "rgba(236, 154, 186, 0.66)",
      sparkWarm: "255, 250, 236", sparkCool: "230, 244, 255"
    }
  };

  const pal = PALETTES[THEME.mode] || PALETTES.sakura;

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
    const layer = r < 0.42 ? 0 : r < 0.84 ? 1 : 2;
    const isMaple = THEME.mode === "maple";
    const size =
      layer === 0 ? (isMaple ? 4.8 : 3.2) + Math.random() * 2.8 :
      layer === 1 ? (isMaple ? 8.2 : 5.8) + Math.random() * 4.4 :
      12.5 + Math.random() * 9.0;

    const fromSide = !initialSpread && Math.random() < 0.7;
    let startX;
    if (initialSpread) {
      startX = Math.random() * (viewW + 140) - 70;
    } else if (fromSide) {
      startX = THEME.windDir < 0
        ? viewW + 25 + Math.random() * 80
        : -25 - Math.random() * 80;
    } else {
      startX = Math.random() * (viewW + 100) - 50;
    }

    return {
      layer: layer,
      x: startX,
      y: initialSpread
        ? Math.random() * (viewH + 80) - 40
        : fromSide
          ? Math.random() * viewH * 0.84 - 20
          : -25 - Math.random() * 80,
      size: size,
      vx: THEME.windDir * (0.28 + Math.random() * 0.38) * (layer === 2 ? 1.35 : layer === 1 ? 1.0 : 0.62),
      vy: (THEME.mode === "meadow" ? -0.04 + Math.random() * 0.14 : 0.10 + Math.random() * 0.18) * (layer === 2 ? 1.12 : layer === 1 ? 0.88 : 0.56),
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.015,
      flipPhase: Math.random() * Math.PI * 2,
      flipSpeed: 0.45 + Math.random() * 0.85,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 0.14 + Math.random() * 0.28,
      alpha:
        layer === 0 ? 0.18 + Math.random() * 0.16 :
        layer === 1 ? 0.34 + Math.random() * 0.28 :
        0.13 + Math.random() * 0.15
    };
  }

  function createSparkle() {
    return {
      x: Math.random() * viewW,
      y: Math.random() * viewH,
      r: 0.7 + Math.random() * 1.45,
      vx: THEME.windDir * (0.04 + Math.random() * 0.08),
      vy: -(0.03 + Math.random() * 0.08),
      phase: Math.random() * Math.PI * 2,
      speed: 0.48 + Math.random() * 1.1,
      alpha: 0.16 + Math.random() * 0.36,
      depth: 0.3 + Math.random() * 0.7,
      warm: Math.random() > 0.45
    };
  }

  function createRipple() {
    return {
      x: (0.06 + Math.random() * 0.36) * viewW,
      y: (0.14 + Math.random() * 0.74) * viewH,
      r: 4 + Math.random() * 10,
      maxR: 38 + Math.random() * 54,
      speed: 7 + Math.random() * 6,
      alpha: 0.16 + Math.random() * 0.12
    };
  }

  function syncParticles() {
    const pTarget = state.showpetals ? state.petaldensity : 0;
    while (petals.length < pTarget) petals.push(createPetal(true));
    if (petals.length > pTarget) petals.length = pTarget;

    const sTarget = state.showsparkles ? state.sparkledensity : 0;
    while (sparkles.length < sTarget) sparkles.push(createSparkle());
    if (sparkles.length > sTarget) sparkles.length = sTarget;

    if (THEME.mode === "lotus") {
      const rTarget = state.showpetals ? 5 : 0;
      while (ripples.length < rTarget) ripples.push(createRipple());
      if (ripples.length > rTarget) ripples.length = rTarget;
    }
  }

  function drawPetal(ctx, p, ox, oy) {
    const flip = 0.36 + 0.64 * Math.abs(Math.cos(p.flipPhase));
    const s = p.size;

    ctx.save();
    ctx.translate(p.x + ox, p.y + oy);
    ctx.rotate(p.rot);
    ctx.scale(1, flip);
    ctx.globalAlpha = p.alpha;

    if (p.layer === 2) {
      const grad = ctx.createRadialGradient(0, -s * 0.08, s * 0.04, 0, 0, s * 1.05);
      grad.addColorStop(0, pal.fg0);
      grad.addColorStop(0.55, pal.fg1);
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.72, s * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (THEME.mode === "meadow") {
      // Delicate sunlit dandelion seed wisp
      ctx.strokeStyle = pal.p0;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.7);
      ctx.lineTo(0, -s * 0.2);
      ctx.stroke();
      for (let k = -2; k <= 2; k++) {
        const ang = -Math.PI / 2 + k * 0.34;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.2);
        ctx.lineTo(Math.cos(ang) * s * 0.72, -s * 0.2 + Math.sin(ang) * s * 0.72);
        ctx.stroke();
      }
      ctx.fillStyle = pal.p1;
      ctx.beginPath();
      ctx.arc(0, s * 0.72, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const grad = ctx.createLinearGradient(0, -s * 0.85, 0, s * 0.52);
    grad.addColorStop(0, pal.p0);
    grad.addColorStop(0.58, pal.p1);
    grad.addColorStop(1, pal.p2);
    ctx.fillStyle = grad;

    if (THEME.mode === "maple") {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.65);
      ctx.lineTo(-s * 0.22, s * 0.22);
      ctx.lineTo(-s * 0.78, s * 0.26);
      ctx.lineTo(-s * 0.42, -s * 0.12);
      ctx.lineTo(-s * 0.68, -s * 0.56);
      ctx.lineTo(-s * 0.18, -s * 0.38);
      ctx.lineTo(0, -s * 0.92);
      ctx.lineTo(s * 0.18, -s * 0.38);
      ctx.lineTo(s * 0.68, -s * 0.56);
      ctx.lineTo(s * 0.42, -s * 0.12);
      ctx.lineTo(s * 0.78, s * 0.26);
      ctx.lineTo(s * 0.22, s * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    if (THEME.mode === "magnolia" || THEME.mode === "lotus") {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.62);
      ctx.bezierCurveTo(-s * 0.54, s * 0.16, -s * 0.46, -s * 0.62, 0, -s * 0.92);
      ctx.bezierCurveTo(s * 0.46, -s * 0.62, s * 0.54, s * 0.16, 0, s * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    // Classic notched blossom petal (sakura, wisteria, rose_warm, cosmos, crimson)
    ctx.beginPath();
    ctx.moveTo(0, s * 0.48);
    ctx.bezierCurveTo(-s * 0.68, s * 0.08, -s * 0.64, -s * 0.72, -s * 0.08, -s * 0.82);
    ctx.quadraticCurveTo(0, -s * 0.72, s * 0.08, -s * 0.82);
    ctx.bezierCurveTo(s * 0.64, -s * 0.72, s * 0.68, s * 0.08, 0, s * 0.48);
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
    const parallaxPx = (state.parallax / 100) * 20;
    const reactBoost = 1 + bassEnergy * (state.audioreact / 100) * 1.1;

    if (THEME.mode === "lotus" && ripples.length > 0) {
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        rp.r += rp.speed * dt;
        const life = 1 - rp.r / rp.maxR;
        if (life <= 0) {
          ripples[i] = createRipple();
          continue;
        }
        const a = rp.alpha * Math.sin(life * Math.PI);
        ctxMid.strokeStyle = `rgba(206, 234, 236, ${a.toFixed(3)})`;
        ctxMid.lineWidth = 1.0;
        ctxMid.beginPath();
        ctxMid.ellipse(rp.x - mouse.x * parallaxPx * 0.35, rp.y - mouse.y * parallaxPx * 0.35, rp.r, rp.r * 0.46, 0, 0, Math.PI * 2);
        ctxMid.stroke();
      }
    }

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

        ctxMid.fillStyle = `rgba(${m.warm ? pal.sparkWarm : pal.sparkCool}, ${a.toFixed(3)})`;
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
          p.y > viewH + 60 || p.y < -110 ||
          (THEME.windDir < 0 ? p.x < -90 : p.x > viewW + 90);
        if (outOfBounds) {
          petals[i] = createPetal(false);
          continue;
        }

        const depth = p.layer === 0 ? 0.3 : p.layer === 1 ? 0.72 : 1.48;
        const ox = -mouse.x * parallaxPx * depth;
        const oy = -mouse.y * parallaxPx * depth;
        drawPetal(p.layer === 2 ? ctxFg : ctxMid, p, ox, oy);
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
    const sx = -mouse.x * 14 * p;
    const sy = -mouse.y * 8 * p;
    const ry = mouse.x * 0.75 * p;
    const rx = -mouse.y * 0.6 * p;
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
  // 9. Browser Preview Controls & Series Quick-Jump (Disabled inside WE)
  // --------------------------------------------------------------------------
  function jumpToSibling(index) {
    if (isWallpaperEngine || !THEME.siblings[index]) return;
    const target = THEME.siblings[index];
    if (target.num === THEME.currentNum) return;
    window.location.href = "../" + target.slug + "/";
  }

  function initPreviewStudio() {
    if (isWallpaperEngine) return;

    const studio = document.getElementById("preview-studio");
    const toggleBtn = document.getElementById("studio-toggle");
    const closeBtn = document.getElementById("studio-close");
    const clockQuickBtn = document.getElementById("clock-quick-btn");
    const mediaQuickBtn = document.getElementById("media-quick-btn");
    const dropZone = document.getElementById("drop-zone");
    const fileInput = document.getElementById("local-file-input");
    const resetBtn = document.getElementById("reset-media-btn");
    const toast = document.getElementById("studio-toast");

    const ctrlClock = document.getElementById("ctrl-clock");
    const ctrlMedia = document.getElementById("ctrl-media");
    const ctrlClockPos = document.getElementById("ctrl-clock-pos");
    const ctrlPetals = document.getElementById("ctrl-petals");
    const ctrlSparkles = document.getElementById("ctrl-sparkles");
    const ctrlBreathing = document.getElementById("ctrl-breathing");
    const ctrlBreezeAudio = document.getElementById("ctrl-breeze-audio");
    const ctrlVis = document.getElementById("ctrl-vis");
    const ctrlPetalDensity = document.getElementById("ctrl-petal-density");
    const ctrlParallax = document.getElementById("ctrl-parallax");

    function toggleStudio() { studio.classList.toggle("collapsed"); }
    toggleBtn.addEventListener("click", function () { this.blur(); toggleStudio(); });
    closeBtn.addEventListener("click", function () { studio.classList.add("collapsed"); });

    clockQuickBtn.addEventListener("click", function () {
      this.blur();
      state.showclock = !state.showclock;
      applyVisualSettings();
    });

    mediaQuickBtn.addEventListener("click", function () {
      this.blur();
      state.previewMediaDemo = !state.previewMediaDemo;
      applyVisualSettings();
    });

    window.addEventListener("keydown", function (e) {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 9 && n <= THEME.siblings.length) {
        jumpToSibling(n - 1);
      } else if (e.key === "0" && THEME.siblings.length >= 10) {
        jumpToSibling(9);
      } else if (e.key === "-" && THEME.siblings.length >= 11) {
        jumpToSibling(10);
      } else if (e.key === "=" && THEME.siblings.length >= 12) {
        jumpToSibling(11);
      } else if (e.key === "ArrowRight") {
        const curIdx = THEME.siblings.findIndex(function (s) { return s.num === THEME.currentNum; });
        jumpToSibling((curIdx + 1) % THEME.siblings.length);
      } else if (e.key === "ArrowLeft") {
        const curIdx = THEME.siblings.findIndex(function (s) { return s.num === THEME.currentNum; });
        jumpToSibling((curIdx - 1 + THEME.siblings.length) % THEME.siblings.length);
      } else if (e.key === "c" || e.key === "C") {
        state.showclock = !state.showclock;
        applyVisualSettings();
      } else if (e.key === "m" || e.key === "M") {
        state.previewMediaDemo = !state.previewMediaDemo;
        applyVisualSettings();
      } else if (e.key === "h" || e.key === "H") {
        toggleStudio();
      }
    });

    ctrlClock.addEventListener("change", function () { state.showclock = ctrlClock.checked; applyVisualSettings(); });
    ctrlMedia.addEventListener("change", function () { state.previewMediaDemo = ctrlMedia.checked; applyVisualSettings(); });
    ctrlClockPos.addEventListener("change", function () { state.clockpos = ctrlClockPos.value; applyVisualSettings(); });
    ctrlPetals.addEventListener("change", function () { state.showpetals = ctrlPetals.checked; syncParticles(); });
    ctrlSparkles.addEventListener("change", function () { state.showsparkles = ctrlSparkles.checked; syncParticles(); });
    ctrlBreathing.addEventListener("change", function () { state.breathing = ctrlBreathing.checked; });
    ctrlBreezeAudio.addEventListener("change", function () { state.breezeaudio = ctrlBreezeAudio.checked; syncBreezeAudio(); });
    ctrlVis.addEventListener("change", function () { state.showvisualizer = ctrlVis.checked; applyVisualSettings(); });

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
      toast.textContent = "已恢复内置 4K 原画。";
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
