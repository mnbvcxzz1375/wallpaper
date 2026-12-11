/* ==========================================================================
   夜雨 · 倚影 | Midnight Rain · Velvet Silhouette — Standalone 4K Wallpaper Engine Web Runtime
   - Native 4K Upscaled nocturnal rain artwork (5440x3060)
   - Mode "glass-rain":
     * "glass-rain": Physically masked refractive sliding raindrops strictly
       along the left panoramic glass windowpane (never sliding over subject)
     * "outdoor-rain": 3-layer optical diagonal rain streaks matching painting angle
   - Clock & Media Player widgets BOTH hidden by default; when enabled they
     stack cleanly centered inside the user-designated left-mid dark pocket
   - Gentle 3D parallax + offline rain ambience + Media Integration + FPS limiter
   ========================================================================== */

(function () {
  "use strict";

  const THEME = {
    mode: "glass-rain",
    glass: {"x0": 0.01, "x1": 0.5, "y0": 0.0, "y1": 0.66},
    currentNum: "03",
    siblings: [{"num": "01", "slug": "01-champagne-rain", "title": "夜雨 · 微醺"}, {"num": "02", "slug": "02-velvet-recline", "title": "夜雨 · 枕畔"}, {"num": "03", "slug": "03-velvet-silhouette", "title": "夜雨 · 倚影"}, {"num": "04", "slug": "04-velvet-classic-a", "title": "夜雨 · 暗香"}, {"num": "05", "slug": "05-velvet-classic-b", "title": "夜雨 · 迷离"}, {"num": "06", "slug": "06-velvet-collarbone", "title": "夜雨 · 轻叹"}, {"num": "07", "slug": "07-rain-window-gaze", "title": "夜雨 · 凭窗"}, {"num": "08", "slug": "08-rooftop-noir", "title": "夜雨 · 霓虹"}]
  };

  const state = {
    customimage: "",
    customvideo: "",
    brightness: 100,
    vignette: 16,

    parallax: 24,
    breathing: true,
    showrain: true,
    raindensity: 22,
    rainspeed: 72,
    showmist: true,
    mistdensity: 18,
    rainaudio: false,
    rainvolume: 30,

    // Clock & Media Player BOTH default to hidden (pure unobstructed 4K artwork)
    showclock: false,
    clock24h: true,
    showseconds: false,
    showdate: true,
    clockpos: "left-center",
    clocksize: 94,
    clockopacity: 88,

    showmedia: false,
    previewMediaDemo: false,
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
  // 1. Offline Procedural Rain Ambience (Indoor Muffled vs Outdoor Steady)
  // --------------------------------------------------------------------------
  const rainSound = {
    ctx: null,
    masterGain: null
  };

  function createRainNoiseBuffer(audioCtx) {
    const duration = 6;
    const sr = audioCtx.sampleRate;
    const len = sr * duration;
    const buf = audioCtx.createBuffer(2, len, sr);
    const isIndoor = THEME.mode === "glass-rain";
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        let sample = (b0 + b1 + b2 + w * (isIndoor ? 0.03 : 0.08)) * 0.65;
        if (Math.random() < (isIndoor ? 0.00055 : 0.0011)) {
          sample += (Math.random() * 0.35 - 0.175);
        }
        const fade = sr * 0.25;
        if (i < fade) sample *= i / fade;
        else if (i > len - fade) sample *= (len - i) / fade;
        out[i] = Math.max(-1, Math.min(1, sample));
      }
    }
    return buf;
  }

  function ensureRainAudio() {
    if (rainSound.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      const ctx = new AudioCtx();
      const src = ctx.createBufferSource();
      src.buffer = createRainNoiseBuffer(ctx);
      src.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = THEME.mode === "glass-rain" ? 310 : 760;
      lowpass.Q.value = 0.6;

      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 75;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0;

      src.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(masterGain);
      masterGain.connect(ctx.destination);
      src.start();

      rainSound.ctx = ctx;
      rainSound.masterGain = masterGain;
      return true;
    } catch (_) {
      return false;
    }
  }

  function syncRainAudio() {
    const shouldPlay = state.rainaudio && !state.isPaused && state.rainvolume > 0;
    if (!shouldPlay) {
      if (rainSound.ctx && rainSound.masterGain) {
        rainSound.masterGain.gain.setTargetAtTime(0, rainSound.ctx.currentTime, 0.25);
      }
      return;
    }
    if (!ensureRainAudio()) return;
    if (rainSound.ctx.state === "suspended") {
      rainSound.ctx.resume().catch(function () {});
    }
    const targetGain = (state.rainvolume / 100) * 0.26;
    rainSound.masterGain.gain.setTargetAtTime(targetGain, rainSound.ctx.currentTime, 0.35);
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
    const ctrlMedia = document.getElementById("ctrl-media");
    if (ctrlMedia) ctrlMedia.checked = state.previewMediaDemo;

    updateMediaVisibility();
    syncRainAudio();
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
    const demoActive = !isWallpaperEngine && state.previewMediaDemo;
    const liveActive = state.showmedia && mediaState.enabled && mediaState.playing && Boolean(mediaState.title);
    const visible = demoActive || liveActive;
    el.mediaCapsule.classList.toggle("is-hidden", !visible);
    el.mediaCapsule.classList.toggle("is-idle", !visible);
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
    ctxAudio.strokeStyle = "rgba(220, 232, 246, 0.22)";
    ctxAudio.lineWidth = 1;
    ctxAudio.beginPath();
    ctxAudio.moveTo(0, baseY);
    ctxAudio.lineTo(w, baseY);
    ctxAudio.stroke();

    for (let i = 0; i < BAND_COUNT; i++) {
      const v = smoothedBands[i];
      const barH = Math.max(1, v * (h * 0.62));
      const alpha = 0.24 + v * 0.62;
      ctxAudio.fillStyle = `rgba(240, 246, 252, ${alpha.toFixed(2)})`;
      ctxAudio.fillRect(i * gap + gap * 0.35, baseY - barH, 1.5, barH);
    }
  }

  // --------------------------------------------------------------------------
  // 5. Rain Engine (Glass Sliding Droplets OR Outdoor 3-Layer Diagonal Rain)
  // --------------------------------------------------------------------------
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const mouse = { tx: 0, ty: 0, x: 0, y: 0, vx: 0 };
  let rainItems = [];
  let bokehMotes = [];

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

  function glassBoundsPx() {
    return {
      x0: THEME.glass.x0 * viewW,
      x1: THEME.glass.x1 * viewW,
      y0: THEME.glass.y0 * viewH,
      y1: THEME.glass.y1 * viewH
    };
  }

  function createGlassDrop(initialSpread) {
    const b = glassBoundsPx();
    const x = b.x0 + Math.random() * Math.max(40, b.x1 - b.x0);
    const y = initialSpread
      ? b.y0 + Math.random() * Math.max(40, b.y1 - b.y0)
      : b.y0 + Math.random() * Math.max(20, (b.y1 - b.y0) * 0.28);
    const r = 1.45 + Math.random() * 2.15;
    return {
      x: x,
      y: y,
      r: r,
      vy: 14 + Math.random() * 34,
      pauseTimer: Math.random() * 1.6,
      slideTimer: 0.4 + Math.random() * 1.4,
      wobblePhase: Math.random() * Math.PI * 2,
      alpha: 0.24 + Math.random() * 0.34,
      warmTint: Math.random() > 0.56,
      trail: []
    };
  }

  function createOutdoorStreak(initialSpread) {
    const r = Math.random();
    const layer = r < 0.48 ? 0 : r < 0.88 ? 1 : 2;
    return {
      layer: layer,
      x: Math.random() * (viewW + 260) - 60,
      y: initialSpread ? Math.random() * (viewH + 140) - 70 : -40 - Math.random() * 180,
      len: layer === 0 ? 18 + Math.random() * 16 : layer === 1 ? 30 + Math.random() * 24 : 50 + Math.random() * 34,
      width: layer === 0 ? 0.65 : layer === 1 ? 0.95 : 1.5,
      speed: layer === 0 ? 320 + Math.random() * 130 : layer === 1 ? 520 + Math.random() * 180 : 760 + Math.random() * 220,
      alpha: layer === 0 ? 0.1 + Math.random() * 0.1 : layer === 1 ? 0.18 + Math.random() * 0.16 : 0.12 + Math.random() * 0.12
    };
  }

  function createBokehMote() {
    const b = glassBoundsPx();
    const useGlass = THEME.mode === "glass-rain";
    return {
      x: useGlass ? b.x0 + Math.random() * Math.max(40, b.x1 - b.x0) : Math.random() * viewW * 0.58,
      y: useGlass ? b.y0 + Math.random() * Math.max(40, b.y1 - b.y0) : viewH * 0.32 + Math.random() * viewH * 0.62,
      r: 0.8 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 0.95,
      alpha: 0.12 + Math.random() * 0.28,
      depth: 0.28 + Math.random() * 0.52,
      warm: Math.random() > 0.48
    };
  }

  function syncParticles() {
    const rTarget = state.showrain ? state.raindensity : 0;
    const creator = THEME.mode === "glass-rain" ? createGlassDrop : createOutdoorStreak;
    while (rainItems.length < rTarget) rainItems.push(creator(true));
    if (rainItems.length > rTarget) rainItems.length = rTarget;

    const mTarget = state.showmist ? state.mistdensity : 0;
    while (bokehMotes.length < mTarget) bokehMotes.push(createBokehMote());
    if (bokehMotes.length > mTarget) bokehMotes.length = mTarget;
  }

  function glassFeatherAlpha(x, y, b) {
    const edgeX = Math.min((x - b.x0) / 48, (b.x1 - x) / 68);
    const edgeY = Math.min((y - b.y0 + 24) / 36, (b.y1 - y) / 76);
    const f = Math.max(0, Math.min(1, Math.min(edgeX, edgeY)));
    return f * f * (3 - 2 * f);
  }

  function updateAndRenderParticles(dt, timeSec) {
    ctxMid.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxFg.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxMid.clearRect(0, 0, viewW, viewH);
    ctxFg.clearRect(0, 0, viewW, viewH);

    const speedMul = state.rainspeed / 100;
    const parallaxPx = (state.parallax / 100) * 18;
    const reactBoost = 1 + bassEnergy * (state.audioreact / 100) * 1.1;
    const b = glassBoundsPx();

    if (state.showmist && bokehMotes.length > 0) {
      for (let i = 0; i < bokehMotes.length; i++) {
        const m = bokehMotes[i];
        m.phase += m.speed * dt;
        const twinkle = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(m.phase));
        const edgeFade = THEME.mode === "glass-rain" ? glassFeatherAlpha(m.x, m.y, b) : 1;
        const a = Math.min(0.65, m.alpha * twinkle * edgeFade * reactBoost);
        if (a <= 0.01) continue;

        const px = m.x - mouse.x * parallaxPx * m.depth * 0.45;
        const py = m.y - mouse.y * parallaxPx * m.depth * 0.45;
        ctxMid.fillStyle = m.warm
          ? `rgba(255, 224, 184, ${a.toFixed(3)})`
          : `rgba(192, 224, 244, ${a.toFixed(3)})`;
        ctxMid.beginPath();
        ctxMid.arc(px, py, m.r, 0, Math.PI * 2);
        ctxMid.fill();
      }
    }

    if (!state.showrain || rainItems.length === 0) return;

    if (THEME.mode === "glass-rain") {
      const ox = -mouse.x * parallaxPx * 0.65;
      const oy = -mouse.y * parallaxPx * 0.65;

      for (let i = 0; i < rainItems.length; i++) {
        const d = rainItems[i];
        if (d.pauseTimer > 0) {
          d.pauseTimer -= dt * speedMul;
        } else {
          d.slideTimer -= dt * speedMul;
          d.wobblePhase += dt * 3.8;
          d.y += d.vy * speedMul * dt;
          d.x += Math.sin(d.wobblePhase) * 3.4 * dt;

          if (d.trail.length === 0 || Math.hypot(d.x - d.trail[d.trail.length - 1].x, d.y - d.trail[d.trail.length - 1].y) > 4.5) {
            d.trail.push({ x: d.x, y: d.y, a: 0.42 });
            if (d.trail.length > 16) d.trail.shift();
          }

          if (d.slideTimer <= 0) {
            d.pauseTimer = 0.5 + Math.random() * 2.2;
            d.slideTimer = 0.35 + Math.random() * 1.4;
          }
        }

        for (let t = d.trail.length - 1; t >= 0; t--) {
          d.trail[t].a -= dt * 0.16;
          if (d.trail[t].a <= 0.01) d.trail.splice(t, 1);
        }

        if (d.y > b.y1 + 12 || d.x < b.x0 - 10 || d.x > b.x1 + 10) {
          rainItems[i] = createGlassDrop(false);
          continue;
        }

        const mask = glassFeatherAlpha(d.x, d.y, b);
        if (mask <= 0.02) continue;

        if (d.trail.length > 1) {
          ctxMid.beginPath();
          ctxMid.moveTo(d.trail[0].x + ox, d.trail[0].y + oy);
          for (let t = 1; t < d.trail.length; t++) {
            ctxMid.lineTo(d.trail[t].x + ox, d.trail[t].y + oy);
          }
          ctxMid.lineTo(d.x + ox, d.y + oy);
          ctxMid.strokeStyle = `rgba(196, 222, 240, ${(0.14 * mask * d.alpha).toFixed(3)})`;
          ctxMid.lineWidth = Math.max(0.7, d.r * 0.42);
          ctxMid.lineCap = "round";
          ctxMid.stroke();
        }

        const gx = d.x + ox;
        const gy = d.y + oy;
        const rx = d.r * 0.86;
        const ry = d.r * 1.24;

        ctxMid.save();
        ctxMid.translate(gx, gy);
        const beadGrad = ctxMid.createLinearGradient(0, -ry, 0, ry);
        beadGrad.addColorStop(0, `rgba(10, 18, 28, ${(0.42 * mask * d.alpha).toFixed(3)})`);
        beadGrad.addColorStop(0.55, `rgba(140, 178, 206, ${(0.22 * mask * d.alpha).toFixed(3)})`);
        beadGrad.addColorStop(
          1,
          d.warmTint
            ? `rgba(255, 226, 188, ${(0.78 * mask * d.alpha).toFixed(3)})`
            : `rgba(216, 238, 255, ${(0.76 * mask * d.alpha).toFixed(3)})`
        );
        ctxMid.fillStyle = beadGrad;
        ctxMid.beginPath();
        ctxMid.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctxMid.fill();

        ctxMid.fillStyle = `rgba(255, 252, 246, ${(0.62 * mask * d.alpha).toFixed(3)})`;
        ctxMid.beginPath();
        ctxMid.arc(-rx * 0.18, ry * 0.34, Math.max(0.45, d.r * 0.26), 0, Math.PI * 2);
        ctxMid.fill();
        ctxMid.restore();
      }
    } else {
      const angleSin = -0.245;
      const angleCos = 0.969;
      for (let i = 0; i < rainItems.length; i++) {
        const s = rainItems[i];
        const dist = s.speed * speedMul * dt;
        s.x += angleSin * dist;
        s.y += angleCos * dist;

        if (s.y > viewH + 70 || s.x < -120) {
          rainItems[i] = createOutdoorStreak(false);
          continue;
        }

        const depth = s.layer === 0 ? 0.3 : s.layer === 1 ? 0.72 : 1.35;
        const ox = -mouse.x * parallaxPx * depth;
        const oy = -mouse.y * parallaxPx * depth;
        const x0 = s.x + ox;
        const y0 = s.y + oy;
        const x1 = x0 + angleSin * s.len;
        const y1 = y0 + angleCos * s.len;

        const targetCtx = s.layer === 2 ? ctxFg : ctxMid;
        const grad = targetCtx.createLinearGradient(x0, y0, x1, y1);
        grad.addColorStop(0, "rgba(194, 218, 236, 0)");
        grad.addColorStop(0.7, `rgba(212, 230, 244, ${(s.alpha * 0.85).toFixed(3)})`);
        grad.addColorStop(1, `rgba(232, 244, 252, ${s.alpha.toFixed(3)})`);

        targetCtx.strokeStyle = grad;
        targetCtx.lineWidth = s.width;
        targetCtx.lineCap = "round";
        targetCtx.beginPath();
        targetCtx.moveTo(x0, y0);
        targetCtx.lineTo(x1, y1);
        targetCtx.stroke();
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
    const scale = state.breathing ? 1.007 + Math.sin(timeSec * 0.26) * 0.005 : 1.0;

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
      if (properties.showrain !== undefined) state.showrain = Boolean(properties.showrain.value);
      if (properties.raindensity) state.raindensity = Number(properties.raindensity.value);
      if (properties.rainspeed) state.rainspeed = Number(properties.rainspeed.value);
      if (properties.showmist !== undefined) state.showmist = Boolean(properties.showmist.value);
      if (properties.mistdensity) state.mistdensity = Number(properties.mistdensity.value);
      if (properties.rainaudio !== undefined) state.rainaudio = Boolean(properties.rainaudio.value);
      if (properties.rainvolume) state.rainvolume = Number(properties.rainvolume.value);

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
      syncRainAudio();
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
    const ctrlRain = document.getElementById("ctrl-rain");
    const ctrlMist = document.getElementById("ctrl-mist");
    const ctrlBreathing = document.getElementById("ctrl-breathing");
    const ctrlRainAudio = document.getElementById("ctrl-rain-audio");
    const ctrlVis = document.getElementById("ctrl-vis");
    const ctrlRainDensity = document.getElementById("ctrl-rain-density");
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

    mediaQuickBtn.addEventListener("click", function () {
      this.blur();
      state.previewMediaDemo = !state.previewMediaDemo;
      applyVisualSettings();
    });

    window.addEventListener("keydown", function (e) {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= THEME.siblings.length) {
        jumpToSibling(n - 1);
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

    ctrlClock.addEventListener("change", function () {
      state.showclock = ctrlClock.checked;
      applyVisualSettings();
    });

    ctrlMedia.addEventListener("change", function () {
      state.previewMediaDemo = ctrlMedia.checked;
      applyVisualSettings();
    });

    ctrlClockPos.addEventListener("change", function () {
      state.clockpos = ctrlClockPos.value;
      applyVisualSettings();
    });

    ctrlRain.addEventListener("change", function () {
      state.showrain = ctrlRain.checked;
      syncParticles();
    });

    ctrlMist.addEventListener("change", function () {
      state.showmist = ctrlMist.checked;
      syncParticles();
    });

    ctrlBreathing.addEventListener("change", function () {
      state.breathing = ctrlBreathing.checked;
    });

    ctrlRainAudio.addEventListener("change", function () {
      state.rainaudio = ctrlRainAudio.checked;
      syncRainAudio();
    });

    ctrlVis.addEventListener("change", function () {
      state.showvisualizer = ctrlVis.checked;
      applyVisualSettings();
    });

    ctrlRainDensity.addEventListener("input", function () {
      state.raindensity = Number(ctrlRainDensity.value);
      document.getElementById("val-rain").textContent = String(state.raindensity);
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
