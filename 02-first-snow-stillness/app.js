/* ==========================================================================
   初雪 · 寒梅 [4K 双景动态] | First Snow Stillness — Wallpaper Engine Web Runtime
   - Pixel-locked 4K Google Flow Cinemagraph Day <-> Night real dual-video crossfade
   - Smart GPU video-decode gating (pauses invisible stream after 1.4s transition)
   - Instant zero-flash 2K poster & low-power static mode fallback
   - Optional 3-layer optical snowfall overlay + offline hushed winter breeze audio
   - 400-weight 0.00px centered minimalist clock + Media Integration + FPS limiter
   ========================================================================== */

(function () {
  "use strict";

  const state = {
    artwork: "day", // "day" | "night" | "auto"
    motionmode: "video", // "video" | "static"
    customimage: "",
    customvideo: "",
    brightness: 100,
    vignette: 14,

    // Real 4K Flow videos already include organic windblown hair, trembling plum twigs & snowfall
    showsnow: false,
    snowdensity: 28,
    snowspeed: 72,
    windstrength: -18,
    showfrost: false,
    parallax: 24,
    breathing: false,
    windaudio: false,
    windvolume: 30,

    showclock: true,
    clock24h: true,
    showseconds: false,
    showdate: true,
    clockpos: "left-center",
    clocksize: 96,
    clockopacity: 86,

    showmedia: true,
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
    bgVideoDay: document.getElementById("bg-video-day"),
    bgVideoNight: document.getElementById("bg-video-night"),
    bgCustom: document.getElementById("bg-custom"),
    bgVideoCustom: document.getElementById("bg-video-custom"),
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

  function safePlay(videoEl) {
    if (!videoEl) return;
    const p = videoEl.play();
    if (p && typeof p.catch === "function") p.catch(function () {});
  }

  // --------------------------------------------------------------------------
  // 1. Offline Procedural Hushed Winter Breeze Ambience (Web Audio API)
  // --------------------------------------------------------------------------
  const windSound = {
    ctx: null,
    masterGain: null,
    filter: null
  };

  function createWinterNoiseBuffer(audioCtx) {
    const duration = 6;
    const sr = audioCtx.sampleRate;
    const len = sr * duration;
    const buf = audioCtx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.025 * white) / 1.025;
        let sample = lastOut * 2.4;
        const fade = sr * 0.25;
        if (i < fade) sample *= i / fade;
        else if (i > len - fade) sample *= (len - i) / fade;
        out[i] = sample;
      }
    }
    return buf;
  }

  function syncWindAudio() {
    const shouldPlay = state.windaudio && !state.isPaused;
    if (!shouldPlay) {
      if (windSound.masterGain && windSound.ctx) {
        windSound.masterGain.gain.setTargetAtTime(0, windSound.ctx.currentTime, 0.22);
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!windSound.ctx) {
      windSound.ctx = new AudioCtx();
      const src = windSound.ctx.createBufferSource();
      src.buffer = createWinterNoiseBuffer(windSound.ctx);
      src.loop = true;

      const bandpass = windSound.ctx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.frequency.value = 340;
      bandpass.Q.value = 0.85;
      windSound.filter = bandpass;

      const lfo = windSound.ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.085;
      const lfoGain = windSound.ctx.createGain();
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain);
      lfoGain.connect(bandpass.frequency);
      lfo.start();

      windSound.masterGain = windSound.ctx.createGain();
      windSound.masterGain.gain.value = 0;

      src.connect(bandpass);
      bandpass.connect(windSound.masterGain);
      windSound.masterGain.connect(windSound.ctx.destination);
      src.start();
    }

    if (windSound.ctx.state === "suspended") {
      windSound.ctx.resume().catch(function () {});
    }

    const targetVol = (state.windvolume / 100) * 0.36;
    windSound.masterGain.gain.setTargetAtTime(targetVol, windSound.ctx.currentTime, 0.35);
  }

  // --------------------------------------------------------------------------
  // 2. Dual-Edition 4K Video & Static Day/Night Crossfade + Smart GPU Gating
  // --------------------------------------------------------------------------
  let currentNightMix = 0;
  let pauseHiddenTimer = null;

  function computeNightMix() {
    if (state.artwork === "day") return 0;
    if (state.artwork === "night") return 1;
    // Real-time Time Variation:
    // 07:00 - 17:00 => Overcast Snow Day (0)
    // 17:00 - 20:00 => Smooth living fade into Warm-Lantern Snow Night (0 -> 1)
    // 20:00 - 05:00 => Warm-Lantern Snow Night (1)
    // 05:00 - 07:00 => Smooth living fade back to Dawn Snow (1 -> 0)
    const now = new Date();
    const h = now.getHours() + now.getMinutes() / 60;
    if (h >= 7 && h < 17) return 0;
    if (h >= 17 && h < 20) return (h - 17) / 3;
    if (h >= 5 && h < 7) return 1 - (h - 5) / 2;
    return 1;
  }

  function syncBuiltInVideos(immediate) {
    if (pauseHiddenTimer) {
      clearTimeout(pauseHiddenTimer);
      pauseHiddenTimer = null;
    }

    const customActive = Boolean(state.customvideo || state.customimage);
    const useVideo = state.motionmode === "video" && !customActive;
    el.bgLayer.classList.toggle("mode-video", useVideo);

    if (!useVideo || state.isPaused) {
      el.bgVideoDay.pause();
      el.bgVideoNight.pause();
      return;
    }

    const needDay = currentNightMix < 0.995;
    const needNight = currentNightMix > 0.005;

    if (needDay) safePlay(el.bgVideoDay);
    if (needNight) safePlay(el.bgVideoNight);

    // Pause fully hidden 4K video stream after the 1.4s CSS opacity crossfade finishes to halve GPU load
    if (!needDay || !needNight) {
      const pauseIdle = function () {
        if (state.isPaused || state.motionmode !== "video" || state.customvideo || state.customimage) return;
        if (currentNightMix >= 0.995) el.bgVideoDay.pause();
        if (currentNightMix <= 0.005) el.bgVideoNight.pause();
      };
      if (immediate) pauseIdle();
      else pauseHiddenTimer = setTimeout(pauseIdle, 1550);
    }
  }

  function applyVisualSettings(immediateVideoSync) {
    const root = document.documentElement;
    currentNightMix = computeNightMix();
    document.body.setAttribute("data-edition", currentNightMix > 0.5 ? "night" : "day");
    document.body.setAttribute("data-clock-pos", state.clockpos);

    root.style.setProperty("--night-mix", currentNightMix.toFixed(3));
    root.style.setProperty("--bg-brightness", (state.brightness / 100).toFixed(2));
    root.style.setProperty("--vignette-alpha", (state.vignette / 100).toFixed(2));
    root.style.setProperty("--clock-scale", (state.clocksize / 100).toFixed(2));
    root.style.setProperty("--clock-opacity", (state.clockopacity / 100).toFixed(2));

    el.clockHud.classList.toggle("is-hidden", !state.showclock);
    el.clockMeta.classList.toggle("is-hidden", !state.showdate);
    el.audioCanvas.classList.toggle("is-hidden", !state.showvisualizer);

    updateMediaVisibility();
    syncWindAudio();
    syncBuiltInVideos(Boolean(immediateVideoSync));
  }

  function applyBackgroundMedia() {
    if (state.customvideo) {
      const src = state.customvideo.startsWith("blob:") ? state.customvideo : "file:///" + state.customvideo;
      if (el.bgVideoCustom.src !== src) el.bgVideoCustom.src = src;
      el.bgLayer.classList.remove("has-custom");
      el.bgLayer.classList.add("has-video");
      if (!state.isPaused) safePlay(el.bgVideoCustom);
      syncBuiltInVideos(true);
      return;
    }

    el.bgLayer.classList.remove("has-video");
    el.bgVideoCustom.pause();
    el.bgVideoCustom.removeAttribute("src");

    if (state.customimage) {
      el.bgCustom.src = state.customimage.startsWith("blob:") ? state.customimage : "file:///" + state.customimage;
      el.bgLayer.classList.add("has-custom");
    } else {
      el.bgLayer.classList.remove("has-custom");
      el.bgCustom.removeAttribute("src");
    }
    syncBuiltInVideos(true);
  }

  function updateMediaVisibility() {
    const shouldShow = state.showmedia && mediaState.enabled && mediaState.playing && Boolean(mediaState.title);
    el.mediaCapsule.classList.toggle("is-hidden", !state.showmedia);
    el.mediaCapsule.classList.toggle("is-idle", !shouldShow);
  }

  // --------------------------------------------------------------------------
  // 3. Clock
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

    if (state.artwork === "auto") {
      const nextMix = computeNightMix();
      if (Math.abs(nextMix - currentNightMix) > 0.001) {
        currentNightMix = nextMix;
        document.documentElement.style.setProperty("--night-mix", currentNightMix.toFixed(3));
        syncBuiltInVideos(false);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 4. Optional Audio Spectrum & Frost Shimmer Energy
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
    const live = performance.now() - lastAudioEventTime < 1500;
    let bassSum = 0;
    for (let b = 0; b < BAND_COUNT; b++) {
      let target = 0;
      if (live) {
        const idx = Math.min(63, Math.floor(b * 1.5));
        target = Math.min(1, ((rawAudio[idx] || 0) + (rawAudio[64 + idx] || 0)) * 0.5);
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
    ctxAudio.strokeStyle = "rgba(218, 232, 246, 0.2)";
    ctxAudio.lineWidth = 1;
    ctxAudio.beginPath();
    ctxAudio.moveTo(0, baseY);
    ctxAudio.lineTo(w, baseY);
    ctxAudio.stroke();

    for (let i = 0; i < BAND_COUNT; i++) {
      const v = smoothedBands[i];
      const barH = Math.max(1, v * (h * 0.62));
      ctxAudio.fillStyle = `rgba(232, 242, 255, ${(0.22 + v * 0.6).toFixed(2)})`;
      ctxAudio.fillRect(i * gap + gap * 0.35, baseY - barH, 1.5, barH);
    }
  }

  // --------------------------------------------------------------------------
  // 5. Optional Extra 3-Layer Optical Snowfall + Frost Air Glints
  // --------------------------------------------------------------------------
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const mouse = { tx: 0, ty: 0, x: 0, y: 0, vx: 0 };
  let flakes = [];
  let frostGlints = [];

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

  function createFlake(randomY) {
    const roll = Math.random();
    const layer = roll < 0.48 ? 0 : roll < 0.85 ? 1 : 2;
    const r =
      layer === 0 ? 0.75 + Math.random() * 0.85 :
      layer === 1 ? 1.65 + Math.random() * 1.9 :
      6.5 + Math.random() * 10.5;

    return {
      layer: layer,
      x: Math.random() * (viewW + 200) - 100,
      y: randomY ? Math.random() * (viewH + 100) - 50 : -35 - Math.random() * 110,
      r: r,
      vy:
        layer === 0 ? 0.22 + Math.random() * 0.22 :
        layer === 1 ? 0.45 + Math.random() * 0.42 :
        0.78 + Math.random() * 0.58,
      driftPhase: Math.random() * Math.PI * 2,
      driftFreq: 0.4 + Math.random() * 0.85,
      driftAmp: layer === 0 ? 0.12 : layer === 1 ? 0.28 : 0.45,
      alpha:
        layer === 0 ? 0.16 + Math.random() * 0.2 :
        layer === 1 ? 0.36 + Math.random() * 0.3 :
        0.09 + Math.random() * 0.14,
      stretch: 0.88 + Math.random() * 0.24
    };
  }

  function createFrostGlint() {
    return {
      x: Math.random() * viewW,
      y: Math.random() * viewH,
      r: 0.55 + Math.random() * 0.95,
      vx: (Math.random() - 0.5) * 0.06,
      vy: 0.04 + Math.random() * 0.08,
      phase: Math.random() * Math.PI * 2,
      speed: 0.8 + Math.random() * 1.6,
      alpha: 0.14 + Math.random() * 0.34,
      depth: 0.35 + Math.random() * 0.65
    };
  }

  function syncParticles() {
    const fTarget = state.showsnow ? state.snowdensity : 0;
    while (flakes.length < fTarget) flakes.push(createFlake(true));
    if (flakes.length > fTarget) flakes.length = fTarget;

    const gTarget = state.showfrost ? 18 : 0;
    while (frostGlints.length < gTarget) frostGlints.push(createFrostGlint());
    if (frostGlints.length > gTarget) frostGlints.length = gTarget;

    if (fTarget === 0 && gTarget === 0) {
      ctxMid.clearRect(0, 0, el.canvasMid.width, el.canvasMid.height);
      ctxFg.clearRect(0, 0, el.canvasFg.width, el.canvasFg.height);
    }
  }

  function updateAndRenderSnow(dt, timeSec) {
    if (!state.showsnow && !state.showfrost) return;

    ctxMid.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxFg.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxMid.clearRect(0, 0, viewW, viewH);
    ctxFg.clearRect(0, 0, viewW, viewH);

    const speedMult = (state.snowspeed / 100) * 60 * dt;
    const windBase = (state.windstrength / 100) * 0.9;
    const gust = Math.sin(timeSec * 0.24) * 0.14 + mouse.vx * 0.028;
    const parallaxPx = (state.parallax / 100) * 22;
    const reactBoost = 1 + bassEnergy * (state.audioreact / 100) * 1.1;

    if (state.showfrost && frostGlints.length > 0) {
      for (let i = 0; i < frostGlints.length; i++) {
        const g = frostGlints[i];
        g.phase += g.speed * dt;
        g.x += (g.vx + windBase * 0.25) * 60 * dt;
        g.y += g.vy * 60 * dt;
        if (g.y > viewH + 10) { g.y = -10; g.x = Math.random() * viewW; }
        if (g.x < -10) g.x = viewW + 10;
        if (g.x > viewW + 10) g.x = -10;

        const tw = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(g.phase), 2);
        const a = Math.min(0.75, g.alpha * tw * reactBoost);
        const px = g.x - mouse.x * parallaxPx * g.depth;
        const py = g.y - mouse.y * parallaxPx * g.depth;

        const warmFactor = currentNightMix * Math.max(0, (px / Math.max(1, viewW) - 0.55) / 0.45);
        const rr = Math.round(232 + warmFactor * 23);
        const gg = Math.round(242 - warmFactor * 8);
        const bb = Math.round(255 - warmFactor * 42);

        ctxMid.fillStyle = `rgba(${rr}, ${gg}, ${bb}, ${a.toFixed(3)})`;
        ctxMid.beginPath();
        ctxMid.arc(px, py, g.r, 0, Math.PI * 2);
        ctxMid.fill();
      }
    }

    if (state.showsnow && flakes.length > 0) {
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.driftPhase += f.driftFreq * dt;
        const depthMul = f.layer === 0 ? 0.5 : f.layer === 1 ? 1.0 : 1.5;

        f.x += (windBase * depthMul + Math.sin(f.driftPhase) * f.driftAmp + gust * depthMul) * speedMult;
        f.y += f.vy * speedMult;

        if (f.y > viewH + 45 || f.x < -120 || f.x > viewW + 120) {
          flakes[i] = createFlake(false);
          continue;
        }

        const parallaxDepth = f.layer === 0 ? 0.28 : f.layer === 1 ? 0.78 : 1.65;
        const px = f.x - mouse.x * parallaxPx * parallaxDepth;
        const py = f.y - mouse.y * parallaxPx * parallaxDepth;

        const warmFactor = currentNightMix * Math.max(0, (px / Math.max(1, viewW) - 0.58) / 0.42);
        const rC = Math.round(236 + warmFactor * 19);
        const gC = Math.round(244 - warmFactor * 6);
        const bC = Math.round(254 - warmFactor * 36);

        const targetCtx = f.layer === 2 ? ctxFg : ctxMid;
        if (f.layer === 0) {
          targetCtx.fillStyle = `rgba(${rC}, ${gC}, ${bC}, ${f.alpha.toFixed(3)})`;
          targetCtx.beginPath();
          targetCtx.arc(px, py, f.r, 0, Math.PI * 2);
          targetCtx.fill();
        } else {
          const blurRadius = f.layer === 2 ? f.r * 1.45 : f.r * 1.25;
          const grad = targetCtx.createRadialGradient(px, py, 0, px, py, blurRadius);
          grad.addColorStop(0, `rgba(${rC}, ${gC}, ${bC}, ${f.alpha.toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(${rC}, ${gC}, ${bC}, ${(f.alpha * 0.48).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rC}, ${gC}, ${bC}, 0)`);
          targetCtx.fillStyle = grad;
          targetCtx.beginPath();
          targetCtx.ellipse(px, py, blurRadius, blurRadius * f.stretch, 0, 0, Math.PI * 2);
          targetCtx.fill();
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 6. Gentle 3D Parallax & Optional Breathing
  // --------------------------------------------------------------------------
  function updateParallax(dt, timeSec) {
    const smooth = Math.min(1, dt * 3.8);
    mouse.vx = (mouse.tx - mouse.x) * 12;
    mouse.x += (mouse.tx - mouse.x) * smooth;
    mouse.y += (mouse.ty - mouse.y) * smooth;

    const p = state.parallax / 100;
    const sx = -mouse.x * 15 * p;
    const sy = -mouse.y * 9 * p;
    const ry = mouse.x * 0.85 * p;
    const rx = -mouse.y * 0.65 * p;
    const scale = state.breathing ? 1.008 + Math.sin(timeSec * 0.3) * 0.007 : 1.0;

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
  // 7. Official Wallpaper Engine Global Listeners (Registered Synchronously)
  // --------------------------------------------------------------------------
  window.wallpaperPropertyListener = {
    applyUserProperties: function (properties) {
      if (!properties) return;
      if (properties.artwork) state.artwork = properties.artwork.value;
      if (properties.motionmode) state.motionmode = properties.motionmode.value;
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

      if (properties.showsnow !== undefined) state.showsnow = Boolean(properties.showsnow.value);
      if (properties.snowdensity) state.snowdensity = Number(properties.snowdensity.value);
      if (properties.snowspeed) state.snowspeed = Number(properties.snowspeed.value);
      if (properties.windstrength !== undefined) state.windstrength = Number(properties.windstrength.value);
      if (properties.showfrost !== undefined) state.showfrost = Boolean(properties.showfrost.value);
      if (properties.parallax) state.parallax = Number(properties.parallax.value);
      if (properties.breathing !== undefined) state.breathing = Boolean(properties.breathing.value);
      if (properties.windaudio !== undefined) state.windaudio = Boolean(properties.windaudio.value);
      if (properties.windvolume) state.windvolume = Number(properties.windvolume.value);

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
      applyVisualSettings(false);
      updateClock();
    },

    applyGeneralProperties: function (properties) {
      if (properties && typeof properties.fps === "number") {
        state.fpsLimit = properties.fps;
      }
    },

    setPaused: function (isPaused) {
      state.isPaused = Boolean(isPaused);
      syncWindAudio();
      if (el.bgLayer.classList.contains("has-video")) {
        if (state.isPaused) el.bgVideoCustom.pause();
        else safePlay(el.bgVideoCustom);
      }
      syncBuiltInVideos(true);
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
  // 8. Official FPS-Limited Animation Loop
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
    updateAndRenderSnow(dt, nowSec);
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
    const dropZone = document.getElementById("drop-zone");
    const fileInput = document.getElementById("local-file-input");
    const resetBtn = document.getElementById("reset-media-btn");
    const toast = document.getElementById("studio-toast");

    const ctrlArtwork = document.getElementById("ctrl-artwork");
    const ctrlMotionMode = document.getElementById("ctrl-motionmode");
    const ctrlClock = document.getElementById("ctrl-clock");
    const ctrlSnow = document.getElementById("ctrl-snow");
    const ctrlFrost = document.getElementById("ctrl-frost");
    const ctrlWindAudio = document.getElementById("ctrl-wind-audio");
    const ctrlSnowDensity = document.getElementById("ctrl-snow-density");
    const ctrlParallax = document.getElementById("ctrl-parallax");
    const ctrlWindVol = document.getElementById("ctrl-wind-vol");

    function toggle() { studio.classList.toggle("collapsed"); }
    toggleBtn.addEventListener("click", toggle);
    closeBtn.addEventListener("click", function () { studio.classList.add("collapsed"); });
    window.addEventListener("keydown", function (e) {
      if (e.key === "h" || e.key === "H") toggle();
    });

    ctrlArtwork.addEventListener("change", function () {
      state.customimage = "";
      state.customvideo = "";
      state.artwork = ctrlArtwork.value;
      applyBackgroundMedia();
      applyVisualSettings(false);
    });

    ctrlMotionMode.addEventListener("change", function () {
      state.motionmode = ctrlMotionMode.value;
      applyVisualSettings(true);
      toast.textContent = state.motionmode === "video"
        ? "已切换至 4K 原生 Flow 动态视频循环。"
        : "已切换至 2K 静图低功耗模式。";
    });

    ctrlClock.addEventListener("change", function () {
      state.showclock = ctrlClock.checked;
      applyVisualSettings(false);
    });

    ctrlSnow.addEventListener("change", function () {
      state.showsnow = ctrlSnow.checked;
      syncParticles();
    });

    ctrlFrost.addEventListener("change", function () {
      state.showfrost = ctrlFrost.checked;
      syncParticles();
    });

    ctrlWindAudio.addEventListener("change", function () {
      state.windaudio = ctrlWindAudio.checked;
      syncWindAudio();
      toast.textContent = state.windaudio ? "已开启雪夜轻风白噪音。" : "已关闭微风白噪音。";
    });

    ctrlSnowDensity.addEventListener("input", function () {
      state.snowdensity = Number(ctrlSnowDensity.value);
      document.getElementById("val-snow").textContent = String(state.snowdensity);
      syncParticles();
    });

    ctrlParallax.addEventListener("input", function () {
      state.parallax = Number(ctrlParallax.value);
      document.getElementById("val-parallax").textContent = state.parallax + "%";
    });

    ctrlWindVol.addEventListener("input", function () {
      state.windvolume = Number(ctrlWindVol.value);
      document.getElementById("val-vol").textContent = state.windvolume + "%";
      syncWindAudio();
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
          ? "已载入视频预览（导入 WE 网页壁纸时需转为 .webm）"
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
      state.motionmode = "video";
      ctrlMotionMode.value = "video";
      applyBackgroundMedia();
      applyVisualSettings(true);
      toast.textContent = "已恢复内置 4K 双景动态视频。";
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
  applyVisualSettings(true);
  applyBackgroundMedia();
  updateClock();
  setInterval(updateClock, 1000);
  initPreviewStudio();
  window.requestAnimationFrame(renderFrame);
})();
