/* ============================================================================
 * BLOOD CRESCENT — 2D Pixel-Art Dark Fantasy Combat Arena
 * Zero-dependency HTML5 Canvas + Lossless Pixel Sprite Sheet + Procedural Audio
 * Features:
 *  - Crisp integer-locked pixel rendering (zero JPEG noise or EPX warping)
 *  - 5 distinct non-boss enemy archetypes + Wave 5 Boss (The Skull-Reaper)
 *  - Strength-coded progressive ground telegraphs & low-noise pixel effects
 *  - Simplified transparent arcade scoring (whole-number x1..x4 multiplier)
 *  - Hybrid controls: Laptop Keyboard-Only, Mouse & Keyboard, Mobile Multi-Touch
 * ============================================================================ */
(() => {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. MATH & STORAGE HELPERS
  // --------------------------------------------------------------------------
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const normAngle = (a) => {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  };

  function safeGetStorage(key, fallback = '') {
    try {
      const val = window.localStorage ? window.localStorage.getItem(key) : null;
      return val !== null ? val : fallback;
    } catch {
      return fallback;
    }
  }

  function safeSetStorage(key, val) {
    try {
      if (window.localStorage) window.localStorage.setItem(key, String(val));
    } catch {
      // Ignore private browsing / quota errors
    }
  }

  // Clean whole-number streak multiplier: x1 (0-4), x2 (5-9), x3 (10-19), x4 (20+)
  function getScoreMultiplier(streak) {
    if (streak >= 20) return 4;
    if (streak >= 10) return 3;
    if (streak >= 5) return 2;
    return 1;
  }

  // --------------------------------------------------------------------------
  // 2. LOSSLESS PIXEL SPRITE SHEET LOADER (public/assets/sprites.png 256x608)
  // --------------------------------------------------------------------------
  const SHEET_LAYOUT = {
    player_idle:   { y: 0,   size: 32, start: 0, count: 4 },
    player_run:    { y: 32,  size: 32, start: 0, count: 6 },
    player_slash1: { y: 64,  size: 32, start: 0, count: 4 },
    player_slash2: { y: 96,  size: 32, start: 0, count: 4 },
    player_slash3: { y: 128, size: 32, start: 0, count: 4 },
    player_dash:   { y: 160, size: 32, start: 0, count: 3 },
    player_parry:  { y: 160, size: 32, start: 3, count: 2 },

    enemy_ghoul:   { y: 192, size: 32, start: 0, count: 6 },
    enemy_knight:  { y: 224, size: 32, start: 0, count: 6 },
    enemy_acolyte: { y: 256, size: 32, start: 0, count: 6 },
    enemy_bomber:  { y: 288, size: 32, start: 0, count: 6 },
    enemy_wraith:  { y: 320, size: 32, start: 0, count: 6 },

    vfx_slash_light: { y: 352, size: 32, start: 0, count: 3 },
    vfx_slash_heavy: { y: 352, size: 32, start: 3, count: 3 },
    vfx_thrust:      { y: 352, size: 32, start: 6, count: 2 },
    vfx_wave_cyan:   { y: 384, size: 32, start: 0, count: 2 },
    vfx_orb:         { y: 384, size: 32, start: 2, count: 2 },
    vfx_flask:       { y: 384, size: 32, start: 4, count: 2 },
    vfx_boss_wave:   { y: 384, size: 32, start: 6, count: 2 },

    boss_idle:    { y: 416, size: 64, start: 0, count: 4 },
    boss_sweep:   { y: 480, size: 64, start: 0, count: 2 },
    boss_smash:   { y: 480, size: 64, start: 2, count: 2 },
    boss_leap:    { y: 544, size: 64, start: 0, count: 2 },
    boss_stagger: { y: 544, size: 64, start: 2, count: 1 }
  };

  class PixelAtlas {
    constructor() {
      this.frames = {};
      this.tinted = {};
      this.loaded = false;
    }

    load(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          this.sliceAll(img);
          this.loaded = true;
          resolve(this);
        };
        img.onerror = (err) => reject(err);
        img.src = src;
      });
    }

    sliceAll(img) {
      for (const [group, def] of Object.entries(SHEET_LAYOUT)) {
        this.frames[group] = [];
        this.tinted[group] = { white: [], crimson: [], cyan: [], violet: [] };

        for (let i = 0; i < def.count; i++) {
          const sx = (def.start + i) * def.size;
          const sy = def.y;
          const cell = document.createElement('canvas');
          cell.width = def.size;
          cell.height = def.size;
          const cctx = cell.getContext('2d');
          cctx.imageSmoothingEnabled = false;
          cctx.drawImage(img, sx, sy, def.size, def.size, 0, 0, def.size, def.size);

          this.frames[group].push(cell);
          this.tinted[group].white.push(this.makeSilhouette(cell, '#ffffff', 0.92));
          this.tinted[group].crimson.push(this.makeSilhouette(cell, '#e02443', 0.72));
          this.tinted[group].cyan.push(this.makeSilhouette(cell, '#7df4ff', 0.88));
          this.tinted[group].violet.push(this.makeSilhouette(cell, '#9b6dff', 0.75));
        }
      }
    }

    makeSilhouette(srcCanvas, color, alpha) {
      const c = document.createElement('canvas');
      c.width = srcCanvas.width;
      c.height = srcCanvas.height;
      const cctx = c.getContext('2d');
      cctx.imageSmoothingEnabled = false;
      cctx.drawImage(srcCanvas, 0, 0);
      cctx.globalCompositeOperation = 'source-in';
      cctx.fillStyle = color;
      cctx.globalAlpha = alpha;
      cctx.fillRect(0, 0, c.width, c.height);
      return c;
    }
  }

  // --------------------------------------------------------------------------
  // 3. PROCEDURAL 16-BIT DARK FANTASY WEB AUDIO SYNTHESIZER
  // --------------------------------------------------------------------------
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    noiseBuffer(duration = 0.2) {
      const actx = this.ctx;
      const len = Math.floor(actx.sampleRate * duration);
      const buf = actx.createBuffer(1, len, actx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.36));
      }
      return buf;
    }

    slash(stage = 1) {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;

      const src = actx.createBufferSource();
      src.buffer = this.noiseBuffer(stage === 3 ? 0.22 : 0.14);
      const filt = actx.createBiquadFilter();
      filt.type = 'bandpass';
      const baseF = stage === 1 ? 1200 : stage === 2 ? 900 : 620;
      filt.frequency.setValueAtTime(baseF * 1.35, now);
      filt.frequency.exponentialRampToValueAtTime(baseF * 0.45, now + (stage === 3 ? 0.2 : 0.12));
      filt.Q.value = 1.8;

      const gain = actx.createGain();
      gain.gain.setValueAtTime(stage === 3 ? 0.24 : 0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (stage === 3 ? 0.21 : 0.13));
      src.connect(filt).connect(gain).connect(actx.destination);
      src.start(now);

      const osc = actx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(stage === 3 ? 300 : 460 + stage * 60, now);
      osc.frequency.exponentialRampToValueAtTime(125, now + 0.1);
      const og = actx.createGain();
      og.gain.setValueAtTime(0.07, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(og).connect(actx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    }

    hit(heavy = false) {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const osc = actx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(heavy ? 135 : 185, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + (heavy ? 0.13 : 0.08));
      const g = actx.createGain();
      g.gain.setValueAtTime(heavy ? 0.18 : 0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.14 : 0.09));
      osc.connect(g).connect(actx.destination);
      osc.start(now);
      osc.stop(now + (heavy ? 0.15 : 0.1));
    }

    parry() {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      [1180, 1760, 2640].forEach((f, i) => {
        const osc = actx.createOscillator();
        osc.type = i === 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.95, now + 0.3);
        const g = actx.createGain();
        g.gain.setValueAtTime(0.14 / (i + 1), now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.3);
        osc.connect(g).connect(actx.destination);
        osc.start(now);
        osc.stop(now + 0.32);
      });
    }

    parryStance() {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const osc = actx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(940, now + 0.055);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(g).connect(actx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    heavyWarn() {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const osc = actx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(255, now + 0.14);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(g).connect(actx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    blink() {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const osc = actx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.12);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g).connect(actx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    explode() {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const src = actx.createBufferSource();
      src.buffer = this.noiseBuffer(0.28);
      const filt = actx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(720, now);
      filt.frequency.exponentialRampToValueAtTime(110, now + 0.26);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      src.connect(filt).connect(g).connect(actx.destination);
      src.start(now);
    }

    dash() {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const src = actx.createBufferSource();
      src.buffer = this.noiseBuffer(0.12);
      const filt = actx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(1500, now);
      filt.frequency.exponentialRampToValueAtTime(240, now + 0.11);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      src.connect(filt).connect(g).connect(actx.destination);
      src.start(now);
    }

    bloodSweep() {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const src = actx.createBufferSource();
      src.buffer = this.noiseBuffer(0.38);
      const filt = actx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(420, now);
      filt.frequency.exponentialRampToValueAtTime(1350, now + 0.18);
      filt.frequency.exponentialRampToValueAtTime(260, now + 0.37);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      src.connect(filt).connect(g).connect(actx.destination);
      src.start(now);
    }

    bossSlam() {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const osc = actx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.32);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.33);
      osc.connect(g).connect(actx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    }

    hurt() {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const osc = actx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.linearRampToValueAtTime(72, now + 0.16);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g).connect(actx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    waveClear(victory = false) {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const notes = victory ? [293.66, 369.99, 440, 587.33] : [293.66, 440, 587.33];
      notes.forEach((freq, i) => {
        const osc = actx.createOscillator();
        osc.type = 'triangle';
        const t0 = now + i * 0.07;
        osc.frequency.setValueAtTime(freq, t0);
        const g = actx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.1 / (1 + i * 0.2), t0 + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + (victory ? 0.75 : 0.45));
        osc.connect(g).connect(actx.destination);
        osc.start(t0);
        osc.stop(t0 + (victory ? 0.78 : 0.48));
      });
    }
  }

  // --------------------------------------------------------------------------
  // 4. ARENA, ENEMY POINTS & 5-WAVE ENCOUNTER DEFINITIONS
  // --------------------------------------------------------------------------
  const ARENA = {
    w: 1440,
    h: 920,
    wallPad: 56,
    pillars: [
      { x: 390, y: 265, r: 26 },
      { x: 1050, y: 265, r: 26 },
      { x: 390, y: 655, r: 26 },
      { x: 1050, y: 655, r: 26 }
    ]
  };

  // Transparent, round point values (multiplied by x1..x4 streak multiplier)
  const SCORE_VALUES = {
    ghoul: 100,
    acolyte: 150,
    bomber: 200,
    wraith: 200,
    knight: 250,
    boss: 1000,
    parry: 100,
    waveClear: 500
  };

  const ROMAN_WAVES = ['I', 'II', 'III', 'IV', 'V'];

  const WAVES = [
    {
      title: 'SHADOWS AT THE GATE',
      groups: [
        { delay: 0.2, ghoul: 5 },
        { delay: 4.5, ghoul: 4, knight: 1 }
      ]
    },
    {
      title: 'CRIMSON RITUAL',
      groups: [
        { delay: 0.3, ghoul: 4, acolyte: 2, knight: 1 },
        { delay: 6.0, ghoul: 3, bomber: 2, acolyte: 1 }
      ]
    },
    {
      title: 'COVENANT OF BLOOD',
      groups: [
        { delay: 0.3, ghoul: 3, wraith: 2, acolyte: 2 },
        { delay: 6.5, ghoul: 3, knight: 2, bomber: 2 }
      ]
    },
    {
      title: 'NIGHT OF THE ECLIPSE',
      groups: [
        { delay: 0.3, ghoul: 4, knight: 2, wraith: 2, acolyte: 2 },
        { delay: 7.0, ghoul: 3, knight: 2, bomber: 2, wraith: 1 }
      ]
    },
    {
      title: 'THE SKULL-REAPER',
      boss: true,
      groups: [
        { delay: 0.5, boss: 1, ghoul: 2, acolyte: 1 }
      ]
    }
  ];

  // --------------------------------------------------------------------------
  // 5. DOM REFERENCES & PIXEL ARENA FLOOR
  // --------------------------------------------------------------------------
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const ui = {
    hud: document.getElementById('hud'),
    touchControls: document.getElementById('touch-controls'),
    touchJoyZone: document.getElementById('touch-joy-zone'),
    touchJoyBase: document.getElementById('touch-joy-base'),
    touchJoyKnob: document.getElementById('touch-joy-knob'),
    touchSlash: document.getElementById('touch-slash'),
    touchParry: document.getElementById('touch-parry'),
    touchDash: document.getElementById('touch-dash'),
    touchSweep: document.getElementById('touch-sweep'),
    touchSweepFill: document.getElementById('touch-sweep-fill'),
    vignette: document.getElementById('vignette-overlay'),
    flash: document.getElementById('flash-overlay'),
    hpFill: document.getElementById('hp-fill'),
    hpTrail: document.getElementById('hp-trail'),
    hpNum: document.getElementById('hp-num'),
    bloodFill: document.getElementById('blood-fill'),
    dashPips: Array.from(document.querySelectorAll('#dash-pips .dash-pip-fill')),
    empoweredTag: document.getElementById('empowered-tag'),
    waveLabel: document.getElementById('wave-label'),
    waveDots: Array.from(document.querySelectorAll('#wave-dots .wave-dot')),
    waveDotsWrap: document.getElementById('wave-dots'),
    waveMeta: document.getElementById('wave-meta'),
    scoreVal: document.getElementById('score-val'),
    comboPill: document.getElementById('combo-pill'),
    iconSoundOn: document.getElementById('icon-sound-on'),
    iconSoundOff: document.getElementById('icon-sound-off'),
    waveBanner: document.getElementById('wave-banner'),
    bannerSub: document.getElementById('banner-sub'),
    bannerTitle: document.getElementById('banner-title'),
    bossHud: document.getElementById('boss-hud'),
    bossName: document.getElementById('boss-name'),
    bossHpFill: document.getElementById('boss-hp-fill'),
    bossHpTrail: document.getElementById('boss-hp-trail'),
    titleScreen: document.getElementById('title-screen'),
    titleHeroCanvas: document.getElementById('title-hero-canvas'),
    pauseScreen: document.getElementById('pause-screen'),
    endScreen: document.getElementById('end-screen'),
    leaderboardScreen: document.getElementById('leaderboard-screen'),
    endHeading: document.getElementById('end-heading'),
    endDetail: document.getElementById('end-detail'),
    statScore: document.getElementById('stat-score'),
    statWave: document.getElementById('stat-wave'),
    statKills: document.getElementById('stat-kills'),
    statParries: document.getElementById('stat-parries'),
    statCombo: document.getElementById('stat-combo'),
    submitScoreBox: document.getElementById('submit-score-box'),
    submitScoreForm: document.getElementById('submit-score-form'),
    playerNameInput: document.getElementById('player-name-input'),
    btnSubmitScore: document.getElementById('btn-submit-score'),
    submitStatus: document.getElementById('submit-status'),
    lbList: document.getElementById('lb-list'),
    btnStart: document.getElementById('btn-start'),
    btnOpenLeaderboard: document.getElementById('btn-open-leaderboard'),
    btnPauseLeaderboard: document.getElementById('btn-pause-leaderboard'),
    btnEndLeaderboard: document.getElementById('btn-end-leaderboard'),
    btnCloseLb: document.getElementById('btn-close-lb'),
    btnResume: document.getElementById('btn-resume'),
    btnRestartPause: document.getElementById('btn-restart-pause'),
    btnPauseTitle: document.getElementById('btn-pause-title'),
    btnRetry: document.getElementById('btn-retry'),
    btnEndless: document.getElementById('btn-endless'),
    btnMute: document.getElementById('btn-mute'),
    btnPause: document.getElementById('btn-pause')
  };

  const atlas = new PixelAtlas();
  const sfx = new SoundEngine();

  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = ARENA.w;
  floorCanvas.height = ARENA.h;
  const floorCtx = floorCanvas.getContext('2d');

  function paintBaseArenaFloor() {
    const f = floorCtx;
    f.imageSmoothingEnabled = false;
    f.fillStyle = '#0e0a14';
    f.fillRect(0, 0, ARENA.w, ARENA.h);

    const tile = 48;
    for (let y = 0; y < ARENA.h; y += tile) {
      for (let x = 0; x < ARENA.w; x += tile) {
        const hval = ((x * 17 + y * 31) % 7) - 3;
        f.fillStyle = `rgb(${18 + hval}, ${13 + hval}, ${25 + hval})`;
        f.fillRect(x + 2, y + 2, tile - 2, tile - 2);
        // Pixel highlight corner notch on stone slabs
        f.fillStyle = 'rgba(255, 235, 245, 0.03)';
        f.fillRect(x + 2, y + 2, tile - 4, 2);
        f.fillRect(x + 2, y + 2, 2, tile - 4);
      }
    }

    // Center Pixel Blood-Crescent Sanctum Sigil (stepped pixel circle)
    const cx = Math.floor(ARENA.w / 2);
    const cy = Math.floor(ARENA.h / 2);
    const stepPx = 4;
    for (let py = -180; py <= 180; py += stepPx) {
      for (let px = -180; px <= 180; px += stepPx) {
        const r = Math.hypot(px, py);
        if (Math.abs(r - 168) < 2.6 || Math.abs(r - 136) < 2.2) {
          f.fillStyle = 'rgba(164, 24, 48, 0.22)';
          f.fillRect(cx + px, cy + py, stepPx, stepPx);
        }
        // Inner crescent moon inlay
        const rOuter = Math.hypot(px, py);
        const rCut = Math.hypot(px - 22, py + 12);
        if (rOuter < 68 && rCut > 56) {
          f.fillStyle = 'rgba(176, 22, 46, 0.17)';
          f.fillRect(cx + px, cy + py, stepPx, stepPx);
        }
      }
    }

    // Stepped Pixel Outer Sanctum Wall Border
    const pad = ARENA.wallPad;
    f.fillStyle = '#07040a';
    f.fillRect(0, 0, ARENA.w, pad - 4);
    f.fillRect(0, ARENA.h - pad + 4, ARENA.w, pad);
    f.fillRect(0, 0, pad - 4, ARENA.h);
    f.fillRect(ARENA.w - pad + 4, 0, pad, ARENA.h);

    f.fillStyle = '#3b2438';
    f.fillRect(pad - 4, pad - 4, ARENA.w - (pad - 4) * 2, 4);
    f.fillRect(pad - 4, ARENA.h - pad, ARENA.w - (pad - 4) * 2, 4);
    f.fillRect(pad - 4, pad - 4, 4, ARENA.h - (pad - 4) * 2);
    f.fillRect(ARENA.w - pad, pad - 4, 4, ARENA.h - (pad - 4) * 2);

    f.fillStyle = '#7d1d34';
    f.fillRect(pad - 2, pad - 2, ARENA.w - (pad - 2) * 2, 2);
    f.fillRect(pad - 2, ARENA.h - pad, ARENA.w - (pad - 2) * 2, 2);
    f.fillRect(pad - 2, pad - 2, 2, ARENA.h - (pad - 2) * 2);
    f.fillRect(ARENA.w - pad, pad - 2, 2, ARENA.h - (pad - 2) * 2);
  }

  // Clean, low-noise pixel blood droplets on kills only (never obscures telegraphs)
  function stampPixelBlood(x, y, count = 4) {
    const f = floorCtx;
    for (let i = 0; i < count; i++) {
      const ang = rand(0, TAU);
      const dist = rand(2, 22);
      const bx = Math.round((x + Math.cos(ang) * dist) / 2) * 2;
      const by = Math.round((y + Math.sin(ang) * dist * 0.7) / 2) * 2;
      const sz = Math.random() < 0.4 ? 4 : 2;
      f.fillStyle = Math.random() < 0.5 ? 'rgba(96, 10, 24, 0.55)' : 'rgba(148, 18, 36, 0.45)';
      f.fillRect(bx, by, sz, 2);
    }
  }

  // --------------------------------------------------------------------------
  // 6. INPUT & GAME STATE
  // --------------------------------------------------------------------------
  const prefersTouch =
    window.location.hash.includes('touch') ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);

  const input = {
    mode: prefersTouch ? 'touch' : 'mouse',
    keys: Object.create(null),
    mouseX: window.innerWidth * 0.6,
    mouseY: window.innerHeight * 0.5,
    worldMouseX: ARENA.w * 0.6,
    worldMouseY: ARENA.h * 0.5,
    moveAimAngle: 0,
    arrowAimActive: false,
    arrowAimAngle: 0,
    slashHeld: false,
    joyId: null,
    joyOriginX: 0,
    joyOriginY: 0,
    joyDX: 0,
    joyDY: 0,
    joyMag: 0,
    slashTouchId: null,
    slashOriginX: 0,
    slashOriginY: 0,
    slashDragAngle: null,
    lmbQueued: 0,
    freshSlashQueued: 0,
    rmbQueued: 0,
    dashQueued: 0,
    specialQueued: 0
  };

  let autoFocusTimer = null;

  const state = {
    mode: 'title', // 'title' | 'playing' | 'paused' | 'gameover' | 'victory'
    endless: false,
    debugRun: false,
    lastRunVictory: false,
    submittedRun: false,
    lastSubmittedId: 0,
    lastSubmittedRank: 0,
    viewScale: 1,
    time: 0,
    hitstop: 0,
    shake: 0,
    shakeX: 0,
    shakeY: 0,
    camX: ARENA.w / 2,
    camY: ARENA.h / 2,
    waveIndex: 0,
    currentWaveTitle: 'SHADOWS AT THE GATE',
    waveBannerTimer: 0,
    pendingGroups: [],
    waveClock: 0,
    waveClearDelay: 0,
    waveClearedAwarded: false,
    score: 0,
    bestScore: Number(safeGetStorage('blood_crescent_best', '0') || 0),
    combo: 0,      // current hit streak
    maxCombo: 1,   // highest multiplier reached (1..4)
    maxStreak: 0,  // highest hit streak reached
    comboTimer: 0,
    parriesLanded: 0,
    kills: 0,
    enemies: [],
    projectiles: [],
    mortars: [],      // arcing Cinder Alchemist flasks + death bombs
    hazardZones: [],  // short-lived smoldering ember circles
    slashArcs: [],
    shockwaves: [],
    afterImages: [],
    blinkTrails: [],
    particles: [],
    floatingTexts: [],
    lockedTarget: null,
    parryAlertActive: false
  };

  const player = {
    x: ARENA.w / 2,
    y: ARENA.h / 2 + 70,
    vx: 0,
    vy: 0,
    radius: 15,
    aimAngle: 0,
    facing: 1,
    hp: 100,
    maxHp: 100,
    hpTrail: 100,
    blood: 25,
    maxBlood: 100,
    dashStamina: 3,
    maxDash: 3,
    dashTimer: 0,
    dashDirX: 1,
    dashDirY: 0,
    postDashWindow: 0,
    iframes: 0,
    hurtFlash: 0,
    empowered: false,
    attackState: 'none',
    comboStage: 0,
    comboResetTimer: 0,
    stateTimer: 0,
    attackAngle: 0,
    hitSet: new Set(),
    parryTimer: 0,
    parryActiveElapsed: 0,
    parryDeflectGrace: 0,
    parryCooldown: 0,
    animTime: 0,
    afterImageTick: 0
  };

  function setInputMode(newMode) {
    if (input.mode === newMode) return;
    input.mode = newMode;
    syncControlOverlays();
  }

  function syncControlOverlays() {
    const isPlaying = state.mode === 'playing';
    const showTouch = input.mode === 'touch' && isPlaying;
    ui.touchControls.classList.toggle('hidden', !showTouch);
    document.body.classList.toggle('touch-active', input.mode === 'touch');
    canvas.classList.toggle('combat-cursor', isPlaying && input.mode === 'mouse');
  }

  function computeViewScale() {
    const minDim = Math.min(canvas.width, canvas.height);
    if (minDim < 500) return 1.0;
    return 1.0;
  }

  // --------------------------------------------------------------------------
  // 7. MOVEMENT & SMART AUTO-AIM
  // --------------------------------------------------------------------------
  function getMovementVector() {
    let mx = (input.keys.KeyD ? 1 : 0) - (input.keys.KeyA ? 1 : 0);
    let my = (input.keys.KeyS ? 1 : 0) - (input.keys.KeyW ? 1 : 0);

    if (input.joyMag > 0.08) {
      mx += input.joyDX;
      my += input.joyDY;
    }

    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    return { mx, my, mag: Math.min(1, len) };
  }

  function getArrowAimVector() {
    const ax = (input.keys.ArrowRight ? 1 : 0) - (input.keys.ArrowLeft ? 1 : 0);
    const ay = (input.keys.ArrowDown ? 1 : 0) - (input.keys.ArrowUp ? 1 : 0);
    if (ax === 0 && ay === 0) return null;
    return Math.atan2(ay, ax);
  }

  function findAssistedTarget(preferAngle, maxRange, coneHalfAngle, prioritizeParry = false) {
    let bestEnemy = null;
    let bestScore = Infinity;

    for (const e of state.enemies) {
      if (e.dead || (e.isBoss && e.z > 32)) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRange + e.radius) continue;

      const ang = Math.atan2(dy, dx);
      const angDiff = Math.abs(normAngle(ang - preferAngle));
      if (dist > 105 + e.radius && angDiff > coneHalfAngle) continue;

      let score = dist + angDiff * 75;
      if (prioritizeParry && e.parryable) score -= 220;
      if (e.isBoss) score -= 25;

      if (score < bestScore) {
        bestScore = score;
        bestEnemy = e;
      }
    }
    return bestEnemy;
  }

  function updateAiming() {
    const { mx, my, mag } = getMovementVector();
    if (mag > 0.15) {
      input.moveAimAngle = Math.atan2(my, mx);
    }

    const arrowAng = getArrowAimVector();
    if (arrowAng !== null) {
      input.arrowAimActive = true;
      input.arrowAimAngle = arrowAng;
    } else {
      input.arrowAimActive = false;
    }

    if (input.mode === 'mouse') {
      const inv = 1 / state.viewScale;
      input.worldMouseX = state.camX + (input.mouseX - canvas.width * 0.5) * inv;
      input.worldMouseY = state.camY + (input.mouseY - canvas.height * 0.5) * inv;
      player.aimAngle = Math.atan2(input.worldMouseY - player.y, input.worldMouseX - player.x);

      state.lockedTarget = null;
      let bestD = 100;
      for (const e of state.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - input.worldMouseX, e.y - input.worldMouseY);
        if (d < bestD) {
          bestD = d;
          state.lockedTarget = e;
        }
      }
    } else {
      let baseAngle = input.moveAimAngle;
      let cone = 1.95;

      if (input.mode === 'touch' && input.slashDragAngle !== null) {
        baseAngle = input.slashDragAngle;
        cone = 0.5;
      } else if (input.arrowAimActive) {
        baseAngle = input.arrowAimAngle;
        cone = 0.45;
      }

      const assistRange = player.empowered ? 440 : 240;
      const target = findAssistedTarget(baseAngle, assistRange, cone, false);
      state.lockedTarget = target;
      player.aimAngle = target ? Math.atan2(target.y - player.y, target.x - player.x) : baseAngle;
    }

    if (player.attackState === 'none' && player.dashTimer <= 0) {
      player.facing = Math.cos(player.aimAngle) >= 0 ? 1 : -1;
    }
  }

  // --------------------------------------------------------------------------
  // 8. RUN RESET, WAVE SPAWNER & 5 UNIQUE ENEMY CONSTRUCTORS
  // --------------------------------------------------------------------------
  function startNewRun(endlessContinue = false, isDebug = false) {
    if (autoFocusTimer) {
      clearTimeout(autoFocusTimer);
      autoFocusTimer = null;
    }
    if (document.activeElement === ui.playerNameInput) {
      ui.playerNameInput.blur();
    }
    sfx.ensure();

    if (!endlessContinue) {
      paintBaseArenaFloor();
      player.x = ARENA.w / 2;
      player.y = ARENA.h / 2 + 70;
      player.vx = 0;
      player.vy = 0;
      player.hp = player.maxHp;
      player.hpTrail = player.maxHp;
      player.blood = 25;
      player.dashStamina = 3;
      player.empowered = false;
      state.waveIndex = 0;
      state.endless = false;
      state.debugRun = isDebug;
      state.submittedRun = false;
      state.lastSubmittedRank = 0;
      state.score = 0;
      state.combo = 0;
      state.maxCombo = 1;
      state.maxStreak = 0;
      state.comboTimer = 0;
      state.parriesLanded = 0;
      state.kills = 0;
    } else {
      state.endless = true;
      player.hp = Math.min(player.maxHp, player.hp + 45);
      player.hpTrail = player.hp;
      player.dashStamina = 3;
      state.waveIndex++;
    }

    player.dashTimer = 0;
    player.postDashWindow = 0;
    player.iframes = 0.6;
    player.hurtFlash = 0;
    player.attackState = 'none';
    player.comboStage = 0;
    player.parryTimer = 0;
    player.parryActiveElapsed = 0;
    player.parryDeflectGrace = 0;
    player.parryCooldown = 0;
    input.lmbQueued = 0;
    input.freshSlashQueued = 0;
    input.rmbQueued = 0;
    input.dashQueued = 0;
    input.specialQueued = 0;

    state.enemies = [];
    state.projectiles = [];
    state.mortars = [];
    state.hazardZones = [];
    state.slashArcs = [];
    state.shockwaves = [];
    state.afterImages = [];
    state.blinkTrails = [];
    state.particles = [];
    state.floatingTexts = [];
    state.hitstop = 0;
    state.shake = 0;
    state.camX = player.x;
    state.camY = player.y;

    state.mode = 'playing';
    ui.titleScreen.classList.add('hidden');
    ui.pauseScreen.classList.add('hidden');
    ui.endScreen.classList.add('hidden');
    ui.leaderboardScreen.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    syncControlOverlays();

    beginWave(state.waveIndex);
    updateHud();
  }

  function beginWave(index) {
    state.waveClock = 0;
    state.waveClearDelay = 0;
    state.waveClearedAwarded = false;
    state.pendingGroups = [];

    let def;
    if (index < WAVES.length) {
      def = WAVES[index];
    } else {
      const extra = index - WAVES.length + 1;
      const isBossWave = index % 3 === 1;
      def = {
        title: isBossWave ? `ECLIPSE REAPER ${extra}` : `BLOOD MOON ${extra}`,
        boss: isBossWave,
        groups: [
          {
            delay: 0.4,
            boss: isBossWave ? 1 : 0,
            ghoul: 4 + extra,
            knight: 1 + Math.floor(extra / 2),
            acolyte: 1 + Math.floor(extra / 2),
            wraith: 1 + Math.floor(extra / 3)
          },
          {
            delay: 7.0,
            ghoul: 3 + extra,
            knight: 2,
            bomber: 2,
            wraith: 1
          }
        ]
      };
    }

    for (const g of def.groups) {
      state.pendingGroups.push({ ...g, spawned: false });
    }

    state.currentWaveTitle = def.title;
    const roman = ROMAN_WAVES[index] || String(index + 1);
    ui.bannerSub.textContent = `WAVE ${roman}`;
    ui.bannerTitle.textContent = def.title;
    ui.waveBanner.classList.remove('hidden');
    state.waveBannerTimer = 1.8;

    if (!def.boss) {
      ui.bossHud.classList.add('hidden');
    }
  }

  function pickPerimeterSpawn(preferBossSpot = false) {
    const pad = ARENA.wallPad + 48;
    if (preferBossSpot) {
      const topSpot = { x: ARENA.w / 2, y: pad + 78 };
      const botSpot = { x: ARENA.w / 2, y: ARENA.h - pad - 78 };
      const dTop = Math.hypot(topSpot.x - player.x, topSpot.y - player.y);
      const dBot = Math.hypot(botSpot.x - player.x, botSpot.y - player.y);
      return dTop >= dBot ? topSpot : botSpot;
    }
    for (let tries = 0; tries < 14; tries++) {
      const side = Math.floor(Math.random() * 4);
      let x, y;
      if (side === 0) { x = rand(pad, ARENA.w - pad); y = pad; }
      else if (side === 1) { x = ARENA.w - pad; y = rand(pad, ARENA.h - pad); }
      else if (side === 2) { x = rand(pad, ARENA.w - pad); y = ARENA.h - pad; }
      else { x = pad; y = rand(pad, ARENA.h - pad); }
      if (Math.hypot(x - player.x, y - player.y) > 260) {
        return { x, y };
      }
    }
    return { x: pad + 40, y: pad + 40 };
  }

  function getRemainingHostilesCount() {
    let pending = 0;
    for (const g of state.pendingGroups) {
      if (!g.spawned) {
        pending += (g.boss || 0) + (g.ghoul || 0) + (g.knight || 0) +
                   (g.acolyte || 0) + (g.bomber || 0) + (g.wraith || 0);
      }
    }
    return state.enemies.length + pending;
  }

  function spawnEnemy(type, pos) {
    const scaleMult = state.endless ? 1 + (state.waveIndex - 4) * 0.15 : 1;
    const spawnDur = type === 'boss' ? 0.6 : 0.45;

    if (type === 'ghoul') {
      // 1. GHOUL THRALL — Fast light melee skirmisher (+100 pts)
      state.enemies.push({
        type: 'ghoul',
        tier: 'light',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 14,
        hp: Math.round(45 * scaleMult),
        maxHp: Math.round(45 * scaleMult),
        speed: rand(174, 198),
        facing: 1,
        spawnTimer: spawnDur,
        maxSpawnTimer: spawnDur,
        aiState: 'chase',
        aiTimer: 0.2,
        windupDuration: 0.42,
        attackCooldown: rand(0.25, 0.75),
        strikeAngle: 0,
        hitDone: false,
        parryable: false,
        staggerTimer: 0,
        hurtFlash: 0,
        animTime: rand(0, 5),
        strafeSeed: rand(-1, 1)
      });
    } else if (type === 'knight') {
      // 2. IRON HALBERDIER — Heavy armored corridor charger (+250 pts, pillar-crash stun!)
      state.enemies.push({
        type: 'knight',
        tier: 'heavy',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 18,
        hp: Math.round(120 * scaleMult),
        maxHp: Math.round(120 * scaleMult),
        speed: 126,
        facing: 1,
        spawnTimer: spawnDur,
        maxSpawnTimer: spawnDur,
        aiState: 'chase',
        aiTimer: 0.4,
        windupDuration: 0.72,
        attackCooldown: rand(1.1, 2.0),
        strikeAngle: 0,
        hitDone: false,
        parryable: false,
        staggerTimer: 0,
        hurtFlash: 0,
        animTime: rand(0, 5),
        strafeSeed: Math.random() < 0.5 ? -1 : 1
      });
    } else if (type === 'acolyte') {
      // 3. SANGUINE ACOLYTE — Ranged ritualist assembling 1-3 blood diamonds (+150 pts)
      state.enemies.push({
        type: 'acolyte',
        tier: 'light',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 15,
        hp: Math.round(60 * scaleMult),
        maxHp: Math.round(60 * scaleMult),
        speed: 118,
        facing: 1,
        spawnTimer: spawnDur,
        maxSpawnTimer: spawnDur,
        aiState: 'orbit',
        aiTimer: 0.5,
        windupDuration: 0.72,
        volleyCount: 1,
        attackCooldown: rand(1.2, 2.5),
        strikeAngle: 0,
        hitDone: false,
        parryable: false,
        staggerTimer: 0,
        hurtFlash: 0,
        animTime: rand(0, 5),
        strafeSeed: Math.random() < 0.5 ? -1 : 1
      });
    } else if (type === 'bomber') {
      // 4. CINDER ALCHEMIST — Lobs arcing volatile amber flasks + drops unstable bomb on death (+200 pts)
      state.enemies.push({
        type: 'bomber',
        tier: 'aoe',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 16,
        hp: Math.round(68 * scaleMult),
        maxHp: Math.round(68 * scaleMult),
        speed: 114,
        facing: 1,
        spawnTimer: spawnDur,
        maxSpawnTimer: spawnDur,
        aiState: 'keep_range',
        aiTimer: 0.4,
        windupDuration: 0.58,
        targetX: pos.x,
        targetY: pos.y,
        attackCooldown: rand(1.3, 2.6),
        strikeAngle: 0,
        hitDone: false,
        parryable: false,
        staggerTimer: 0,
        hurtFlash: 0,
        animTime: rand(0, 5),
        strafeSeed: Math.random() < 0.5 ? -1 : 1
      });
    } else if (type === 'wraith') {
      // 5. WRAITH STALKER — Shadow-blinks to player's flank, twin cyan X-dagger ambush (+200 pts)
      state.enemies.push({
        type: 'wraith',
        tier: 'medium',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 15,
        hp: Math.round(72 * scaleMult),
        maxHp: Math.round(72 * scaleMult),
        speed: 192,
        facing: 1,
        spawnTimer: spawnDur,
        maxSpawnTimer: spawnDur,
        aiState: 'prowl',
        aiTimer: 0.4,
        windupDuration: 0.56,
        blinkCooldown: rand(1.4, 2.6),
        attackCooldown: rand(0.9, 1.7),
        strikeAngle: 0,
        hitDone: false,
        parryable: false,
        staggerTimer: 0,
        hurtFlash: 0,
        animTime: rand(0, 5),
        strafeSeed: Math.random() < 0.5 ? -1 : 1
      });
    } else if (type === 'boss') {
      // WAVE 5 BOSS — THE SKULL-REAPER (+1000 pts)
      const hp = Math.round(1150 * scaleMult);
      state.enemies.push({
        type: 'boss',
        isBoss: true,
        tier: 'heavy',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        z: 0,
        radius: 30,
        hp,
        maxHp: hp,
        hpTrail: hp,
        enraged: false,
        speed: 156,
        facing: 1,
        spawnTimer: spawnDur,
        maxSpawnTimer: spawnDur,
        aiState: 'stalk',
        aiTimer: 0.8,
        windupDuration: 0.64,
        attackCooldown: 0.8,
        strikeAngle: 0,
        leapTargetX: pos.x,
        leapTargetY: pos.y,
        leapStartX: pos.x,
        leapStartY: pos.y,
        leapDuration: 0.68,
        smashChainsLeft: 0,
        lastMove: '',
        hitDone: false,
        parryable: false,
        staggerTimer: 0,
        staggerImmuneTimer: 0,
        hurtFlash: 0,
        animTime: 0
      });
      ui.bossHud.classList.remove('hidden');
      ui.bossHpFill.style.width = '100%';
      ui.bossHpTrail.style.width = '100%';
    }

    spawnPixels(pos.x, pos.y, 6, '#e02443', 80);
  }

  // --------------------------------------------------------------------------
  // 9. SIMPLIFIED SCORING, LOW-NOISE PIXEL PARTICLES & COMBAT RESOLUTION
  // --------------------------------------------------------------------------
  function addShake(amount) {
    state.shake = Math.max(state.shake, Math.min(6, amount));
  }

  function addHitstop(duration) {
    state.hitstop = Math.max(state.hitstop, duration);
  }

  function subtleFlash(color, opacity = 0.22) {
    ui.flash.style.background = color;
    ui.flash.style.opacity = String(opacity);
    setTimeout(() => {
      ui.flash.style.opacity = '0';
    }, 60);
  }

  function spawnText(x, y, text, color = '#f2eadf', size = 12) {
    state.floatingTexts.push({
      x: Math.round(x + rand(-6, 6)),
      y: Math.round(y - 14),
      vy: -38,
      text,
      color,
      size,
      life: 0.55,
      maxLife: 0.55
    });
  }

  // Low-noise crisp integer pixel sparks (capped & clean)
  function spawnPixels(x, y, count, color, speed = 150, angleCenter = null, spread = Math.PI) {
    if (state.particles.length > 90) count = Math.min(count, 3);
    for (let i = 0; i < count; i++) {
      const ang = angleCenter === null ? rand(0, TAU) : angleCenter + rand(-spread, spread);
      const spd = rand(speed * 0.3, speed);
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: Math.random() < 0.35 ? 4 : 2,
        color,
        life: rand(0.16, 0.32),
        maxLife: 0.32
      });
    }
  }

  function advanceStreak() {
    state.combo++;
    if (state.combo > state.maxStreak) state.maxStreak = state.combo;
    const mult = getScoreMultiplier(state.combo);
    if (mult > state.maxCombo) state.maxCombo = mult;
    state.comboTimer = 4.5;
  }

  function awardPoints(basePoints, x, y, showPopup = true) {
    const mult = getScoreMultiplier(state.combo);
    const pts = basePoints * mult;
    state.score += pts;
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      safeSetStorage('blood_crescent_best', state.bestScore);
    }
    if (showPopup) {
      spawnText(x, y - 10, `+${pts}`, '#f4cc7a', 12);
    }
    return pts;
  }

  function triggerPerfectParry(sourceX, sourceY, attacker = null) {
    sfx.parry();
    state.parriesLanded++;
    addHitstop(0.065);
    addShake(4);

    player.dashStamina = Math.min(player.maxDash, player.dashStamina + 1.5);
    player.blood = Math.min(player.maxBlood, player.blood + 28);
    const heal = Math.min(4, player.maxHp - player.hp);
    if (heal > 0) player.hp += heal;

    player.empowered = true;
    player.parryTimer = 0.08;
    player.parryDeflectGrace = 0.16;
    player.parryCooldown = 0;
    player.iframes = Math.max(player.iframes, 0.35);

    const mx = (player.x + sourceX) * 0.5;
    const my = (player.y + sourceY) * 0.5;
    spawnPixels(mx, my, 10, '#7df4ff', 210);
    state.shockwaves.push({
      x: mx,
      y: my,
      r: 12,
      maxR: 96,
      color: '#7df4ff',
      width: 2,
      life: 0.2,
      maxLife: 0.2,
      friendly: true,
      damage: 0
    });

    if (attacker && (!attacker.isBoss || (attacker.staggerImmuneTimer || 0) <= 0)) {
      attacker.aiState = 'stagger';
      attacker.staggerTimer = attacker.isBoss ? 1.35 : attacker.type === 'wraith' ? 2.6 : 2.1;
      if (attacker.isBoss) attacker.staggerImmuneTimer = 2.6;
      attacker.parryable = false;
      attacker.hitDone = true;
      const pushAng = Math.atan2(attacker.y - player.y, attacker.x - player.x);
      const pushSpd = attacker.isBoss ? 150 : 310;
      attacker.vx = Math.cos(pushAng) * pushSpd;
      attacker.vy = Math.sin(pushAng) * pushSpd;
    }

    for (const e of state.enemies) {
      if (e === attacker || (e.isBoss && (e.staggerImmuneTimer || 0) > 0)) continue;
      if (Math.hypot(e.x - player.x, e.y - player.y) < 95) {
        e.aiState = 'stagger';
        e.staggerTimer = Math.max(e.staggerTimer, e.isBoss ? 0.95 : 1.5);
        if (e.isBoss) e.staggerImmuneTimer = 2.4;
        e.parryable = false;
      }
    }

    advanceStreak();
    awardPoints(SCORE_VALUES.parry, player.x, player.y - 16, true);
  }

  function damagePlayer(amount, srcX, srcY, canParry = true, attacker = null) {
    if (state.mode !== 'playing') return false;

    if (canParry && (player.parryTimer > 0 || player.parryDeflectGrace > 0)) {
      if (player.parryDeflectGrace <= 0) {
        triggerPerfectParry(srcX, srcY, attacker);
      } else if (attacker && !attacker.isBoss) {
        attacker.aiState = 'stagger';
        attacker.staggerTimer = 1.5;
        attacker.parryable = false;
      }
      return false;
    }

    if (player.iframes > 0) return false;

    player.hp = Math.max(0, player.hp - amount);
    player.iframes = 0.55;
    player.hurtFlash = 0.2;
    state.combo = 0;
    state.comboTimer = 0;

    sfx.hurt();
    addShake(5);
    addHitstop(0.04);
    subtleFlash('rgba(190, 14, 34, 0.28)', 0.85);
    spawnPixels(player.x, player.y, 8, '#ff4f6d', 170);
    spawnText(player.x, player.y - 10, `-${Math.round(amount)}`, '#ff4f6d', 12);

    const kbAng = Math.atan2(player.y - srcY, player.x - srcX);
    player.vx += Math.cos(kbAng) * 230;
    player.vy += Math.sin(kbAng) * 230;

    if (player.hp <= 0) {
      endRun(false);
    }
    return true;
  }

  function damageEnemy(enemy, rawDamage, knockback, hitAngle, options = {}) {
    if (enemy.dead) return;
    const staggeredMult = enemy.aiState === 'stagger' ? (enemy.isBoss ? 1.4 : 1.5) : 1.0;
    const dmg = Math.round(rawDamage * staggeredMult);
    enemy.hp -= dmg;
    enemy.hurtFlash = 0.12;

    if (!options.noBloodGain) {
      player.blood = Math.min(player.maxBlood, player.blood + (options.bloodGain ?? 6));
    }

    const kbResist = enemy.isBoss ? 0.16 : enemy.type === 'knight' ? 0.5 : 1.0;
    enemy.vx += Math.cos(hitAngle) * knockback * kbResist;
    enemy.vy += Math.sin(hitAngle) * knockback * kbResist;

    if (options.forceStagger && (!enemy.isBoss || enemy.aiState !== 'leap_air')) {
      enemy.aiState = 'stagger';
      enemy.staggerTimer = Math.max(enemy.staggerTimer, enemy.isBoss ? 0.8 : 1.25);
      enemy.parryable = false;
    }

    const heavy = options.heavy || staggeredMult > 1.0;
    sfx.hit(heavy);
    if (heavy) {
      addHitstop(0.038);
      addShake(3.5);
    } else {
      addHitstop(0.016);
    }

    spawnPixels(enemy.x, enemy.y - 8, heavy ? 7 : 4, options.cyan ? '#7df4ff' : '#ff4f6d', heavy ? 190 : 135, hitAngle, 0.75);
    advanceStreak();

    if (enemy.hp <= 0) {
      killEnemy(enemy);
    } else {
      const col = options.cyan ? '#7df4ff' : staggeredMult > 1 ? '#f4cc7a' : '#f2eadf';
      spawnText(enemy.x, enemy.y - enemy.radius, `${dmg}`, col, 12);
    }
  }

  function killEnemy(enemy) {
    if (enemy.dead) return;
    enemy.dead = true;
    state.kills++;
    player.blood = Math.min(player.maxBlood, player.blood + (enemy.isBoss ? 50 : 9));

    stampPixelBlood(enemy.x, enemy.y, enemy.isBoss ? 10 : 4);
    spawnPixels(enemy.x, enemy.y - 8, enemy.isBoss ? 22 : 9, '#e02443', enemy.isBoss ? 240 : 165);

    // Cinder Alchemist signature mechanic: drops an unstable volatile flask on death!
    if (enemy.type === 'bomber') {
      state.mortars.push({
        startX: enemy.x,
        startY: enemy.y,
        x: enemy.x,
        y: enemy.y,
        targetX: enemy.x,
        targetY: enemy.y,
        z: 6,
        elapsed: 0,
        duration: 0.75,
        blastRadius: 68,
        playerDamage: 14,
        enemyDamage: 46,
        droppedOnDeath: true
      });
    }

    const basePts = SCORE_VALUES[enemy.type] || 100;
    awardPoints(basePts, enemy.x, enemy.y - 12, true);

    if (enemy.isBoss) {
      sfx.bossSlam();
      addHitstop(0.11);
      addShake(6);
      ui.bossHud.classList.add('hidden');
    } else {
      addHitstop(0.025);
    }
  }

  // --------------------------------------------------------------------------
  // 10. PLAYER ACTIONS: DASH, PARRY, BLOOD SWEEP, SLASH COMBO & CRIMSON WAVE
  // --------------------------------------------------------------------------
  function tryStartDash() {
    if (player.dashStamina < 1 || player.dashTimer > 0) return false;
    if (player.attackState === 'blood_sweep') return false;

    player.dashStamina -= 1;
    player.dashTimer = 0.19;
    player.postDashWindow = 0.22;
    player.iframes = Math.max(player.iframes, 0.24);
    player.attackState = 'none';
    player.parryTimer = 0;
    player.parryActiveElapsed = 0;
    input.lmbQueued = 0;
    input.freshSlashQueued = 0;

    const { mx, my, mag } = getMovementVector();
    if (mag > 0.1) {
      const len = Math.hypot(mx, my) || 1;
      player.dashDirX = mx / len;
      player.dashDirY = my / len;
    } else {
      player.dashDirX = Math.cos(player.aimAngle);
      player.dashDirY = Math.sin(player.aimAngle);
    }
    player.facing = player.dashDirX >= 0 ? 1 : -1;

    sfx.dash();
    spawnPixels(player.x, player.y, 6, '#e02443', 130, Math.atan2(-player.dashDirY, -player.dashDirX), 0.6);
    spawnAfterImage();
    return true;
  }

  function spawnAfterImage() {
    const frames = atlas.tinted.player_dash?.crimson;
    if (!frames || !frames.length) return;
    state.afterImages.push({
      x: player.x,
      y: player.y,
      facing: player.facing,
      spr: frames[0],
      life: 0.2,
      maxLife: 0.2
    });
  }

  function tryStartParry() {
    if (player.parryTimer > 0 || player.parryCooldown > 0) return false;
    if (player.attackState === 'blood_sweep') return false;

    if (input.mode !== 'mouse') {
      const threat = findAssistedTarget(player.aimAngle, 220, Math.PI, true);
      if (threat) {
        player.aimAngle = Math.atan2(threat.y - player.y, threat.x - player.x);
        player.facing = Math.cos(player.aimAngle) >= 0 ? 1 : -1;
      }
    }

    player.attackState = 'none';
    player.dashTimer = 0;
    player.parryTimer = 0.28;
    player.parryActiveElapsed = 0;
    player.parryCooldown = 0.48;
    input.lmbQueued = 0;
    input.freshSlashQueued = 0;

    sfx.parryStance();
    checkProjectileParry();
    return true;
  }

  function checkProjectileParry() {
    if (player.parryTimer <= 0 && player.parryDeflectGrace <= 0) return;
    for (const p of state.projectiles) {
      if (p.friendly || p.dead) continue;
      if (Math.hypot(p.x - player.x, p.y - player.y) <= player.radius + p.radius + 42) {
        p.friendly = true;
        p.deflected = true;
        let targetAng = player.aimAngle;
        if (p.owner && !p.owner.dead) {
          targetAng = Math.atan2(p.owner.y - p.y, p.owner.x - p.x);
        }
        const spd = Math.max(520, Math.hypot(p.vx, p.vy) * 1.8);
        p.vx = Math.cos(targetAng) * spd;
        p.vy = Math.sin(targetAng) * spd;
        p.damage = Math.round(p.damage * 3.0);
        p.life = 2.0;

        if (player.parryDeflectGrace <= 0) {
          const nearOwner =
            p.owner && !p.owner.dead && Math.hypot(p.owner.x - player.x, p.owner.y - player.y) <= 145
              ? p.owner
              : null;
          triggerPerfectParry(p.x, p.y, nearOwner);
        } else {
          spawnPixels(p.x, p.y, 5, '#7df4ff', 150);
        }
      }
    }
  }

  function tryStartBloodSweep() {
    if (player.blood < 50 || player.attackState === 'blood_sweep') return false;

    player.blood -= 50;
    player.dashTimer = 0;
    player.parryTimer = 0;
    player.attackState = 'blood_sweep';
    player.stateTimer = 0.36;
    player.iframes = Math.max(player.iframes, 0.4);
    player.hitSet.clear();

    sfx.bloodSweep();
    addHitstop(0.045);
    addShake(5);

    for (let i = 0; i < 4; i++) {
      state.slashArcs.push({
        x: player.x,
        y: player.y,
        followPlayer: true,
        angle: (i * TAU) / 4,
        spinSpeed: 12,
        radius: 86,
        heavy: true,
        life: 0.36,
        maxLife: 0.36
      });
    }

    state.shockwaves.push({
      x: player.x,
      y: player.y,
      r: 24,
      maxR: 176,
      color: '#ff4f6d',
      width: 3,
      life: 0.3,
      maxLife: 0.3,
      friendly: true,
      damage: 0
    });

    for (const p of state.projectiles) {
      if (!p.friendly && Math.hypot(p.x - player.x, p.y - player.y) < 180) {
        p.dead = true;
        spawnPixels(p.x, p.y, 4, '#ff4f6d', 100);
      }
    }

    let cleavedCount = 0;
    for (const e of state.enemies) {
      if (e.dead || (e.isBoss && e.z > 28)) continue;
      if (Math.hypot(e.x - player.x, e.y - player.y) <= 176 + e.radius) {
        cleavedCount++;
        const ang = Math.atan2(e.y - player.y, e.x - player.x);
        damageEnemy(e, 66, 380, ang, {
          heavy: true,
          forceStagger: !e.isBoss,
          noBloodGain: true
        });
      }
    }

    const actualHeal = Math.min(Math.min(10, cleavedCount * 2), player.maxHp - player.hp);
    if (actualHeal > 0) {
      player.hp += actualHeal;
      spawnText(player.x, player.y - 20, `+${Math.round(actualHeal)} HP`, '#7df4a8', 12);
    }
    return true;
  }

  function fireCrimsonWave(angle) {
    player.empowered = false;
    sfx.slash(3);
    addShake(3);

    state.projectiles.push({
      kind: 'crimson_wave',
      friendly: true,
      pierce: true,
      hitIds: new Set(),
      x: player.x + Math.cos(angle) * 24,
      y: player.y + Math.sin(angle) * 24,
      vx: Math.cos(angle) * 620,
      vy: Math.sin(angle) * 620,
      angle,
      radius: 28,
      damage: 56,
      knockback: 320,
      life: 1.1,
      maxLife: 1.1
    });
  }

  function tryStartSlash() {
    if (player.attackState === 'windup' || player.attackState === 'active' || player.attackState === 'blood_sweep') {
      return false;
    }
    if (player.parryTimer > 0 && !(input.freshSlashQueued > 0 && player.parryActiveElapsed >= 0.09)) {
      return false;
    }
    if (player.dashTimer > 0 && !(input.freshSlashQueued > 0 && player.dashTimer < 0.13)) {
      return false;
    }

    updateAiming();
    player.parryTimer = 0;
    player.parryActiveElapsed = 0;
    input.freshSlashQueued = 0;
    const angle = player.aimAngle;
    player.attackAngle = angle;
    player.facing = Math.cos(angle) >= 0 ? 1 : -1;
    player.hitSet.clear();

    if (player.dashTimer > 0 || player.postDashWindow > 0) {
      player.dashTimer = 0;
      player.postDashWindow = 0;
      player.comboStage = 4;
      player.attackState = 'active';
      player.stateTimer = 0.16;
      player.vx = Math.cos(angle) * 620;
      player.vy = Math.sin(angle) * 620;

      sfx.slash(2);
      state.slashArcs.push({
        x: player.x,
        y: player.y,
        followPlayer: true,
        isThrust: true,
        angle,
        radius: 44,
        life: 0.17,
        maxLife: 0.17
      });

      if (player.empowered) fireCrimsonWave(angle);
      return true;
    }

    if (player.comboResetTimer > 0 && player.comboStage >= 1 && player.comboStage < 3) {
      player.comboStage++;
    } else {
      player.comboStage = 1;
    }

    const st = player.comboStage;
    player.attackState = 'windup';
    player.stateTimer = st === 1 ? 0.045 : st === 2 ? 0.06 : 0.1;

    if (player.empowered) {
      fireCrimsonWave(angle);
    }
    return true;
  }

  function activatePlayerSlashHitbox() {
    const st = player.comboStage;
    const ang = player.attackAngle;
    sfx.slash(st === 4 ? 2 : st);

    const lunge = st === 1 ? 180 : st === 2 ? 230 : 420;
    player.vx = Math.cos(ang) * lunge;
    player.vy = Math.sin(ang) * lunge;

    if (st === 3) addShake(4);

    state.slashArcs.push({
      x: player.x,
      y: player.y,
      followPlayer: true,
      angle: ang,
      flipY: st === 2 ? -1 : 1,
      radius: st === 1 ? 40 : st === 2 ? 46 : 56,
      heavy: st === 3,
      life: st === 3 ? 0.22 : 0.16,
      maxLife: st === 3 ? 0.22 : 0.16
    });
  }

  function evaluateActiveMeleeHits() {
    const st = player.comboStage;
    const ang = player.attackAngle;
    const reach = st === 1 ? 82 : st === 2 ? 96 : st === 3 ? 116 : 110;
    const halfArc = st === 1 ? 1.1 : st === 2 ? 1.45 : st === 3 ? 1.7 : 0.7;
    const dmg = st === 1 ? 20 : st === 2 ? 28 : st === 3 ? 46 : 34;
    const kb = st === 1 ? 170 : st === 2 ? 230 : st === 3 ? 390 : 270;

    for (const e of state.enemies) {
      if (e.dead || player.hitSet.has(e)) continue;
      if (e.isBoss && e.z > 28) continue;

      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > reach + e.radius) continue;

      const diff = Math.abs(normAngle(Math.atan2(dy, dx) - ang));
      if (dist < e.radius + 18 || diff <= halfArc) {
        player.hitSet.add(e);
        damageEnemy(e, dmg, kb, ang, {
          heavy: st === 3 || st === 4,
          forceStagger: st === 3 && !e.isBoss,
          bloodGain: st === 3 ? 10 : st === 4 ? 9 : 6
        });
      }
    }

    if (st === 3) {
      for (const p of state.projectiles) {
        if (p.friendly || p.dead) continue;
        const dx = p.x - player.x;
        const dy = p.y - player.y;
        if (Math.hypot(dx, dy) <= reach + 14 && Math.abs(normAngle(Math.atan2(dy, dx) - ang)) <= halfArc) {
          p.dead = true;
          spawnPixels(p.x, p.y, 4, '#ff4f6d', 110);
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 11. COLLISIONS & AI FOR ALL 5 ENEMY ARCHETYPES + SKULL-REAPER BOSS
  // --------------------------------------------------------------------------
  function resolveArenaBoundsAndPillars(ent) {
    const minX = ARENA.wallPad + ent.radius;
    const maxX = ARENA.w - ARENA.wallPad - ent.radius;
    const minY = ARENA.wallPad + ent.radius;
    const maxY = ARENA.h - ARENA.wallPad - ent.radius;
    ent.x = clamp(ent.x, minX, maxX);
    ent.y = clamp(ent.y, minY, maxY);

    if (ent.z && ent.z > 20) return false;

    let hitPillar = false;
    for (const pil of ARENA.pillars) {
      const dx = ent.x - pil.x;
      const dy = ent.y - pil.y;
      const dist = Math.hypot(dx, dy);
      const minD = ent.radius + pil.r;
      if (dist < minD && dist > 0.001) {
        const push = minD - dist;
        ent.x += (dx / dist) * push;
        ent.y += (dy / dist) * push;
        hitPillar = true;
      }
    }
    return hitPillar;
  }

  function updateEnemies(dt) {
    let anyParryWindowNear = false;

    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (e.dead) continue;

      e.animTime += dt;
      if (e.hurtFlash > 0) e.hurtFlash = Math.max(0, e.hurtFlash - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      if (e.staggerImmuneTimer > 0) e.staggerImmuneTimer = Math.max(0, e.staggerImmuneTimer - dt);

      if (e.spawnTimer > 0) {
        e.spawnTimer = Math.max(0, e.spawnTimer - dt);
        e.facing = player.x >= e.x ? 1 : -1;
        if (e.isBoss) e.hpTrail = lerp(e.hpTrail, Math.max(0, e.hp), Math.min(1, dt * 4.5));
        continue;
      }

      if (e.isBoss) updateBossAI(e, dt);
      else if (e.type === 'ghoul') updateGhoulAI(e, dt);
      else if (e.type === 'knight') updateKnightAI(e, dt);
      else if (e.type === 'acolyte') updateAcolyteAI(e, dt);
      else if (e.type === 'bomber') updateBomberAI(e, dt);
      else if (e.type === 'wraith') updateWraithAI(e, dt);

      for (let j = i + 1; j < state.enemies.length; j++) {
        const o = state.enemies[j];
        if (o.dead || e.z > 20 || o.z > 20) continue;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const d = Math.hypot(dx, dy);
        const minD = e.radius + o.radius + 4;
        if (d < minD && d > 0.01) {
          const push = (minD - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          if (!e.isBoss) { e.x += nx * push; e.y += ny * push; }
          if (!o.isBoss) { o.x -= nx * push; o.y -= ny * push; }
        }
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;
      const damp = Math.exp(-8.5 * dt);
      e.vx *= damp;
      e.vy *= damp;

      const hitPillar = resolveArenaBoundsAndPillars(e);

      // Iron Halberdier signature counterplay: crashing charge into a pillar stuns him!
      if (hitPillar && e.type === 'knight' && e.aiState === 'strike') {
        e.aiState = 'stagger';
        e.staggerTimer = 2.1;
        e.parryable = false;
        e.vx = -e.vx * 0.35;
        e.vy = -e.vy * 0.35;
        e.hp -= 30;
        e.hurtFlash = 0.16;
        sfx.hit(true);
        addShake(4);
        spawnPixels(e.x, e.y, 8, '#f4cc7a', 160);
        spawnText(e.x, e.y - 22, 'CRASH -30', '#f4cc7a', 12);
        if (e.hp <= 0) killEnemy(e);
      }

      if (e.parryable && Math.hypot(e.x - player.x, e.y - player.y) < 245) {
        anyParryWindowNear = true;
      }
    }

    for (const p of state.projectiles) {
      if (!p.friendly && !p.dead && Math.hypot(p.x - player.x, p.y - player.y) < 150) {
        anyParryWindowNear = true;
      }
    }

    state.parryAlertActive = anyParryWindowNear;
    state.enemies = state.enemies.filter((e) => !e.dead);
  }

  // 1. Ghoul Thrall (Light melee skirmisher)
  function updateGhoulAI(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy);
    const toPlayer = Math.atan2(dy, dx);

    if (e.aiState === 'stagger') {
      e.parryable = false;
      e.staggerTimer -= dt;
      if (e.staggerTimer <= 0) e.aiState = 'chase';
      return;
    }

    if (e.aiState === 'chase') {
      e.facing = dx >= 0 ? 1 : -1;
      const flank = toPlayer + e.strafeSeed * (dist < 150 ? 0.34 : 0.16);
      e.x += Math.cos(flank) * e.speed * dt;
      e.y += Math.sin(flank) * e.speed * dt;

      if (dist < 74 && e.attackCooldown <= 0) {
        e.aiState = 'windup';
        e.windupDuration = 0.42;
        e.aiTimer = 0.42;
        e.strikeAngle = toPlayer;
        e.hitDone = false;
      }
    } else if (e.aiState === 'windup') {
      e.aiTimer -= dt;
      if (e.aiTimer > 0.22) {
        e.strikeAngle = toPlayer;
        e.facing = dx >= 0 ? 1 : -1;
        e.x += Math.cos(toPlayer) * 42 * dt;
        e.y += Math.sin(toPlayer) * 42 * dt;
      }
      e.parryable = e.aiTimer < 0.24;
      if (e.aiTimer <= 0) {
        e.aiState = 'strike';
        e.aiTimer = 0.16;
        e.parryable = true;
        e.vx = Math.cos(e.strikeAngle) * 410;
        e.vy = Math.sin(e.strikeAngle) * 410;
      }
    } else if (e.aiState === 'strike') {
      e.aiTimer -= dt;
      if (!e.hitDone && dist <= e.radius + player.radius + 18) {
        e.hitDone = true;
        damagePlayer(12, e.x, e.y, true, e);
      }
      if (e.aiTimer <= 0) {
        e.parryable = false;
        e.aiState = 'recover';
        e.aiTimer = 0.42;
        e.attackCooldown = rand(0.75, 1.3);
      }
    } else if (e.aiState === 'recover') {
      e.aiTimer -= dt;
      if (e.aiTimer <= 0) e.aiState = 'chase';
    }
  }

  // 2. Iron Halberdier (Heavy armored charger)
  function updateKnightAI(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy);
    const toPlayer = Math.atan2(dy, dx);

    if (e.aiState === 'stagger') {
      e.parryable = false;
      e.staggerTimer -= dt;
      if (e.staggerTimer <= 0) e.aiState = 'chase';
      return;
    }

    if (e.aiState === 'chase') {
      e.facing = dx >= 0 ? 1 : -1;
      const moveAng = dist > 180 ? toPlayer : toPlayer + e.strafeSeed * 0.9;
      e.x += Math.cos(moveAng) * e.speed * dt;
      e.y += Math.sin(moveAng) * e.speed * dt;

      if (dist < 225 && e.attackCooldown <= 0) {
        e.aiState = 'windup';
        e.windupDuration = 0.72;
        e.aiTimer = 0.72;
        e.strikeAngle = toPlayer;
        e.hitDone = false;
        sfx.heavyWarn();
      }
    } else if (e.aiState === 'windup') {
      e.aiTimer -= dt;
      if (e.aiTimer > 0.32) {
        e.strikeAngle = toPlayer;
        e.facing = dx >= 0 ? 1 : -1;
      }
      e.parryable = e.aiTimer < 0.27;
      if (e.aiTimer <= 0) {
        e.aiState = 'strike';
        e.aiTimer = 0.25;
        e.parryable = true;
        e.vx = Math.cos(e.strikeAngle) * 650;
        e.vy = Math.sin(e.strikeAngle) * 650;
        sfx.dash();
      }
    } else if (e.aiState === 'strike') {
      e.aiTimer -= dt;
      if (!e.hitDone && dist <= e.radius + player.radius + 22) {
        e.hitDone = true;
        damagePlayer(25, e.x, e.y, true, e);
      }
      if (e.aiTimer <= 0) {
        e.parryable = false;
        e.aiState = 'recover';
        e.aiTimer = 0.72;
        e.attackCooldown = rand(1.4, 2.2);
      }
    } else if (e.aiState === 'recover') {
      e.aiTimer -= dt;
      if (e.aiTimer <= 0) e.aiState = 'chase';
    }
  }

  // 3. Sanguine Acolyte (Assembles 1-3 visible blood diamonds above staff, then fires)
  function updateAcolyteAI(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy);
    const toPlayer = Math.atan2(dy, dx);

    if (e.aiState === 'stagger') {
      e.parryable = false;
      e.staggerTimer -= dt;
      if (e.staggerTimer <= 0) e.aiState = 'orbit';
      return;
    }

    e.facing = dx >= 0 ? 1 : -1;

    if (e.aiState === 'orbit') {
      let radial = 0;
      if (dist < 250) radial = -1;
      else if (dist > 360) radial = 1;
      const moveX = Math.cos(toPlayer) * radial - Math.sin(toPlayer) * e.strafeSeed * 0.85;
      const moveY = Math.sin(toPlayer) * radial + Math.cos(toPlayer) * e.strafeSeed * 0.85;
      const len = Math.hypot(moveX, moveY) || 1;
      e.x += (moveX / len) * e.speed * dt;
      e.y += (moveY / len) * e.speed * dt;

      if (e.attackCooldown <= 0) {
        e.aiState = 'windup';
        e.windupDuration = 0.72;
        e.aiTimer = 0.72;
        e.volleyCount = state.waveIndex >= 3 ? 3 : state.waveIndex === 2 ? 2 : 1;
        e.strikeAngle = toPlayer;
      }
    } else if (e.aiState === 'windup') {
      e.aiTimer -= dt;
      if (e.aiTimer > 0.18) e.strikeAngle = toPlayer;
      if (e.aiTimer <= 0) {
        const count = e.volleyCount || 1;
        const spd = count === 1 ? 290 : 278;
        for (let k = 0; k < count; k++) {
          const offset = count === 1 ? 0 : count === 2 ? (k - 0.5) * 0.28 : (k - 1) * 0.24;
          const ang = e.strikeAngle + offset;
          state.projectiles.push({
            kind: 'orb',
            friendly: false,
            owner: e,
            x: e.x + Math.cos(ang) * 18,
            y: e.y + Math.sin(ang) * 18,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            angle: ang,
            radius: 11,
            damage: 15,
            life: 3.3,
            maxLife: 3.3
          });
        }
        e.aiState = 'orbit';
        e.attackCooldown = rand(1.9, 2.8);
      }
    }
  }

  // 4. Cinder Alchemist (Lobs arcing volatile mortar flasks; unparryable amber zone)
  function updateBomberAI(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy);
    const toPlayer = Math.atan2(dy, dx);

    if (e.aiState === 'stagger') {
      e.parryable = false;
      e.staggerTimer -= dt;
      if (e.staggerTimer <= 0) e.aiState = 'keep_range';
      return;
    }

    e.facing = dx >= 0 ? 1 : -1;

    if (e.aiState === 'keep_range') {
      let radial = 0;
      if (dist < 220) radial = -1;
      else if (dist > 340) radial = 1;
      const moveX = Math.cos(toPlayer) * radial - Math.sin(toPlayer) * e.strafeSeed * 0.7;
      const moveY = Math.sin(toPlayer) * radial + Math.cos(toPlayer) * e.strafeSeed * 0.7;
      const len = Math.hypot(moveX, moveY) || 1;
      e.x += (moveX / len) * e.speed * dt;
      e.y += (moveY / len) * e.speed * dt;

      if (e.attackCooldown <= 0 && dist < 430) {
        e.aiState = 'windup';
        e.windupDuration = 0.58;
        e.aiTimer = 0.58;
        e.targetX = clamp(player.x + player.vx * 0.18, ARENA.wallPad + 48, ARENA.w - ARENA.wallPad - 48);
        e.targetY = clamp(player.y + player.vy * 0.18, ARENA.wallPad + 48, ARENA.h - ARENA.wallPad - 48);
      }
    } else if (e.aiState === 'windup') {
      e.aiTimer -= dt;
      if (e.aiTimer > 0.22) {
        e.targetX = lerp(e.targetX, clamp(player.x, ARENA.wallPad + 48, ARENA.w - ARENA.wallPad - 48), dt * 4);
        e.targetY = lerp(e.targetY, clamp(player.y, ARENA.wallPad + 48, ARENA.h - ARENA.wallPad - 48), dt * 4);
      }
      if (e.aiTimer <= 0) {
        state.mortars.push({
          startX: e.x,
          startY: e.y - 12,
          x: e.x,
          y: e.y - 12,
          targetX: e.targetX,
          targetY: e.targetY,
          z: 14,
          elapsed: 0,
          duration: 0.86,
          blastRadius: 62,
          playerDamage: 20,
          enemyDamage: 0,
          droppedOnDeath: false
        });
        e.aiState = 'recover';
        e.aiTimer = 0.45;
        e.attackCooldown = rand(2.2, 3.2);
      }
    } else if (e.aiState === 'recover') {
      e.aiTimer -= dt;
      if (e.aiTimer <= 0) e.aiState = 'keep_range';
    }
  }

  // 5. Wraith Stalker (Shadow-blinks behind/beside player, twin cyan X-dagger scissor strike)
  function updateWraithAI(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy);
    const toPlayer = Math.atan2(dy, dx);

    if (e.aiState === 'stagger') {
      e.parryable = false;
      e.staggerTimer -= dt;
      if (e.staggerTimer <= 0) e.aiState = 'prowl';
      return;
    }

    if (e.blinkCooldown > 0) e.blinkCooldown -= dt;

    if (e.aiState === 'prowl') {
      e.facing = dx >= 0 ? 1 : -1;
      const flank = toPlayer + e.strafeSeed * 0.85;
      e.x += Math.cos(flank) * e.speed * dt;
      e.y += Math.sin(flank) * e.speed * dt;

      // Shadow-blink to player's flank when ready!
      if (e.blinkCooldown <= 0 && dist > 110 && dist < 380) {
        const oldX = e.x;
        const oldY = e.y;
        const behindAng = player.aimAngle + Math.PI + e.strafeSeed * 0.7;
        e.x = clamp(player.x + Math.cos(behindAng) * 86, ARENA.wallPad + 36, ARENA.w - ARENA.wallPad - 36);
        e.y = clamp(player.y + Math.sin(behindAng) * 86, ARENA.wallPad + 36, ARENA.h - ARENA.wallPad - 36);
        resolveArenaBoundsAndPillars(e);

        state.blinkTrails.push({
          x0: oldX,
          y0: oldY - 12,
          x1: e.x,
          y1: e.y - 12,
          life: 0.28,
          maxLife: 0.28
        });
        spawnPixels(oldX, oldY - 10, 6, '#d8ced6', 120);
        spawnPixels(e.x, e.y - 10, 6, '#ff4f6d', 120);
        sfx.blink();

        e.blinkCooldown = rand(3.0, 4.2);
        e.aiState = 'windup';
        e.windupDuration = 0.56;
        e.aiTimer = 0.56;
        e.strikeAngle = Math.atan2(player.y - e.y, player.x - e.x);
        e.facing = Math.cos(e.strikeAngle) >= 0 ? 1 : -1;
        e.hitDone = false;
      } else if (dist < 84 && e.attackCooldown <= 0) {
        e.aiState = 'windup';
        e.windupDuration = 0.54;
        e.aiTimer = 0.54;
        e.strikeAngle = toPlayer;
        e.facing = dx >= 0 ? 1 : -1;
        e.hitDone = false;
      }
    } else if (e.aiState === 'windup') {
      e.aiTimer -= dt;
      if (e.aiTimer > 0.25) {
        e.strikeAngle = toPlayer;
        e.facing = dx >= 0 ? 1 : -1;
      }
      e.parryable = e.aiTimer < 0.26;
      if (e.aiTimer <= 0) {
        e.aiState = 'strike';
        e.aiTimer = 0.18;
        e.parryable = true;
        e.vx = Math.cos(e.strikeAngle) * 520;
        e.vy = Math.sin(e.strikeAngle) * 520;
        sfx.slash(1);
      }
    } else if (e.aiState === 'strike') {
      e.aiTimer -= dt;
      if (!e.hitDone && dist <= e.radius + player.radius + 22) {
        e.hitDone = true;
        damagePlayer(18, e.x, e.y, true, e);
      }
      if (e.aiTimer <= 0) {
        e.parryable = false;
        e.aiState = 'recover';
        e.aiTimer = 0.5;
        e.attackCooldown = rand(1.1, 1.8);
      }
    } else if (e.aiState === 'recover') {
      e.aiTimer -= dt;
      if (e.aiTimer <= 0) e.aiState = 'prowl';
    }
  }

  // Wave 5 Boss: The Skull-Reaper
  function updateBossAI(b, dt) {
    b.hpTrail = lerp(b.hpTrail, Math.max(0, b.hp), Math.min(1, dt * 4.5));
    if (!b.enraged && b.hp <= b.maxHp * 0.55) {
      b.enraged = true;
      b.speed = 186;
      if (b.aiState === 'stagger') {
        b.aiState = 'stalk';
        b.staggerTimer = 0;
        b.attackCooldown = 0.55;
      }
      b.staggerImmuneTimer = Math.max(b.staggerImmuneTimer, 1.4);
      sfx.bloodSweep();
      addShake(5);

      const pd = Math.hypot(player.x - b.x, player.y - b.y);
      if (pd < 135 && pd > 1) {
        const pa = Math.atan2(player.y - b.y, player.x - b.x);
        player.vx += Math.cos(pa) * 300;
        player.vy += Math.sin(pa) * 300;
      }
      state.shockwaves.push({
        x: b.x,
        y: b.y,
        r: 22,
        maxR: 210,
        color: '#e02443',
        width: 3,
        life: 0.4,
        maxLife: 0.4,
        friendly: true
      });
      spawnEnemy('ghoul', pickPerimeterSpawn());
      spawnEnemy('wraith', pickPerimeterSpawn());
    }

    const dx = player.x - b.x;
    const dy = player.y - b.y;
    const dist = Math.hypot(dx, dy);
    const toPlayer = Math.atan2(dy, dx);

    if (b.aiState === 'stagger') {
      b.parryable = false;
      b.staggerTimer -= dt;
      if (b.staggerTimer <= 0) {
        b.aiState = 'stalk';
        b.attackCooldown = 0.45;
      }
      return;
    }

    if (b.aiState === 'stalk') {
      b.facing = dx >= 0 ? 1 : -1;
      b.x += Math.cos(toPlayer) * b.speed * dt;
      b.y += Math.sin(toPlayer) * b.speed * dt;

      if (b.attackCooldown <= 0) {
        let pick;
        if (dist > 270 && b.lastMove !== 'leap') {
          pick = Math.random() < 0.65 ? 'leap' : 'sweep';
        } else {
          const pool = ['smash', 'sweep', 'leap'].filter((m) => m !== b.lastMove);
          pick = pool[Math.floor(Math.random() * pool.length)];
        }
        b.lastMove = pick;
        sfx.heavyWarn();

        if (pick === 'sweep') {
          b.aiState = 'sweep_windup';
          b.windupDuration = b.enraged ? 0.52 : 0.64;
          b.aiTimer = b.windupDuration;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        } else if (pick === 'leap') {
          b.aiState = 'leap_crouch';
          b.windupDuration = b.enraged ? 0.48 : 0.6;
          b.aiTimer = b.windupDuration;
          b.leapStartX = b.x;
          b.leapStartY = b.y;
          b.leapTargetX = clamp(player.x, ARENA.wallPad + 60, ARENA.w - ARENA.wallPad - 60);
          b.leapTargetY = clamp(player.y, ARENA.wallPad + 60, ARENA.h - ARENA.wallPad - 60);
        } else {
          b.aiState = 'smash_windup';
          b.smashChainsLeft = b.enraged ? 2 : 1;
          b.windupDuration = b.enraged ? 0.54 : 0.68;
          b.aiTimer = b.windupDuration;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        }
      }
    } else if (b.aiState === 'sweep_windup') {
      b.aiTimer -= dt;
      if (b.aiTimer > 0.22) {
        b.strikeAngle = toPlayer;
        b.facing = dx >= 0 ? 1 : -1;
      }
      b.parryable = b.aiTimer < 0.26;
      if (b.aiTimer <= 0) {
        b.aiState = 'sweep_act';
        b.aiTimer = 0.32;
        b.parryable = true;
        sfx.slash(3);
        b.vx = Math.cos(b.strikeAngle) * 270;
        b.vy = Math.sin(b.strikeAngle) * 270;

        const count = b.enraged ? 5 : 3;
        const step = 0.28;
        for (let k = 0; k < count; k++) {
          const ang = b.strikeAngle + (k - (count - 1) / 2) * step;
          state.projectiles.push({
            kind: 'boss_wave',
            friendly: false,
            owner: b,
            x: b.x + Math.cos(ang) * 32,
            y: b.y + Math.sin(ang) * 32,
            vx: Math.cos(ang) * (b.enraged ? 390 : 340),
            vy: Math.sin(ang) * (b.enraged ? 390 : 340),
            angle: ang,
            radius: 16,
            damage: 22,
            life: 2.7,
            maxLife: 2.7
          });
        }
      }
    } else if (b.aiState === 'sweep_act') {
      b.aiTimer -= dt;
      if (!b.hitDone && dist <= b.radius + player.radius + 52) {
        b.hitDone = true;
        damagePlayer(24, b.x, b.y, true, b);
      }
      if (b.aiTimer <= 0) {
        b.parryable = false;
        b.aiState = 'recover';
        b.aiTimer = b.enraged ? 0.45 : 0.62;
      }
    } else if (b.aiState === 'leap_crouch') {
      b.aiTimer -= dt;
      b.leapTargetX = lerp(b.leapTargetX, clamp(player.x, 110, ARENA.w - 110), dt * 3.5);
      b.leapTargetY = lerp(b.leapTargetY, clamp(player.y, 110, ARENA.h - 110), dt * 3.5);
      if (b.aiTimer <= 0) {
        b.aiState = 'leap_air';
        b.leapDuration = b.enraged ? 0.58 : 0.68;
        b.aiTimer = b.leapDuration;
        b.leapStartX = b.x;
        b.leapStartY = b.y;
        sfx.dash();
      }
    } else if (b.aiState === 'leap_air') {
      b.aiTimer -= dt;
      const t = clamp(1 - b.aiTimer / b.leapDuration, 0, 1);
      b.x = lerp(b.leapStartX, b.leapTargetX, t);
      b.y = lerp(b.leapStartY, b.leapTargetY, t);
      b.z = Math.sin(t * Math.PI) * 140;
      b.parryable = t > 0.78;

      if (b.aiTimer <= 0) {
        b.z = 0;
        b.parryable = false;
        sfx.bossSlam();
        addShake(6);

        if (Math.hypot(player.x - b.x, player.y - b.y) <= 86) {
          damagePlayer(28, b.x, b.y, true, b);
        }

        state.shockwaves.push({
          x: b.x,
          y: b.y,
          r: 34,
          maxR: b.enraged ? 255 : 210,
          color: '#ff4f6d',
          width: 3,
          life: 0.52,
          maxLife: 0.52,
          friendly: false,
          owner: b,
          damage: 18,
          hitPlayer: false
        });

        if (b.enraged) {
          for (let k = 0; k < 6; k++) {
            const ang = (k * TAU) / 6;
            state.projectiles.push({
              kind: 'orb',
              friendly: false,
              owner: b,
              x: b.x + Math.cos(ang) * 26,
              y: b.y + Math.sin(ang) * 26,
              vx: Math.cos(ang) * 275,
              vy: Math.sin(ang) * 275,
              angle: ang,
              radius: 11,
              damage: 15,
              life: 2.5,
              maxLife: 2.5
            });
          }
        }

        spawnPixels(b.x, b.y, 12, '#ff4f6d', 210);
        b.aiState = 'recover';
        b.aiTimer = b.enraged ? 0.48 : 0.68;
      }
    } else if (b.aiState === 'smash_windup') {
      b.aiTimer -= dt;
      if (b.aiTimer > 0.22) {
        b.strikeAngle = toPlayer;
        b.facing = dx >= 0 ? 1 : -1;
      }
      b.parryable = b.aiTimer < 0.27;
      if (b.aiTimer <= 0) {
        b.aiState = 'smash_act';
        b.aiTimer = 0.3;
        b.parryable = true;
        b.hitDone = false;
        sfx.bossSlam();
        addShake(5);
        b.vx = Math.cos(b.strikeAngle) * 360;
        b.vy = Math.sin(b.strikeAngle) * 360;

        state.projectiles.push({
          kind: 'boss_wave',
          friendly: false,
          owner: b,
          x: b.x + Math.cos(b.strikeAngle) * 40,
          y: b.y + Math.sin(b.strikeAngle) * 40,
          vx: Math.cos(b.strikeAngle) * 450,
          vy: Math.sin(b.strikeAngle) * 450,
          angle: b.strikeAngle,
          radius: 18,
          damage: 25,
          life: 2.2,
          maxLife: 2.2
        });
      }
    } else if (b.aiState === 'smash_act') {
      b.aiTimer -= dt;
      const hitX = b.x + Math.cos(b.strikeAngle) * 44;
      const hitY = b.y + Math.sin(b.strikeAngle) * 44;
      if (!b.hitDone && Math.hypot(player.x - hitX, player.y - hitY) <= 66) {
        b.hitDone = true;
        damagePlayer(30, b.x, b.y, true, b);
      }
      if (b.aiTimer <= 0) {
        b.parryable = false;
        b.smashChainsLeft--;
        if (b.smashChainsLeft > 0) {
          b.aiState = 'smash_windup';
          b.windupDuration = 0.4;
          b.aiTimer = 0.4;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        } else {
          b.aiState = 'recover';
          b.aiTimer = b.enraged ? 0.48 : 0.68;
        }
      }
    } else if (b.aiState === 'recover') {
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        b.aiState = 'stalk';
        b.attackCooldown = b.enraged ? 0.48 : 0.75;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 12. MAIN SIMULATION STEP
  // --------------------------------------------------------------------------
  function updateSimulation(dt) {
    state.time += dt;
    state.viewScale = computeViewScale();

    if (state.mode !== 'playing') return;

    if (state.hitstop > 0) {
      state.hitstop = Math.max(0, state.hitstop - dt);
      return;
    }

    if (state.waveBannerTimer > 0) {
      state.waveBannerTimer -= dt;
      if (state.waveBannerTimer <= 0) ui.waveBanner.classList.add('hidden');
    }
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }

    const laptopSlashHeld =
      input.keys.KeyJ || input.keys.KeyZ || input.keys.Enter ||
      input.keys.ArrowUp || input.keys.ArrowDown || input.keys.ArrowLeft || input.keys.ArrowRight;

    if (laptopSlashHeld || input.slashTouchId !== null || input.slashHeld) {
      if (player.attackState === 'none' && player.parryTimer <= 0 && player.dashTimer <= 0) {
        input.lmbQueued = Math.max(input.lmbQueued, 0.08);
      }
    }

    if (input.lmbQueued > 0) input.lmbQueued = Math.max(0, input.lmbQueued - dt);
    if (input.freshSlashQueued > 0) input.freshSlashQueued = Math.max(0, input.freshSlashQueued - dt);
    if (input.rmbQueued > 0) input.rmbQueued = Math.max(0, input.rmbQueued - dt);
    if (input.dashQueued > 0) input.dashQueued = Math.max(0, input.dashQueued - dt);
    if (input.specialQueued > 0) input.specialQueued = Math.max(0, input.specialQueued - dt);

    updateAiming();

    player.animTime += dt;
    player.hpTrail = lerp(player.hpTrail, player.hp, Math.min(1, dt * 5));
    player.dashStamina = Math.min(player.maxDash, player.dashStamina + dt * 0.58);
    if (player.iframes > 0) player.iframes = Math.max(0, player.iframes - dt);
    if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt);
    if (player.postDashWindow > 0) player.postDashWindow = Math.max(0, player.postDashWindow - dt);
    if (player.comboResetTimer > 0) player.comboResetTimer = Math.max(0, player.comboResetTimer - dt);
    if (player.parryCooldown > 0) player.parryCooldown = Math.max(0, player.parryCooldown - dt);
    if (player.parryDeflectGrace > 0) player.parryDeflectGrace = Math.max(0, player.parryDeflectGrace - dt);
    if (player.parryTimer > 0) {
      player.parryActiveElapsed += dt;
      player.parryTimer = Math.max(0, player.parryTimer - dt);
      checkProjectileParry();
    } else if (player.parryDeflectGrace > 0) {
      checkProjectileParry();
    }

    if (input.specialQueued > 0 && tryStartBloodSweep()) input.specialQueued = 0;
    if (input.rmbQueued > 0 && tryStartParry()) input.rmbQueued = 0;
    if (input.dashQueued > 0 && tryStartDash()) input.dashQueued = 0;
    if (input.lmbQueued > 0 && tryStartSlash()) input.lmbQueued = 0;

    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.x += player.dashDirX * 700 * dt;
      player.y += player.dashDirY * 700 * dt;
      player.afterImageTick -= dt;
      if (player.afterImageTick <= 0) {
        player.afterImageTick = 0.05;
        spawnAfterImage();
      }
    } else {
      const { mx, my } = getMovementVector();
      const moveMult =
        player.attackState === 'windup' || player.attackState === 'active'
          ? 0.3
          : player.parryTimer > 0
          ? 0.45
          : 1.0;

      const baseSpeed = 278 * moveMult;
      player.x += (mx * baseSpeed + player.vx) * dt;
      player.y += (my * baseSpeed + player.vy) * dt;

      const pdamp = Math.exp(-11 * dt);
      player.vx *= pdamp;
      player.vy *= pdamp;
    }

    if (player.attackState === 'windup') {
      player.stateTimer -= dt;
      if (player.stateTimer <= 0) {
        player.attackState = 'active';
        player.stateTimer = player.comboStage === 3 ? 0.15 : 0.12;
        activatePlayerSlashHitbox();
        evaluateActiveMeleeHits();
      }
    } else if (player.attackState === 'active') {
      player.stateTimer -= dt;
      evaluateActiveMeleeHits();
      if (player.stateTimer <= 0) {
        player.attackState = 'recover';
        player.stateTimer = player.comboStage === 3 ? 0.17 : 0.08;
        player.comboResetTimer = 0.68;
      }
    } else if (player.attackState === 'recover') {
      player.stateTimer -= dt;
      if (player.stateTimer <= 0) player.attackState = 'none';
    } else if (player.attackState === 'blood_sweep') {
      player.stateTimer -= dt;
      if (player.stateTimer <= 0) player.attackState = 'none';
    }

    resolveArenaBoundsAndPillars(player);

    // Spawn wave groups
    state.waveClock += dt;
    let unspawnedGroups = 0;
    for (const g of state.pendingGroups) {
      if (!g.spawned) {
        if (state.waveClock >= g.delay || state.enemies.length === 0) {
          g.spawned = true;
          if (g.boss) spawnEnemy('boss', pickPerimeterSpawn(true));
          for (let k = 0; k < (g.ghoul || 0); k++) spawnEnemy('ghoul', pickPerimeterSpawn());
          for (let k = 0; k < (g.knight || 0); k++) spawnEnemy('knight', pickPerimeterSpawn());
          for (let k = 0; k < (g.acolyte || 0); k++) spawnEnemy('acolyte', pickPerimeterSpawn());
          for (let k = 0; k < (g.bomber || 0); k++) spawnEnemy('bomber', pickPerimeterSpawn());
          for (let k = 0; k < (g.wraith || 0); k++) spawnEnemy('wraith', pickPerimeterSpawn());
        } else {
          unspawnedGroups++;
        }
      }
    }

    updateEnemies(dt);

    // Update arcing Cinder Alchemist mortars & volatile death bombs
    for (const m of state.mortars) {
      m.elapsed += dt;
      const t = clamp(m.elapsed / m.duration, 0, 1);
      if (!m.droppedOnDeath) {
        m.x = lerp(m.startX, m.targetX, t);
        m.y = lerp(m.startY, m.targetY, t);
        m.z = Math.sin(t * Math.PI) * 95;
      } else {
        m.z = 4 + Math.abs(Math.sin(t * Math.PI * 3)) * 8;
      }

      if (t >= 1) {
        m.done = true;
        sfx.explode();
        addShake(4);
        spawnPixels(m.targetX, m.targetY, 12, '#ff9836', 190);

        if (Math.hypot(player.x - m.targetX, player.y - m.targetY) <= m.blastRadius + player.radius * 0.4) {
          // Mortars are area explosions (canParry = false; dodge/dash out of amber zone!)
          damagePlayer(m.playerDamage, m.targetX, m.targetY, false, null);
        }

        if (m.enemyDamage > 0) {
          for (const e of state.enemies) {
            if (!e.dead && Math.hypot(e.x - m.targetX, e.y - m.targetY) <= m.blastRadius + e.radius) {
              const ang = Math.atan2(e.y - m.targetY, e.x - m.targetX);
              damageEnemy(e, m.enemyDamage, 280, ang, { heavy: true, noBloodGain: true });
            }
          }
        }

        state.hazardZones.push({
          x: m.targetX,
          y: m.targetY,
          r: m.blastRadius * 0.78,
          life: 2.0,
          maxLife: 2.0,
          tickTimer: 0.35
        });
      }
    }
    state.mortars = state.mortars.filter((m) => !m.done);

    // Update smoldering ember puddles
    for (const hz of state.hazardZones) {
      hz.life -= dt;
      hz.tickTimer -= dt;
      if (hz.tickTimer <= 0) {
        hz.tickTimer = 0.45;
        if (player.iframes <= 0 && Math.hypot(player.x - hz.x, player.y - hz.y) <= hz.r) {
          damagePlayer(6, hz.x, hz.y, false, null);
        }
      }
    }
    state.hazardZones = state.hazardZones.filter((h) => h.life > 0);

    // Update linear projectiles
    for (const p of state.projectiles) {
      if (p.dead) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (
        p.life <= 0 ||
        p.x < ARENA.wallPad ||
        p.x > ARENA.w - ARENA.wallPad ||
        p.y < ARENA.wallPad ||
        p.y > ARENA.h - ARENA.wallPad
      ) {
        p.dead = true;
        continue;
      }

      if (!p.pierce) {
        for (const pil of ARENA.pillars) {
          if (Math.hypot(p.x - pil.x, p.y - pil.y) < pil.r + p.radius * 0.6) {
            p.dead = true;
            spawnPixels(p.x, p.y, 4, p.friendly ? '#7df4ff' : '#ff4f6d', 100);
            break;
          }
        }
      }
      if (p.dead) continue;

      if (p.friendly) {
        for (const e of state.enemies) {
          if (e.dead || (e.isBoss && e.z > 28)) continue;
          if (p.hitIds && p.hitIds.has(e)) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius) {
            const ang = Math.atan2(p.vy, p.vx);
            damageEnemy(e, p.damage, p.knockback || 240, ang, {
              heavy: true,
              cyan: p.deflected || p.kind === 'crimson_wave',
              forceStagger: !e.isBoss
            });
            if (p.pierce) p.hitIds.add(e);
            else {
              p.dead = true;
              break;
            }
          }
        }
      } else if (Math.hypot(player.x - p.x, player.y - p.y) <= player.radius + p.radius) {
        if (player.parryTimer > 0 || player.parryDeflectGrace > 0) {
          checkProjectileParry();
        } else {
          damagePlayer(p.damage, p.x, p.y, true, null);
          p.dead = true;
        }
      }
    }
    state.projectiles = state.projectiles.filter((p) => !p.dead);

    // Shockwaves
    for (const sw of state.shockwaves) {
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life) / sw.maxLife;
      sw.curR = lerp(sw.r, sw.maxR, t);

      if (!sw.friendly && !sw.hitPlayer && sw.life > 0) {
        const d = Math.hypot(player.x - sw.x, player.y - sw.y);
        if (Math.abs(d - sw.curR) <= 18) {
          sw.hitPlayer = true;
          damagePlayer(sw.damage, sw.x, sw.y, true, sw.owner || null);
        }
      }
    }
    state.shockwaves = state.shockwaves.filter((s) => s.life > 0);

    for (const a of state.slashArcs) {
      a.life -= dt;
      if (a.followPlayer) {
        a.x = player.x;
        a.y = player.y;
      }
      if (a.spinSpeed) a.angle += a.spinSpeed * dt;
    }
    state.slashArcs = state.slashArcs.filter((a) => a.life > 0);

    for (const ai of state.afterImages) ai.life -= dt;
    state.afterImages = state.afterImages.filter((a) => a.life > 0);

    for (const bt of state.blinkTrails) bt.life -= dt;
    state.blinkTrails = state.blinkTrails.filter((b) => b.life > 0);

    for (const pt of state.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const d = Math.exp(-6 * dt);
      pt.vx *= d;
      pt.vy *= d;
    }
    state.particles = state.particles.filter((p) => p.life > 0);

    for (const ft of state.floatingTexts) {
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-3.5 * dt);
    }
    state.floatingTexts = state.floatingTexts.filter((f) => f.life > 0);

    // Wave Clear Check (+500 flat wave bonus)
    if (unspawnedGroups === 0 && state.enemies.length === 0 && state.mortars.length === 0 && state.mode === 'playing') {
      if (!state.waveClearedAwarded) {
        state.waveClearedAwarded = true;
        const isFinalWin = !state.endless && state.waveIndex >= WAVES.length - 1;
        sfx.waveClear(isFinalWin);
        state.score += SCORE_VALUES.waveClear;
        if (state.score > state.bestScore) {
          state.bestScore = state.score;
          safeSetStorage('blood_crescent_best', state.bestScore);
        }
        if (!isFinalWin) {
          spawnText(player.x, player.y - 22, `+${SCORE_VALUES.waveClear} CLEAR`, '#f4cc7a', 12);
        }
      }
      state.waveClearDelay += dt;
      if (state.waveClearDelay >= 1.2) {
        if (!state.endless && state.waveIndex >= WAVES.length - 1) {
          endRun(true);
        } else {
          state.waveIndex++;
          const heal = Math.min(20, player.maxHp - player.hp);
          if (heal > 0) {
            player.hp += heal;
            spawnText(player.x, player.y - 18, `+${Math.round(heal)} HP`, '#7df4a8', 12);
          }
          beginWave(state.waveIndex);
        }
      }
    }

    // Integer-snapped smooth camera
    const lookX =
      input.mode === 'mouse'
        ? clamp((input.worldMouseX - player.x) * 0.15, -100, 100)
        : Math.cos(player.aimAngle) * 44;
    const lookY =
      input.mode === 'mouse'
        ? clamp((input.worldMouseY - player.y) * 0.15, -70, 70)
        : Math.sin(player.aimAngle) * 32;

    const halfVisW = (canvas.width * 0.5) / state.viewScale;
    const halfVisH = (canvas.height * 0.5) / state.viewScale;

    const targetCamX =
      ARENA.w <= halfVisW * 2
        ? ARENA.w / 2
        : clamp(player.x + lookX, halfVisW - 48, Math.max(halfVisW - 48, ARENA.w - halfVisW + 48));
    const targetCamY =
      ARENA.h <= halfVisH * 2
        ? ARENA.h / 2
        : clamp(player.y + lookY, halfVisH - 48, Math.max(halfVisH - 48, ARENA.h - halfVisH + 48));

    state.camX = lerp(state.camX, targetCamX, Math.min(1, dt * 8.5));
    state.camY = lerp(state.camY, targetCamY, Math.min(1, dt * 8.5));

    if (state.shake > 0) {
      state.shakeX = Math.round(rand(-state.shake, state.shake));
      state.shakeY = Math.round(rand(-state.shake, state.shake));
      state.shake = Math.max(0, state.shake - dt * 28);
    } else {
      state.shakeX = 0;
      state.shakeY = 0;
    }

    updateHud();
  }

  // --------------------------------------------------------------------------
  // 13. END SCREEN (AUTO-FOCUSED NAME INPUT) & HUD UPDATES
  // --------------------------------------------------------------------------
  function endRun(victory) {
    state.mode = victory ? 'victory' : 'gameover';
    state.lastRunVictory = victory;
    resetTouchInputs();
    for (const k of Object.keys(input.keys)) input.keys[k] = false;
    input.slashHeld = false;
    syncControlOverlays();

    ui.hud.classList.add('hidden');
    ui.bossHud.classList.add('hidden');
    ui.waveBanner.classList.add('hidden');
    ui.endScreen.classList.remove('hidden');

    if (victory) {
      ui.endHeading.textContent = 'VICTORY';
      ui.endDetail.textContent = 'THE SKULL-REAPER HAS FALLEN';
      ui.btnEndless.classList.remove('hidden');
    } else {
      ui.endHeading.textContent = 'FALLEN';
      ui.endDetail.textContent = `WAVE ${state.waveIndex + 1} · ${state.currentWaveTitle}`;
      ui.btnEndless.classList.add('hidden');
    }

    ui.statScore.textContent = state.score.toLocaleString();
    ui.statWave.textContent = state.endless ? `${state.waveIndex + 1}` : `${Math.min(state.waveIndex + 1, 5)}/5`;
    ui.statKills.textContent = String(state.kills);
    ui.statParries.textContent = String(state.parriesLanded);
    ui.statCombo.textContent = `x${state.maxCombo}`;

    const savedName = safeGetStorage('blood_crescent_name', '');
    if (savedName && !ui.playerNameInput.value) {
      ui.playerNameInput.value = savedName;
    }

    ui.submitStatus.className = 'submit-status hidden';
    if (state.debugRun || state.score <= 0) {
      ui.submitScoreBox.classList.add('hidden');
    } else if (state.submittedRun) {
      ui.submitScoreBox.classList.remove('hidden');
      ui.submitScoreForm.classList.add('hidden');
      ui.submitStatus.className = 'submit-status success';
      ui.submitStatus.textContent = state.lastSubmittedRank
        ? `SAVED · RANK #${state.lastSubmittedRank}`
        : 'SAVED TO HALL OF BLOOD';
    } else {
      ui.submitScoreBox.classList.remove('hidden');
      ui.submitScoreForm.classList.remove('hidden');
      ui.btnSubmitScore.disabled = false;
      ui.btnSubmitScore.textContent = 'SAVE';
      ui.playerNameInput.disabled = false;

      // Auto-focus name input box on Fallen / Victory screen!
      // Brief 90ms settle prevents combat keys pressed on the death frame from typing into the input.
      if (autoFocusTimer) clearTimeout(autoFocusTimer);
      autoFocusTimer = setTimeout(() => {
        if ((state.mode === 'gameover' || state.mode === 'victory') && !ui.playerNameInput.disabled) {
          ui.playerNameInput.focus();
          const len = ui.playerNameInput.value.length;
          try {
            ui.playerNameInput.setSelectionRange(len, len);
          } catch {
            // Ignore selection error
          }
        }
      }, 90);
    }
  }

  function updateHud() {
    const hpPct = clamp((player.hp / player.maxHp) * 100, 0, 100);
    const trailPct = clamp((player.hpTrail / player.maxHp) * 100, 0, 100);
    ui.hpFill.style.width = `${hpPct}%`;
    ui.hpTrail.style.width = `${trailPct}%`;
    if (ui.hpNum) ui.hpNum.textContent = String(Math.ceil(player.hp));
    ui.vignette.classList.toggle('low-hp', hpPct <= 30 && state.mode === 'playing');

    const bloodPct = clamp((player.blood / player.maxBlood) * 100, 0, 100);
    ui.bloodFill.style.width = `${bloodPct}%`;
    const sweepReady = player.blood >= 50;
    ui.bloodFill.classList.toggle('ready', sweepReady);

    for (let i = 0; i < ui.dashPips.length; i++) {
      const pipVal = clamp(player.dashStamina - i, 0, 1);
      ui.dashPips[i].style.width = `${pipVal * 100}%`;
      ui.dashPips[i].style.opacity = pipVal >= 1 ? '1' : '0.3';
    }

    if (ui.empoweredTag) {
      ui.empoweredTag.classList.toggle('hidden', !player.empowered);
    }

    if (ui.waveLabel) {
      ui.waveLabel.textContent = state.endless
        ? `WAVE ${state.waveIndex + 1}`
        : `WAVE ${Math.min(state.waveIndex + 1, 5)}/5`;
    }

    if (ui.waveDotsWrap) {
      ui.waveDotsWrap.classList.toggle('hidden', state.endless);
      for (let i = 0; i < ui.waveDots.length; i++) {
        ui.waveDots[i].classList.toggle('cleared', i < state.waveIndex);
        ui.waveDots[i].classList.toggle('current', i === state.waveIndex);
      }
    }

    const remaining = getRemainingHostilesCount();
    if (ui.waveMeta) {
      ui.waveMeta.textContent = remaining > 0 ? `${remaining} FOES` : '';
    }

    ui.scoreVal.textContent = state.score.toLocaleString();

    const mult = getScoreMultiplier(state.combo);
    if (ui.comboPill) {
      const showMult = mult >= 2;
      if (showMult) ui.comboPill.textContent = `x${mult}`;
      ui.comboPill.classList.toggle('active', showMult);
    }

    if (input.mode === 'touch') {
      ui.touchSlash.classList.toggle('empowered', player.empowered);
      ui.touchParry.classList.toggle('alert', state.parryAlertActive);
      ui.touchDash.classList.toggle('depleted', Math.floor(player.dashStamina) < 1);
      ui.touchSweep.classList.toggle('ready', sweepReady);
      ui.touchSweepFill.style.height = `${bloodPct}%`;
    }

    const boss = state.enemies.find((e) => e.isBoss);
    if (boss) {
      ui.bossHpFill.style.width = `${clamp((boss.hp / boss.maxHp) * 100, 0, 100)}%`;
      ui.bossHpTrail.style.width = `${clamp((boss.hpTrail / boss.maxHp) * 100, 0, 100)}%`;
    }
  }

  // --------------------------------------------------------------------------
  // 14. HALL OF BLOOD LEADERBOARD CLIENT
  // --------------------------------------------------------------------------
  let previousModalBeforeLb = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderLeaderboardRows(entries) {
    if (!ui.lbList) return;
    if (!entries || entries.length === 0) {
      ui.lbList.innerHTML = '<div class="lb-empty">NO RUNS RECORDED YET</div>';
      return;
    }

    ui.lbList.innerHTML = entries
      .map((row, idx) => {
        const rank = idx + 1;
        const rankClass = rank <= 3 ? `lb-rank-${rank}` : '';
        const highlight = row.id && row.id === state.lastSubmittedId ? 'lb-highlight' : '';
        const waveNum = Number(row.wave);
        const waveTag = row.victory && waveNum === 5 ? 'CLEARED' : `W${waveNum}`;
        return `<div class="lb-row ${highlight}" role="listitem">
          <div class="lb-left">
            <span class="lb-rank ${rankClass}">${rank}</span>
            <span class="lb-name ${rankClass}">${escapeHtml(row.playerName)}</span>
            <span class="lb-wave">${waveTag}</span>
          </div>
          <span class="lb-score">${Number(row.score).toLocaleString()}</span>
        </div>`;
      })
      .join('');
  }

  async function loadLeaderboard() {
    if (!ui.lbList) return;
    ui.lbList.innerHTML = '<div class="lb-empty">LOADING...</div>';
    try {
      const res = await fetch('/api/leaderboard?limit=15', { method: 'GET' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error('Unavailable');
      renderLeaderboardRows(data.entries);
    } catch {
      ui.lbList.innerHTML = '<div class="lb-empty">HALL OF BLOOD UNAVAILABLE</div>';
    }
  }

  function openLeaderboardModal(fromScreenEl) {
    previousModalBeforeLb = fromScreenEl;
    if (fromScreenEl) fromScreenEl.classList.add('hidden');
    ui.leaderboardScreen.classList.remove('hidden');
    loadLeaderboard();
  }

  function closeLeaderboardModal() {
    ui.leaderboardScreen.classList.add('hidden');
    if (previousModalBeforeLb) {
      previousModalBeforeLb.classList.remove('hidden');
    }
  }

  async function submitRunToLeaderboard(ev) {
    ev.preventDefault();
    if (state.submittedRun || state.debugRun || state.score <= 0) return;

    const playerName = (ui.playerNameInput.value || '').trim().toUpperCase() || 'WANDERER';
    safeSetStorage('blood_crescent_name', playerName);

    ui.btnSubmitScore.disabled = true;
    ui.btnSubmitScore.textContent = '...';
    ui.playerNameInput.disabled = true;
    ui.submitStatus.className = 'submit-status hidden';

    try {
      const payload = {
        playerName,
        score: state.score,
        wave: state.waveIndex + 1,
        maxCombo: state.maxCombo,
        parries: state.parriesLanded,
        kills: state.kills,
        victory: state.lastRunVictory,
        inputMode: input.mode
      };

      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error('Error');

      state.submittedRun = true;
      state.lastSubmittedId = Number(data.id || 0);
      state.lastSubmittedRank = Number(data.rank || 0);
      ui.playerNameInput.blur();
      ui.submitScoreForm.classList.add('hidden');
      ui.submitStatus.className = 'submit-status success';
      ui.submitStatus.textContent = `SAVED · RANK #${data.rank}`;
      renderLeaderboardRows(data.entries || []);
    } catch {
      ui.btnSubmitScore.disabled = false;
      ui.btnSubmitScore.textContent = 'SAVE';
      ui.playerNameInput.disabled = false;
      ui.submitStatus.className = 'submit-status error';
      ui.submitStatus.textContent = 'COULD NOT SAVE SCORE';
    }
  }

  // --------------------------------------------------------------------------
  // 15. PIXEL-PERFECT RENDERER & STRENGTH-CODED TELEGRAPHS
  // --------------------------------------------------------------------------
  // Draw character/boss anchored strictly by feet pixel on integer coordinates!
  function drawAnchoredSprite(spr, footX, footY, scale = 2, flipX = 1, alpha = 1) {
    if (!spr) return;
    const ix = Math.round(footX);
    const iy = Math.round(footY);
    const is64 = spr.width === 64;
    const anchorX = is64 ? 32 : 16;
    const anchorY = is64 ? 58 : 28;

    ctx.save();
    ctx.translate(ix, iy);
    if (flipX < 0) ctx.scale(-1, 1);
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      spr,
      -anchorX * scale,
      -anchorY * scale,
      spr.width * scale,
      spr.height * scale
    );
    ctx.restore();
  }

  function drawRotatedPixelSprite(spr, cx, cy, scale = 2, angle = 0, flipY = 1, alpha = 1) {
    if (!spr) return;
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.rotate(angle);
    if (flipY < 0) ctx.scale(1, -1);
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    const dw = spr.width * scale;
    const dh = spr.height * scale;
    ctx.drawImage(spr, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
  }

  function drawPixelShadow(x, y, rx, ry) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(ix - rx, iy - ry + 2, rx * 2, (ry - 2) * 2);
    ctx.fillRect(ix - rx + 4, iy - ry, (rx - 4) * 2, ry * 2);
  }

  function renderArena() {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#08050c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(Math.round(canvas.width * 0.5) + state.shakeX, Math.round(canvas.height * 0.5) + state.shakeY);
    ctx.scale(state.viewScale, state.viewScale);
    ctx.translate(-Math.round(state.camX), -Math.round(state.camY));

    // 1. Pixel stone floor
    ctx.drawImage(floorCanvas, 0, 0);

    // 2. Smoldering Cinder Alchemist ember zones
    for (const hz of state.hazardZones) {
      const a = clamp(hz.life / hz.maxLife, 0, 1);
      ctx.save();
      ctx.translate(Math.round(hz.x), Math.round(hz.y));
      ctx.strokeStyle = `rgba(255, 138, 42, ${0.55 * a})`;
      ctx.fillStyle = `rgba(210, 68, 18, ${0.14 * a})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, Math.round(hz.r), 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 3. Clear, Strength-Coded Ground Attack Telegraphs (Below all sprites!)
    drawAllTelegraphs();

    // 4. Crisp Shockwave Rings
    for (const sw of state.shockwaves) {
      const alpha = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.9;
      ctx.lineWidth = sw.width || 2;
      ctx.beginPath();
      ctx.arc(Math.round(sw.x), Math.round(sw.y), Math.round(sw.curR || sw.r), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Wraith Shadow-Blink Trails & Player Dash After-Images
    for (const bt of state.blinkTrails) {
      const a = clamp(bt.life / bt.maxLife, 0, 1);
      ctx.save();
      ctx.strokeStyle = `rgba(216, 202, 210, ${a * 0.65})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(Math.round(bt.x0), Math.round(bt.y0));
      ctx.lineTo(Math.round(bt.x1), Math.round(bt.y1));
      ctx.stroke();
      ctx.restore();
    }

    for (const ai of state.afterImages) {
      const alpha = (ai.life / ai.maxLife) * 0.55;
      drawAnchoredSprite(ai.spr, ai.x, ai.y + 8, 2, ai.facing, alpha);
    }

    // 6. Depth-Sorted Pillars, Player, and Enemies
    const renderList = [];
    for (const pil of ARENA.pillars) {
      renderList.push({ sortY: pil.y + 8, kind: 'pillar', obj: pil });
    }
    renderList.push({ sortY: player.y, kind: 'player', obj: player });
    for (const e of state.enemies) {
      renderList.push({ sortY: e.y, kind: 'enemy', obj: e });
    }
    renderList.sort((a, b) => a.sortY - b.sortY);

    for (const item of renderList) {
      if (item.kind === 'pillar') drawPixelPillar(item.obj);
      else if (item.kind === 'player') drawPlayer();
      else drawEnemy(item.obj);
    }

    // 7. Crisp Pixel Slash Crescents (Zero blurry additive bloom!)
    if (atlas.loaded) {
      for (const a of state.slashArcs) {
        const prog = 1 - clamp(a.life / a.maxLife, 0, 1);
        let spr;
        if (a.isThrust) {
          spr = atlas.frames.vfx_thrust[Math.min(1, Math.floor(prog * 2))];
        } else if (a.heavy) {
          spr = atlas.frames.vfx_slash_heavy[Math.min(2, Math.floor(prog * 3))];
        } else {
          spr = atlas.frames.vfx_slash_light[Math.min(2, Math.floor(prog * 3))];
        }
        const px = a.x + Math.cos(a.angle) * a.radius * 0.58;
        const py = a.y - 10 + Math.sin(a.angle) * a.radius * 0.58;
        drawRotatedPixelSprite(spr, px, py, a.heavy ? 3 : 2, a.angle, a.flipY || 1, 1);
      }
    }

    // 8. Projectiles & Arcing Alchemist Flasks
    if (atlas.loaded) {
      for (const p of state.projectiles) drawProjectile(p);
      for (const m of state.mortars) {
        drawPixelShadow(m.x, m.y + 4, 8, 4);
        const spr = atlas.frames.vfx_flask[Math.floor(state.time * 10) % 2];
        drawRotatedPixelSprite(spr, m.x, m.y - m.z, 2, 0, 1, 1);
      }
    }

    // 9. Crisp Integer Pixel Sparks
    for (const pt of state.particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 10. Pixel Floating Numbers
    ctx.textAlign = 'center';
    for (const ft of state.floatingTexts) {
      const a = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = `${ft.size}px "BloodPixel", monospace`;
      const ix = Math.round(ft.x);
      const iy = Math.round(ft.y);
      ctx.fillStyle = '#06030a';
      ctx.fillText(ft.text, ix + 2, iy + 2);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ix, iy);
    }
    ctx.globalAlpha = 1;

    // 11. Pixel Target Lock Corners
    if (state.lockedTarget && state.mode === 'playing') {
      const t = state.lockedTarget;
      const r = t.radius + 10;
      const tx = Math.round(t.x);
      const ty = Math.round(t.y - 12 - (t.z || 0));
      ctx.fillStyle = t.parryable ? '#7df4ff' : '#ff4f6d';
      // 4 crisp pixel corner brackets
      ctx.fillRect(tx - r, ty - r, 6, 2);
      ctx.fillRect(tx - r, ty - r, 2, 6);
      ctx.fillRect(tx + r - 6, ty - r, 6, 2);
      ctx.fillRect(tx + r - 2, ty - r, 2, 6);
      ctx.fillRect(tx - r, ty + r - 2, 6, 2);
      ctx.fillRect(tx - r, ty + r - 6, 2, 6);
      ctx.fillRect(tx + r - 6, ty + r - 2, 6, 2);
      ctx.fillRect(tx + r - 2, ty + r - 6, 2, 6);
    }

    ctx.restore();

    // 12. Pixel Crosshair Reticle (Mouse Mode)
    if (state.mode === 'playing' && input.mode === 'mouse') {
      drawPixelReticle(Math.round(input.mouseX), Math.round(input.mouseY));
    }
  }

  function drawAllTelegraphs() {
    // 1. Arcing Mortar / Dropped Volatile Bomb Target Circles (AMBER = Unparryable AOE!)
    for (const m of state.mortars) {
      const t = clamp(m.elapsed / m.duration, 0, 1);
      const tx = Math.round(m.targetX);
      const ty = Math.round(m.targetY);
      const r = Math.round(m.blastRadius);

      ctx.save();
      ctx.translate(tx, ty);
      ctx.fillStyle = 'rgba(255, 145, 42, 0.12)';
      ctx.strokeStyle = '#ff9836';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Inner timing fill ring expanding to meet outer border at detonation!
      ctx.strokeStyle = '#ffe28a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, Math.round(r * t)), 0, TAU);
      ctx.stroke();

      // Pixel center X mark
      ctx.fillStyle = '#ff9836';
      ctx.fillRect(-5, -1, 10, 2);
      ctx.fillRect(-1, -5, 2, 10);
      ctx.restore();
    }

    // 2. Enemy Attack Telegraphs (Light = Rose 1px, Medium = Violet/Crimson 2px, Heavy/Boss = Double-Border + Progress Fill!)
    for (const e of state.enemies) {
      if (e.spawnTimer > 0) {
        const st = 1 - e.spawnTimer / (e.maxSpawnTimer || 0.5);
        const sr = Math.round((e.isBoss ? 40 : 20) * (0.5 + st * 0.5));
        ctx.save();
        ctx.translate(Math.round(e.x), Math.round(e.y + 4));
        ctx.strokeStyle = '#e02443';
        ctx.lineWidth = 2;
        ctx.strokeRect(-sr, -Math.round(sr * 0.5), sr * 2, Math.round(sr));
        ctx.restore();
        continue;
      }

      const prog = e.windupDuration > 0 ? clamp(1 - e.aiTimer / e.windupDuration, 0, 1) : 0;
      const isParryNow = Boolean(e.parryable);

      if (e.type === 'ghoul' && e.aiState === 'windup') {
        // LIGHT ATTACK: thin crisp arc
        ctx.save();
        ctx.translate(Math.round(e.x), Math.round(e.y));
        ctx.rotate(e.strikeAngle);
        ctx.strokeStyle = isParryNow ? '#7df4ff' : 'rgba(255, 132, 154, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 46, -0.65, 0.65);
        ctx.stroke();
        ctx.restore();
      } else if (e.type === 'acolyte' && e.aiState === 'windup') {
        // RANGED VOLLEY: dotted aim ray(s) matching volleyCount (1, 2, or 3!)
        const count = e.volleyCount || 1;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 88, 114, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 6]);
        for (let k = 0; k < count; k++) {
          const off = count === 1 ? 0 : count === 2 ? (k - 0.5) * 0.28 : (k - 1) * 0.24;
          const a = e.strikeAngle + off;
          ctx.beginPath();
          ctx.moveTo(Math.round(e.x), Math.round(e.y));
          ctx.lineTo(Math.round(e.x + Math.cos(a) * 165), Math.round(e.y + Math.sin(a) * 165));
          ctx.stroke();
        }
        ctx.restore();
      } else if (e.type === 'wraith' && e.aiState === 'windup') {
        // MEDIUM AGILE AMBUSH: Twin scissor-blade cone telegraph
        ctx.save();
        ctx.translate(Math.round(e.x), Math.round(e.y));
        ctx.rotate(e.strikeAngle);
        const col = isParryNow ? '#7df4ff' : '#e6d8de';
        ctx.fillStyle = isParryNow ? 'rgba(125, 244, 255, 0.14)' : 'rgba(224, 36, 67, 0.15)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(96, -24);
        ctx.lineTo(96, 24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Progress line
        ctx.fillStyle = isParryNow ? '#7df4ff' : '#ff4f6d';
        ctx.fillRect(0, -2, Math.round(96 * prog), 4);
        ctx.restore();
      } else if (e.type === 'knight' && e.aiState === 'windup') {
        // HEAVY CHARGE: Double-bordered rectangular corridor box filling 0% -> 100%!
        const len = 195;
        const halfW = 18;
        ctx.save();
        ctx.translate(Math.round(e.x), Math.round(e.y));
        ctx.rotate(e.strikeAngle);
        ctx.fillStyle = isParryNow ? 'rgba(125, 244, 255, 0.2)' : 'rgba(224, 36, 67, 0.18)';
        ctx.fillRect(0, -halfW, Math.round(len * prog), halfW * 2);

        ctx.strokeStyle = isParryNow ? '#7df4ff' : '#e02443';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, -halfW, len, halfW * 2);
        ctx.strokeStyle = isParryNow ? '#ffffff' : 'rgba(244, 204, 122, 0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(3, -halfW + 3, len - 6, halfW * 2 - 6);
        ctx.restore();
      } else if (e.isBoss && (e.aiState === 'leap_crouch' || e.aiState === 'leap_air')) {
        // BOSS HEAVY LEAP: Double-bordered landing zone + converging timing circle
        const airT = e.aiState === 'leap_air' ? clamp(1 - e.aiTimer / (e.leapDuration || 0.68), 0, 1) : 0.15;
        const r = 86;
        ctx.save();
        ctx.translate(Math.round(e.leapTargetX), Math.round(e.leapTargetY));
        ctx.fillStyle = isParryNow ? 'rgba(125, 244, 255, 0.18)' : 'rgba(224, 36, 67, 0.15)';
        ctx.strokeStyle = isParryNow ? '#7df4ff' : '#e02443';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = isParryNow ? '#ffffff' : '#f4cc7a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, Math.round(r * airT), 0, TAU);
        ctx.stroke();
        ctx.restore();
      } else if (e.isBoss && e.aiState === 'sweep_windup') {
        // BOSS HEAVY SWEEP: Double-bordered radial fan filling outward
        const maxR = 118;
        ctx.save();
        ctx.translate(Math.round(e.x), Math.round(e.y));
        ctx.rotate(e.strikeAngle);
        ctx.fillStyle = isParryNow ? 'rgba(125, 244, 255, 0.2)' : 'rgba(224, 36, 67, 0.18)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, Math.round(maxR * prog), -0.78, 0.78);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = isParryNow ? '#7df4ff' : '#e02443';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, maxR, -0.78, 0.78);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      } else if (e.isBoss && e.aiState === 'smash_windup') {
        // BOSS HEAVY SMASH: Impact zone + forward wave lane
        const hx = Math.round(e.x + Math.cos(e.strikeAngle) * 44);
        const hy = Math.round(e.y + Math.sin(e.strikeAngle) * 44);
        const r = 66;
        ctx.save();
        ctx.fillStyle = isParryNow ? 'rgba(125, 244, 255, 0.2)' : 'rgba(224, 36, 67, 0.18)';
        ctx.beginPath();
        ctx.arc(hx, hy, Math.round(r * prog), 0, TAU);
        ctx.fill();

        ctx.strokeStyle = isParryNow ? '#7df4ff' : '#e02443';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, TAU);
        ctx.stroke();

        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(Math.round(hx + Math.cos(e.strikeAngle) * 190), Math.round(hy + Math.sin(e.strikeAngle) * 190));
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawPixelPillar(pil) {
    const ix = Math.round(pil.x);
    const iy = Math.round(pil.y);
    const r = pil.r;

    drawPixelShadow(ix + 3, iy + 8, r, Math.round(r * 0.65));

    // Octagonal pixel stone column
    ctx.fillStyle = '#1b1524';
    ctx.fillRect(ix - r, iy - r + 6, r * 2, r * 2 - 12);
    ctx.fillRect(ix - r + 6, iy - r, r * 2 - 12, r * 2);

    ctx.fillStyle = '#2d243b';
    ctx.fillRect(ix - r + 4, iy - r + 4, r * 2 - 10, r * 2 - 12);

    ctx.strokeStyle = '#5a2236';
    ctx.lineWidth = 2;
    ctx.strokeRect(ix - r + 4, iy - r + 4, r * 2 - 8, r * 2 - 8);

    // Pixel brazier ember flame in center
    const flick = Math.floor(state.time * 8 + pil.x) % 2;
    ctx.fillStyle = '#b81d38';
    ctx.fillRect(ix - 6, iy - 6, 12, 10);
    ctx.fillStyle = '#ff5872';
    ctx.fillRect(ix - 4, iy - 6 - flick * 2, 8, 8);
    ctx.fillStyle = '#ffe49e';
    ctx.fillRect(ix - 2, iy - 4 - flick * 2, 4, 4);
  }

  function drawPlayer() {
    if (!atlas.loaded) return;

    const ix = Math.round(player.x);
    const iy = Math.round(player.y);
    drawPixelShadow(ix, iy + 8, 14, 6);

    // Crisp pixel status ring around feet
    ctx.strokeStyle =
      player.parryTimer > 0
        ? '#ffffff'
        : (state.parryAlertActive && input.mode !== 'mouse') || player.empowered
        ? '#7df4ff'
        : 'rgba(224, 36, 67, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(ix, iy + 7, 16, 7, 0, 0, TAU);
    ctx.stroke();

    // Small pixel directional pointer
    const ax = Math.round(ix + Math.cos(player.aimAngle) * 24);
    const ay = Math.round(iy + 2 + Math.sin(player.aimAngle) * 24);
    ctx.fillStyle = player.empowered ? '#7df4ff' : '#ff4f6d';
    ctx.fillRect(ax - 2, ay - 2, 4, 4);

    let group = 'player_idle';
    let idx = Math.floor(player.animTime * 5) % 4;
    const { mag } = getMovementVector();

    if (player.parryTimer > 0) {
      group = 'player_parry';
      idx = Math.floor(player.animTime * 14) % 2;
    } else if (player.dashTimer > 0 || (player.comboStage === 4 && player.attackState === 'active')) {
      group = 'player_dash';
      idx = Math.floor(player.animTime * 16) % 3;
    } else if (player.attackState === 'blood_sweep') {
      group = 'player_slash2';
      idx = 1 + (Math.floor(player.animTime * 20) % 3);
    } else if (player.attackState !== 'none') {
      group = player.comboStage === 2 ? 'player_slash2' : player.comboStage === 3 ? 'player_slash3' : 'player_slash1';
      if (player.attackState === 'windup') idx = 0;
      else if (player.attackState === 'active') idx = 1 + (Math.floor(player.animTime * 18) % 2);
      else idx = 3;
    } else if (mag > 0.1) {
      group = 'player_run';
      idx = Math.floor(player.animTime * 12) % 6;
    }

    const spr =
      player.hurtFlash > 0
        ? atlas.tinted[group].white[idx]
        : player.parryTimer > 0
        ? atlas.frames[group][idx]
        : atlas.frames[group][idx];

    const alpha = player.iframes > 0 && player.dashTimer <= 0 && Math.floor(state.time * 22) % 2 === 0 ? 0.6 : 1;
    drawAnchoredSprite(spr, ix, iy + 8, 2, player.facing, alpha);
  }

  function drawEnemy(e) {
    if (!atlas.loaded) return;

    const ix = Math.round(e.x);
    const iy = Math.round(e.y);
    drawPixelShadow(ix, iy + (e.isBoss ? 14 : 8), e.isBoss ? 26 : 13, e.isBoss ? 10 : 5);

    const footY = iy + (e.isBoss ? 14 : 8) - Math.round(e.z || 0);
    let group, idx;

    if (e.isBoss) {
      if (e.aiState === 'stagger') {
        group = 'boss_stagger';
        idx = 0;
      } else if (e.aiState === 'leap_crouch' || e.aiState === 'leap_air') {
        group = 'boss_leap';
        idx = e.aiState === 'leap_air' ? 1 : 0;
      } else if (e.aiState === 'sweep_windup' || e.aiState === 'sweep_act') {
        group = 'boss_sweep';
        idx = e.aiState === 'sweep_windup' ? 0 : 1;
      } else if (e.aiState === 'smash_windup' || e.aiState === 'smash_act') {
        group = 'boss_smash';
        idx = e.aiState === 'smash_windup' ? 0 : 1;
      } else {
        group = 'boss_idle';
        idx = Math.floor(e.animTime * 6) % 4;
      }
    } else {
      group = `enemy_${e.type}`;
      if (e.aiState === 'windup') idx = 4;
      else if (e.aiState === 'strike') idx = 5;
      else idx = Math.floor(e.animTime * 8) % 4;
    }

    const spr = e.hurtFlash > 0 ? atlas.tinted[group].white[idx] : atlas.frames[group][idx];
    const spawnAlpha = e.spawnTimer > 0 ? clamp(1 - e.spawnTimer / (e.maxSpawnTimer || 0.5), 0.25, 1) : 1;
    drawAnchoredSprite(spr, ix, footY, 2, e.facing, spawnAlpha);

    const headTopY = footY - (e.isBoss ? 104 : 48);

    // Sanguine Acolyte visible orb-assembly indicator (shows exact 1, 2, or 3 orbs charging!)
    if (e.type === 'acolyte' && e.aiState === 'windup') {
      const count = e.volleyCount || 1;
      for (let k = 0; k < count; k++) {
        const ox = ix + Math.round((k - (count - 1) * 0.5) * 10);
        const oy = headTopY - 6;
        ctx.fillStyle = '#09050d';
        ctx.fillRect(ox - 3, oy - 3, 6, 6);
        ctx.fillStyle = '#ff4f6d';
        ctx.fillRect(ox - 2, oy - 2, 4, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox - 1, oy - 1, 2, 2);
      }
    }

    // Overhead Strength-Coded Threat Pip (! for Light/Med, !! for Heavy/Boss, Cyan + when Parryable!)
    const inWindup =
      e.aiState === 'windup' ||
      e.aiState === 'sweep_windup' ||
      e.aiState === 'smash_windup' ||
      e.aiState === 'leap_crouch';

    if (e.parryable) {
      // Crisp 4-point pixel cyan parry star
      const gx = ix + e.facing * (e.isBoss ? 22 : 12);
      const gy = footY - (e.isBoss ? 58 : 28);
      const arm = 7 + (Math.floor(state.time * 24) % 2) * 3;
      ctx.fillStyle = '#7df4ff';
      ctx.fillRect(gx - arm, gy - 1, arm * 2, 2);
      ctx.fillRect(gx - 1, gy - arm, 2, arm * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 2, gy - 2, 4, 4);
    } else if (inWindup) {
      ctx.font = '12px "BloodPixel", monospace';
      ctx.textAlign = 'center';
      const label = e.tier === 'heavy' ? '!!' : '!';
      const col = e.tier === 'heavy' ? '#f4cc7a' : e.tier === 'aoe' ? '#ff9836' : '#ff8fa3';
      ctx.fillStyle = '#06030a';
      ctx.fillText(label, ix + 2, headTopY - 2);
      ctx.fillStyle = col;
      ctx.fillText(label, ix, headTopY - 4);
    }

    // Stagger pixel stars
    if (e.aiState === 'stagger') {
      ctx.fillStyle = '#7df4ff';
      for (let s = 0; s < 3; s++) {
        const a = state.time * 6 + (s * TAU) / 3;
        ctx.fillRect(Math.round(ix + Math.cos(a) * 12) - 2, Math.round(headTopY + Math.sin(a) * 4) - 2, 4, 4);
      }
    }

    // Crisp pixel enemy health bar (when damaged)
    if (!e.isBoss && e.hp < e.maxHp) {
      const bw = e.type === 'knight' ? 32 : 24;
      const bx = ix - (bw >> 1);
      const by = headTopY + 2;
      ctx.fillStyle = '#08050c';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
      ctx.fillStyle = e.aiState === 'stagger' ? '#7df4ff' : '#e02443';
      ctx.fillRect(bx, by, Math.max(2, Math.round(bw * clamp(e.hp / e.maxHp, 0, 1))), 4);
    }
  }

  function drawProjectile(p) {
    const ang = Math.atan2(p.vy, p.vx);
    const phase = Math.floor(state.time * 12) % 2;

    if (p.kind === 'crimson_wave') {
      drawRotatedPixelSprite(atlas.frames.vfx_wave_cyan[phase], p.x, p.y, 3, ang, 1, 1);
    } else if (p.kind === 'boss_wave') {
      drawRotatedPixelSprite(atlas.frames.vfx_boss_wave[phase], p.x, p.y, 2, ang, 1, 1);
    } else {
      const spr = p.deflected ? atlas.tinted.vfx_orb.cyan[phase] : atlas.frames.vfx_orb[phase];
      drawRotatedPixelSprite(spr, p.x, p.y, 2, 0, 1, 1);
    }
  }

  function drawPixelReticle(mx, my) {
    const col = state.parryAlertActive
      ? '#7df4ff'
      : player.empowered
      ? '#f4cc7a'
      : state.lockedTarget
      ? '#ff4f6d'
      : '#f2eadf';

    ctx.fillStyle = '#06030a';
    ctx.fillRect(mx - 11, my - 1, 7, 4);
    ctx.fillRect(mx + 5, my - 1, 7, 4);
    ctx.fillRect(mx - 1, my - 11, 4, 7);
    ctx.fillRect(mx - 1, my + 5, 4, 7);

    ctx.fillStyle = col;
    ctx.fillRect(mx - 10, my - 1, 6, 2);
    ctx.fillRect(mx + 4, my - 1, 6, 2);
    ctx.fillRect(mx - 1, my - 10, 2, 6);
    ctx.fillRect(mx - 1, my + 4, 2, 6);
    ctx.fillRect(mx - 1, my - 1, 2, 2);
  }

  function renderTitleHero() {
    if (!atlas.loaded || state.mode !== 'title' || !ui.titleHeroCanvas) return;
    const c = ui.titleHeroCanvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, 96, 64);
    const frameIdx = Math.floor(performance.now() * 0.005) % 4;
    const spr = atlas.frames.player_idle[frameIdx];
    c.drawImage(spr, 16, 0, 64, 64);
  }

  // --------------------------------------------------------------------------
  // 16. KEYBOARD, MOUSE & MOBILE MULTI-TOUCH EVENT HANDLERS
  // --------------------------------------------------------------------------
  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    state.viewScale = computeViewScale();
  }
  window.addEventListener('resize', resize);
  resize();

  function isTextInputFocused() {
    const el = document.activeElement;
    return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'));
  }

  window.addEventListener('keydown', (e) => {
    if (isTextInputFocused()) {
      if (e.code === 'Escape') document.activeElement.blur();
      return;
    }

    input.keys[e.code] = true;

    const isLaptopSlash =
      e.code === 'KeyJ' || e.code === 'KeyZ' || e.code === 'Enter' ||
      e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight';
    const isLaptopParry =
      e.code === 'KeyK' || e.code === 'KeyX' || e.code === 'Semicolon' ||
      e.code === 'Slash' || e.code === 'ShiftRight';
    const isLaptopSweep =
      e.code === 'KeyL' || e.code === 'KeyU' || e.code === 'KeyC' ||
      e.code === 'KeyQ' || e.code === 'ShiftLeft';

    if (isLaptopSlash || isLaptopParry || (input.mode === 'touch' && (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD'))) {
      setInputMode('keyboard');
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (state.mode === 'title' && atlas.loaded && ui.leaderboardScreen.classList.contains('hidden')) {
        startNewRun(false, false);
      } else if (state.mode === 'playing') {
        input.dashQueued = 0.22;
      }
    } else if (isLaptopSlash) {
      e.preventDefault();
      if (state.mode === 'title' && e.code === 'Enter' && atlas.loaded && ui.leaderboardScreen.classList.contains('hidden')) {
        startNewRun(false, false);
      } else if ((state.mode === 'gameover' || state.mode === 'victory') && e.code === 'Enter' && ui.leaderboardScreen.classList.contains('hidden')) {
        startNewRun(false, false);
      } else if (state.mode === 'playing' && !e.repeat) {
        input.lmbQueued = 0.22;
        input.freshSlashQueued = 0.22;
      }
    } else if (isLaptopParry) {
      e.preventDefault();
      if (state.mode === 'playing' && !e.repeat) {
        input.rmbQueued = 0.22;
      }
    } else if (isLaptopSweep) {
      if (state.mode === 'playing' && !e.repeat) {
        e.preventDefault();
        input.specialQueued = 0.22;
      }
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.code === 'Escape' && !ui.leaderboardScreen.classList.contains('hidden')) {
        closeLeaderboardModal();
      } else if (ui.leaderboardScreen.classList.contains('hidden') && state.mode === 'playing') {
        state.mode = 'paused';
        resetTouchInputs();
        syncControlOverlays();
        ui.pauseScreen.classList.remove('hidden');
      } else if (ui.leaderboardScreen.classList.contains('hidden') && state.mode === 'paused') {
        state.mode = 'playing';
        syncControlOverlays();
        ui.pauseScreen.classList.add('hidden');
      }
    } else if (e.code === 'KeyR') {
      if ((state.mode === 'gameover' || state.mode === 'victory') && ui.leaderboardScreen.classList.contains('hidden')) {
        startNewRun(false, false);
      }
    } else if (e.code === 'KeyM') {
      toggleMute();
    }
  });

  window.addEventListener('keyup', (e) => {
    input.keys[e.code] = false;
  });

  window.addEventListener('blur', () => {
    for (const k of Object.keys(input.keys)) input.keys[k] = false;
    input.slashHeld = false;
    resetTouchInputs();
  });

  canvas.addEventListener('mousemove', (e) => {
    const moved = Math.hypot(e.clientX - input.mouseX, e.clientY - input.mouseY);
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
    if (moved > 5 && input.joyId === null) {
      setInputMode('mouse');
    }
  });

  canvas.addEventListener('mousedown', (e) => {
    if (input.mode === 'touch') return;
    setInputMode('mouse');
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
    if (state.mode !== 'playing') return;
    if (e.button === 0) {
      input.slashHeld = true;
      input.lmbQueued = 0.22;
      input.freshSlashQueued = 0.22;
    } else if (e.button === 2) {
      input.rmbQueued = 0.22;
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.slashHeld = false;
  });

  window.addEventListener('contextmenu', (e) => {
    if (e.target === canvas || state.mode === 'playing') {
      e.preventDefault();
    }
  });

  function resetTouchInputs() {
    input.joyId = null;
    input.joyDX = 0;
    input.joyDY = 0;
    input.joyMag = 0;
    input.slashTouchId = null;
    input.slashDragAngle = null;
    ui.touchJoyBase.classList.remove('active');
    ui.touchJoyBase.style.left = '';
    ui.touchJoyBase.style.top = '';
    ui.touchJoyBase.style.bottom = '';
    ui.touchJoyKnob.style.transform = 'translate(0px, 0px)';
    ui.touchSlash.classList.remove('pressed');
    ui.touchParry.classList.remove('pressed');
    ui.touchDash.classList.remove('pressed');
    ui.touchSweep.classList.remove('pressed');
  }

  window.addEventListener(
    'touchstart',
    () => {
      if (input.mode !== 'touch') setInputMode('touch');
      sfx.ensure();
    },
    { passive: true }
  );

  const MAX_JOY_RADIUS = 42;

  ui.touchJoyZone.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      setInputMode('touch');
      if (input.joyId !== null) return;
      const t = e.changedTouches[0];
      input.joyId = t.identifier;
      const bx = clamp(t.clientX, 68, window.innerWidth * 0.44);
      const by = clamp(t.clientY, 130, window.innerHeight - 68);
      input.joyOriginX = bx;
      input.joyOriginY = by;

      ui.touchJoyBase.classList.add('active');
      ui.touchJoyBase.style.left = `${Math.round(bx - 54)}px`;
      ui.touchJoyBase.style.top = `${Math.round(by - 54)}px`;
      ui.touchJoyBase.style.bottom = 'auto';
      ui.touchJoyKnob.style.transform = 'translate(0px, 0px)';
    },
    { passive: false }
  );

  ui.touchJoyZone.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === input.joyId) {
          const dx = t.clientX - input.joyOriginX;
          const dy = t.clientY - input.joyOriginY;
          const dist = Math.hypot(dx, dy);
          const clamped = Math.min(dist, MAX_JOY_RADIUS);
          const ang = Math.atan2(dy, dx);
          const kx = Math.round(Math.cos(ang) * clamped);
          const ky = Math.round(Math.sin(ang) * clamped);

          ui.touchJoyKnob.style.transform = `translate(${kx}px, ${ky}px)`;

          const norm = clamped / MAX_JOY_RADIUS;
          if (norm < 0.12) {
            input.joyDX = 0;
            input.joyDY = 0;
            input.joyMag = 0;
          } else {
            input.joyDX = Math.cos(ang) * norm;
            input.joyDY = Math.sin(ang) * norm;
            input.joyMag = norm;
          }
        }
      }
    },
    { passive: false }
  );

  const endJoyTouch = (e) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === input.joyId) {
        input.joyId = null;
        input.joyDX = 0;
        input.joyDY = 0;
        input.joyMag = 0;
        ui.touchJoyBase.classList.remove('active');
        ui.touchJoyBase.style.left = '';
        ui.touchJoyBase.style.top = '';
        ui.touchJoyBase.style.bottom = '';
        ui.touchJoyKnob.style.transform = 'translate(0px, 0px)';
      }
    }
  };
  ui.touchJoyZone.addEventListener('touchend', endJoyTouch);
  ui.touchJoyZone.addEventListener('touchcancel', endJoyTouch);

  ui.touchSlash.addEventListener(
    'touchstart',
    (e) => {
      e.preventDefault();
      setInputMode('touch');
      const t = e.changedTouches[0];
      input.slashTouchId = t.identifier;
      input.slashOriginX = t.clientX;
      input.slashOriginY = t.clientY;
      input.slashDragAngle = null;
      ui.touchSlash.classList.add('pressed');
      if (state.mode === 'playing') {
        input.lmbQueued = 0.24;
        input.freshSlashQueued = 0.24;
      }
    },
    { passive: false }
  );

  ui.touchSlash.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === input.slashTouchId) {
          const dx = t.clientX - input.slashOriginX;
          const dy = t.clientY - input.slashOriginY;
          if (Math.hypot(dx, dy) > 16) {
            input.slashDragAngle = Math.atan2(dy, dx);
          }
        }
      }
    },
    { passive: false }
  );

  const endSlashTouch = (e) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === input.slashTouchId) {
        input.slashTouchId = null;
        input.slashDragAngle = null;
        ui.touchSlash.classList.remove('pressed');
      }
    }
  };
  ui.touchSlash.addEventListener('touchend', endSlashTouch);
  ui.touchSlash.addEventListener('touchcancel', endSlashTouch);

  function bindInstantTouchButton(btn, queueProp) {
    btn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        setInputMode('touch');
        btn.classList.add('pressed');
        if (state.mode === 'playing') input[queueProp] = 0.24;
      },
      { passive: false }
    );
    const release = () => btn.classList.remove('pressed');
    btn.addEventListener('touchend', release);
    btn.addEventListener('touchcancel', release);
  }

  bindInstantTouchButton(ui.touchParry, 'rmbQueued');
  bindInstantTouchButton(ui.touchDash, 'dashQueued');
  bindInstantTouchButton(ui.touchSweep, 'specialQueued');

  function toggleMute() {
    sfx.muted = !sfx.muted;
    if (ui.iconSoundOn && ui.iconSoundOff) {
      ui.iconSoundOn.classList.toggle('hidden', sfx.muted);
      ui.iconSoundOff.classList.toggle('hidden', !sfx.muted);
    }
  }

  ui.btnStart.addEventListener('click', () => {
    if (atlas.loaded) startNewRun(false, false);
  });
  ui.btnOpenLeaderboard.addEventListener('click', () => openLeaderboardModal(ui.titleScreen));
  ui.btnPauseLeaderboard.addEventListener('click', () => openLeaderboardModal(ui.pauseScreen));
  ui.btnEndLeaderboard.addEventListener('click', () => openLeaderboardModal(ui.endScreen));
  ui.btnCloseLb.addEventListener('click', () => closeLeaderboardModal());
  ui.submitScoreForm.addEventListener('submit', submitRunToLeaderboard);

  ui.btnResume.addEventListener('click', () => {
    if (state.mode === 'paused') {
      state.mode = 'playing';
      syncControlOverlays();
      ui.pauseScreen.classList.add('hidden');
    }
  });
  ui.btnRestartPause.addEventListener('click', () => startNewRun(false, false));
  if (ui.btnPauseTitle) {
    ui.btnPauseTitle.addEventListener('click', () => {
      state.mode = 'title';
      resetTouchInputs();
      syncControlOverlays();
      ui.pauseScreen.classList.add('hidden');
      ui.hud.classList.add('hidden');
      ui.bossHud.classList.add('hidden');
      ui.waveBanner.classList.add('hidden');
      ui.titleScreen.classList.remove('hidden');
    });
  }
  ui.btnRetry.addEventListener('click', () => startNewRun(false, false));
  ui.btnEndless.addEventListener('click', () => startNewRun(true, state.debugRun));
  ui.btnMute.addEventListener('click', toggleMute);
  ui.btnPause.addEventListener('click', () => {
    if (state.mode === 'playing') {
      state.mode = 'paused';
      resetTouchInputs();
      syncControlOverlays();
      ui.pauseScreen.classList.remove('hidden');
    }
  });

  // Expose debug helper
  window.__BLOOD_CRESCENT__ = {
    state,
    player,
    input,
    atlas,
    setInputMode,
    spawnEnemy,
    endRun,
    jumpToBossWave() {
      if (!atlas.loaded) return;
      startNewRun(false, true);
      state.enemies = [];
      state.projectiles = [];
      state.mortars = [];
      state.waveIndex = 4;
      player.blood = 75;
      beginWave(4);
    }
  };

  // Boot
  paintBaseArenaFloor();
  syncControlOverlays();

  atlas
    .load('assets/sprites.png?v=2')
    .then(() => {
      ui.btnStart.disabled = false;
      ui.btnStart.textContent = 'PLAY';
      if (window.location.hash.includes('boss')) {
        window.__BLOOD_CRESCENT__.jumpToBossWave();
      } else if (window.location.hash.includes('leaderboard')) {
        openLeaderboardModal(ui.titleScreen);
      }
    })
    .catch((err) => {
      console.error('Failed to load assets/sprites.png:', err);
      ui.btnStart.textContent = 'UNAVAILABLE';
    });

  let lastTs = performance.now();
  function frame(ts) {
    const rawDt = (ts - lastTs) * 0.001;
    lastTs = ts;
    const dt = Math.min(rawDt, 0.05);

    updateSimulation(dt);
    renderArena();
    renderTitleHero();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
