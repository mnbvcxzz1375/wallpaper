/* ==========================================================================
   绯樱 · 暖光 | Sakura Warm Dusk — Wallpaper Engine Web Runtime
   Dual-edition 2K portraits (Warm Amber <-> Cool Dusk Blue)
   with restrained DOF sakura petals, sunlit dust, and toggleable clock.
   ========================================================================== */

(function () {
  "use strict";

  const state = {
    artwork: "warm", // "warm" | "cool" | "auto"
    customimage: "",
    customvideo: "",
    brightness: 100,
    vignette: 16,

    parallax: 35,
    breathing: true,
    showsakura: true,
    sakuradensity: 12,
    sakuraspeed: 65,
    showdust: true,
    dustdensity: 28,

    showclock: true,
    clock24h: true,
    showseconds: false,
    showdate: true,
    clockpos: "left-center",
    clocksize: 95,
    clockopacity: 82,

    showmedia: true,
    showvisualizer: false,
    audioreact: 35,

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
    sceneFade: document.getElementById("scene-fade"),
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
  // 1. Day/Night Artwork & Visual Settings
  // --------------------------------------------------------------------------
  const fadeTiming = { duration: 650, easing: "ease-in-out" };
  let switchingArtwork = false;

  function requestedArtwork(now) {
    if (state.artwork === "warm" || state.artwork === "cool") return state.artwork;
    const hour = now.getHours();
    return hour >= 7 && hour < 19 ? "warm" : "cool";
  }

  async function updateArtwork(now = new Date()) {
    if (switchingArtwork || state.isPaused) return;
    const target = requestedArtwork(now);
    if (target === document.body.dataset.edition) return;
    if (state.customimage || state.customvideo) {
      document.body.dataset.edition = target;
      return;
    }

    switchingArtwork = true;
    const cover = el.sceneFade.animate({ opacity: [0, 1] }, { ...fadeTiming, fill: "forwards" });
    await cover.finished;
    // Apply the latest selection only when the cover is fully opaque.
    document.body.dataset.edition = requestedArtwork(new Date());
    const reveal = el.sceneFade.animate({ opacity: [1, 0] }, fadeTiming);
    cover.cancel();
    await reveal.finished;
    switchingArtwork = false;
    updateArtwork();
  }

  function applyVisualSettings() {
    const root = document.documentElement;
    updateArtwork();
    document.body.setAttribute("data-clock-pos", state.clockpos);

    root.style.setProperty("--bg-brightness", (state.brightness / 100).toFixed(2));
    root.style.setProperty("--vignette-alpha", (state.vignette / 100).toFixed(2));
    root.style.setProperty("--clock-scale", (state.clocksize / 100).toFixed(2));
    root.style.setProperty("--clock-opacity", (state.clockopacity / 100).toFixed(2));

    el.clockHud.classList.toggle("is-hidden", !state.showclock);
    el.clockMeta.classList.toggle("is-hidden", !state.showdate);
    el.audioCanvas.classList.toggle("is-hidden", !state.showvisualizer);

    updateMediaVisibility();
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
  // 2. Clock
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

    updateArtwork(now);
  }

  // --------------------------------------------------------------------------
  // 3. Optional Audio Spectrum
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
    ctxAudio.strokeStyle = "rgba(248, 232, 220, 0.2)";
    ctxAudio.lineWidth = 1;
    ctxAudio.beginPath();
    ctxAudio.moveTo(0, baseY);
    ctxAudio.lineTo(w, baseY);
    ctxAudio.stroke();

    for (let i = 0; i < BAND_COUNT; i++) {
      const v = smoothedBands[i];
      const barH = Math.max(1, v * (h * 0.62));
      const alpha = 0.22 + v * 0.62;
      ctxAudio.fillStyle = `rgba(255, 240, 228, ${alpha.toFixed(2)})`;
      ctxAudio.fillRect(i * gap + gap * 0.35, baseY - barH, 1.5, barH);
    }
  }

  // --------------------------------------------------------------------------
  // 4. Restrained Shallow-DOF Sakura Petals + Sunlit Dust Specks
  // --------------------------------------------------------------------------
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const mouse = { tx: 0, ty: 0, x: 0, y: 0, vx: 0 };
  let petals = [];
  let dustMotes = [];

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

  function createPetal(randomY) {
    const r = Math.random();
    const layer = r < 0.45 ? 0 : r < 0.85 ? 1 : 2;
    const size =
      layer === 0 ? 3.5 + Math.random() * 3.2 :
      layer === 1 ? 6.5 + Math.random() * 5.2 :
      14 + Math.random() * 11;

    return {
      layer: layer,
      x: Math.random() * (viewW + 200) - 40,
      y: randomY ? Math.random() * (viewH + 100) - 50 : -30 - Math.random() * 120,
      size: size,
      vx: -(0.22 + Math.random() * 0.34) * (layer === 2 ? 1.35 : layer === 1 ? 0.95 : 0.6),
      vy: (0.24 + Math.random() * 0.32) * (layer === 2 ? 1.25 : layer === 1 ? 0.9 : 0.55),
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.016,
      flipPhase: Math.random() * Math.PI * 2,
      flipSpeed: 0.5 + Math.random() * 0.95,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 0.16 + Math.random() * 0.38,
      alpha:
        layer === 0 ? 0.18 + Math.random() * 0.16 :
        layer === 1 ? 0.36 + Math.random() * 0.28 :
        0.16 + Math.random() * 0.18,
      warmTone: Math.random()
    };
  }

  function createDustMote() {
    return {
      x: Math.random() * viewW,
      y: Math.random() * viewH,
      r: 0.65 + Math.random() * 1.15,
      vx: (Math.random() - 0.5) * 0.09,
      vy: -(0.04 + Math.random() * 0.11),
      phase: Math.random() * Math.PI * 2,
      speed: 0.5 + Math.random() * 1.2,
      alpha: 0.14 + Math.random() * 0.36,
      depth: 0.35 + Math.random() * 0.75
    };
  }

  function syncParticles() {
    const pTarget = state.showsakura ? state.sakuradensity : 0;
    while (petals.length < pTarget) petals.push(createPetal(true));
    if (petals.length > pTarget) petals.length = pTarget;

    const dTarget = state.showdust ? state.dustdensity : 0;
    while (dustMotes.length < dTarget) dustMotes.push(createDustMote());
    if (dustMotes.length > dTarget) dustMotes.length = dTarget;
  }

  function drawPetal(ctx, p, ox, oy) {
    const flip = 0.38 + 0.62 * Math.abs(Math.cos(p.flipPhase));
    const s = p.size;

    ctx.save();
    ctx.translate(p.x + ox, p.y + oy);
    ctx.rotate(p.rot);
    ctx.scale(1, flip);
    ctx.globalAlpha = p.alpha;

    if (p.layer === 2) {
      const grad = ctx.createRadialGradient(0, -s * 0.15, s * 0.05, 0, -s * 0.1, s * 1.05);
      grad.addColorStop(0, "rgba(255, 232, 232, 0.86)");
      grad.addColorStop(0.5, "rgba(228, 182, 188, 0.54)");
      grad.addColorStop(1, "rgba(196, 146, 152, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.75, s * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const grad = ctx.createLinearGradient(0, -s * 0.85, 0, s * 0.45);
    grad.addColorStop(0, p.warmTone > 0.5 ? "rgba(255, 240, 238, 0.94)" : "rgba(248, 224, 228, 0.9)");
    grad.addColorStop(0.65, "rgba(224, 178, 186, 0.84)");
    grad.addColorStop(1, "rgba(164, 118, 126, 0.66)");
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, s * 0.48);
    ctx.bezierCurveTo(-s * 0.72, s * 0.06, -s * 0.7, -s * 0.74, -s * 0.12, -s * 0.82);
    ctx.lineTo(0, -s * 0.62);
    ctx.lineTo(s * 0.12, -s * 0.82);
    ctx.bezierCurveTo(s * 0.7, -s * 0.74, s * 0.72, s * 0.06, 0, s * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function updateAndRenderParticles(dt, timeSec) {
    ctxMid.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxFg.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxMid.clearRect(0, 0, viewW, viewH);
    ctxFg.clearRect(0, 0, viewW, viewH);

    const speed = (state.sakuraspeed / 100) * 60 * dt;
    const parallaxPx = (state.parallax / 100) * 24;
    const reactBoost = 1 + bassEnergy * (state.audioreact / 100) * 1.1;

    if (state.showdust && dustMotes.length > 0) {
      for (let i = 0; i < dustMotes.length; i++) {
        const m = dustMotes[i];
        m.phase += m.speed * dt;
        m.x += (m.vx + Math.sin(timeSec * 0.35 + m.phase) * 0.05) * 60 * dt;
        m.y += m.vy * 60 * dt;
        if (m.y < -10) { m.y = viewH + 10; m.x = Math.random() * viewW; }
        if (m.x < -10) m.x = viewW + 10;
        if (m.x > viewW + 10) m.x = -10;

        const twinkle = 0.38 + 0.62 * Math.sin(m.phase);
        const a = Math.min(0.78, m.alpha * twinkle * reactBoost);
        const px = m.x - mouse.x * parallaxPx * m.depth * 0.6;
        const py = m.y - mouse.y * parallaxPx * m.depth * 0.6;

        ctxMid.fillStyle = `rgba(255, 242, 220, ${a.toFixed(3)})`;
        ctxMid.beginPath();
        ctxMid.arc(px, py, m.r, 0, Math.PI * 2);
        ctxMid.fill();
      }
    }

    if (state.showsakura && petals.length > 0) {
      const breeze = Math.sin(timeSec * 0.28) * 0.16 + mouse.vx * 0.035;
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.swayPhase += 0.72 * dt;
        p.flipPhase += p.flipSpeed * dt;
        p.rot += p.rotSpeed * speed;
        p.x += (p.vx + Math.sin(p.swayPhase) * p.swayAmp + breeze) * speed;
        p.y += (p.vy + Math.cos(p.swayPhase * 0.65) * 0.08) * speed;

        if (p.y > viewH + 55 || p.x < -90) {
          petals[i] = createPetal(false);
          if (Math.random() < 0.45) {
            petals[i].x = viewW + 20 + Math.random() * 50;
            petals[i].y = Math.random() * viewH * 0.68;
          }
          continue;
        }

        const depth = p.layer === 0 ? 0.3 : p.layer === 1 ? 0.75 : 1.55;
        const ox = -mouse.x * parallaxPx * depth;
        const oy = -mouse.y * parallaxPx * depth;
        drawPetal(p.layer === 2 ? ctxFg : ctxMid, p, ox, oy);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 5. Gentle 3D Parallax & Ultra-Slow Breathing
  // --------------------------------------------------------------------------
  function updateParallax(dt, timeSec) {
    const smooth = Math.min(1, dt * 3.8);
    mouse.vx = (mouse.tx - mouse.x) * 12;
    mouse.x += (mouse.tx - mouse.x) * smooth;
    mouse.y += (mouse.ty - mouse.y) * smooth;

    const p = state.parallax / 100;
    const sx = -mouse.x * 16 * p;
    const sy = -mouse.y * 10 * p;
    const ry = mouse.x * 0.9 * p;
    const rx = -mouse.y * 0.7 * p;
    const scale = state.breathing ? 1.01 + Math.sin(timeSec * 0.32) * 0.008 : 1.0;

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
  // 6. Official Wallpaper Engine Global Listeners
  // --------------------------------------------------------------------------
  window.wallpaperPropertyListener = {
    applyUserProperties: function (properties) {
      if (!properties) return;
      if (properties.artwork) state.artwork = properties.artwork.value;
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
      if (properties.showsakura !== undefined) state.showsakura = Boolean(properties.showsakura.value);
      if (properties.sakuradensity) state.sakuradensity = Number(properties.sakuradensity.value);
      if (properties.sakuraspeed) state.sakuraspeed = Number(properties.sakuraspeed.value);
      if (properties.showdust !== undefined) state.showdust = Boolean(properties.showdust.value);
      if (properties.dustdensity) state.dustdensity = Number(properties.dustdensity.value);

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
      updateArtwork();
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
  // 7. FPS-Limited Animation Loop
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
  // 8. Browser Preview Controls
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
    const ctrlClock = document.getElementById("ctrl-clock");
    const ctrlSakura = document.getElementById("ctrl-sakura");
    const ctrlDust = document.getElementById("ctrl-dust");
    const ctrlVis = document.getElementById("ctrl-vis");
    const ctrlSakuraDensity = document.getElementById("ctrl-sakura-density");
    const ctrlParallax = document.getElementById("ctrl-parallax");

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
      applyVisualSettings();
    });

    ctrlClock.addEventListener("change", function () {
      state.showclock = ctrlClock.checked;
      applyVisualSettings();
    });

    ctrlSakura.addEventListener("change", function () {
      state.showsakura = ctrlSakura.checked;
      syncParticles();
    });

    ctrlDust.addEventListener("change", function () {
      state.showdust = ctrlDust.checked;
      syncParticles();
    });

    ctrlVis.addEventListener("change", function () {
      state.showvisualizer = ctrlVis.checked;
      applyVisualSettings();
    });

    ctrlSakuraDensity.addEventListener("input", function () {
      state.sakuradensity = Number(ctrlSakuraDensity.value);
      document.getElementById("val-sakura").textContent = String(state.sakuradensity);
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
      toast.textContent = "已恢复内置暖色/冷色 2K 双原画。";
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
