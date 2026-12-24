/* ============================================================================
 * BLOOD CRESCENT — 2D Pixel-Art Dark Fantasy Combat Arena
 * Zero-dependency HTML5 Canvas + Lossless Pixel Sprite Sheet + Procedural Audio
 * Features:
 *  - Crisp integer-locked pixel rendering (zero JPEG noise or EPX warping)
 *  - Stationary precision swings (zero forward self-lunge) + weight-based enemy knockback
 *  - Movement-direction character facing (snaps to attack direction while attacking)
 *  - 20-Level Campaign across 4 Acts + 4 distinct Act Bosses + Endless Mode
 *  - Rare battlefield pickups: 5 distinct playable weapons + 2 tactical boons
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
  // 2. LOSSLESS PIXEL SPRITE SHEET LOADER (public/assets/sprites.png 256x832)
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
    boss_stagger: { y: 544, size: 64, start: 2, count: 1 },

    pickups:        { y: 608, size: 32, start: 0, count: 7 },
    boss_warden:    { y: 640, size: 64, start: 0, count: 4 },
    boss_archon:    { y: 704, size: 64, start: 0, count: 4 },
    boss_twinblade: { y: 768, size: 64, start: 0, count: 4 }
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
        this.tinted[group] = { white: [], crimson: [], cyan: [], violet: [], gold: [] };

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
          this.tinted[group].violet.push(this.makeSilhouette(cell, '#c79bff', 0.84));
          this.tinted[group].gold.push(this.makeSilhouette(cell, '#f4cc7a', 0.86));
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

    slash(stage = 1, pitchScale = 1.0) {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;

      const src = actx.createBufferSource();
      src.buffer = this.noiseBuffer(stage >= 3 ? 0.22 : 0.14);
      const filt = actx.createBiquadFilter();
      filt.type = 'bandpass';
      const baseF = (stage === 1 ? 1200 : stage === 2 ? 900 : 620) * pitchScale;
      filt.frequency.setValueAtTime(baseF * 1.35, now);
      filt.frequency.exponentialRampToValueAtTime(baseF * 0.45, now + (stage >= 3 ? 0.2 : 0.12));
      filt.Q.value = 1.8;

      const gain = actx.createGain();
      gain.gain.setValueAtTime(stage >= 3 ? 0.24 : 0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (stage >= 3 ? 0.21 : 0.13));
      src.connect(filt).connect(gain).connect(actx.destination);
      src.start(now);

      const osc = actx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime((stage >= 3 ? 300 : 460 + stage * 60) * pitchScale, now);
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

    pickup(isWeapon = true) {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      const notes = isWeapon ? [440, 554.37, 659.25, 880] : [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        const osc = actx.createOscillator();
        osc.type = isWeapon ? 'triangle' : 'sine';
        const t0 = now + i * 0.055;
        osc.frequency.setValueAtTime(freq, t0);
        const g = actx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.12, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.24);
        osc.connect(g).connect(actx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      });
    }

    dropSpawn() {
      const actx = this.ensure();
      if (!actx) return;
      const now = actx.currentTime;
      [660, 990].forEach((freq, i) => {
        const osc = actx.createOscillator();
        osc.type = 'sine';
        const t0 = now + i * 0.06;
        osc.frequency.setValueAtTime(freq, t0);
        const g = actx.createGain();
        g.gain.setValueAtTime(0.07, t0);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.2);
        osc.connect(g).connect(actx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.22);
      });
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
  // 4. ARENA, WEAPONS, PICKUPS & 20-LEVEL CAMPAIGN (+ 4 ACT BOSSES)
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

  const SCORE_VALUES = {
    ghoul: 100,
    acolyte: 150,
    bomber: 200,
    wraith: 200,
    knight: 250,
    boss_warden: 1000,
    boss_archon: 1250,
    boss_twinblade: 1500,
    boss_reaper: 2000,
    parry: 100,
    pickup: 100,
    levelClear: 300,
    bossLevelClear: 750
  };

  // 5 Distinct Playable Weapons (Starter Katana + 4 Rare Drops)
  // Knockback impulses are restrained and divided by enemy.weight so light foes
  // slide back slightly while heavy knights barely budge and bosses micro-flinch.
  const WEAPONS = {
    katana: {
      id: 'katana',
      name: 'CRIMSON KATANA',
      shortLabel: 'KATANA',
      iconIndex: 0,
      color: '#ff4f6d',
      pitch: 1.0,
      maxStage: 3,
      speedMult: 1.0,
      attackMoveMult: 0.85,
      bloodMult: 1.0,
      killHeal: 0,
      breakProjectilesAll: false,
      windup:  [0.042, 0.055, 0.095],
      active:  [0.11,  0.12,  0.15],
      recover: [0.075, 0.08,  0.15],
      dmg:     [22,    30,    48],
      reach:   [86,    98,    118],
      halfArc: [1.12,  1.45,  1.72],
      kb:      [95,    115,   165],
      dashDmg: 36,
      dashReach: 112,
      dashArc: 0.75,
      dashKb: 135
    },
    fangs: {
      id: 'fangs',
      name: 'TWIN SHADE FANGS',
      shortLabel: 'TWIN FANGS',
      iconIndex: 1,
      color: '#7df4ff',
      pitch: 1.32,
      maxStage: 4,
      speedMult: 1.15,
      attackMoveMult: 0.96,
      bloodMult: 1.0,
      killHeal: 0,
      breakProjectilesAll: false,
      windup:  [0.028, 0.03,  0.034, 0.06],
      active:  [0.085, 0.085, 0.09,  0.13],
      recover: [0.042, 0.042, 0.048, 0.11],
      dmg:     [17,    19,    23,    42],
      reach:   [78,    82,    88,    108],
      halfArc: [1.08,  1.18,  1.28,  1.65],
      kb:      [60,    66,    75,    125],
      dashDmg: 34,
      dashReach: 108,
      dashArc: 0.85,
      dashKb: 105
    },
    greatsword: {
      id: 'greatsword',
      name: 'EXECUTIONER BLADE',
      shortLabel: 'GREATSWORD',
      iconIndex: 2,
      color: '#f4cc7a',
      pitch: 0.72,
      maxStage: 3,
      speedMult: 0.93,
      attackMoveMult: 0.74,
      bloodMult: 1.15,
      killHeal: 0,
      breakProjectilesAll: true,
      windup:  [0.072, 0.086, 0.13],
      active:  [0.14,  0.15,  0.18],
      recover: [0.105, 0.115, 0.2],
      dmg:     [36,    48,    78],
      reach:   [112,   124,   142],
      halfArc: [1.35,  1.6,   1.92],
      kb:      [165,   200,   265],
      dashDmg: 54,
      dashReach: 130,
      dashArc: 0.95,
      dashKb: 210
    },
    scythe: {
      id: 'scythe',
      name: 'SANGUINE SCYTHE',
      shortLabel: 'SCYTHE',
      iconIndex: 3,
      color: '#ff4f6d',
      pitch: 0.86,
      maxStage: 3,
      speedMult: 1.03,
      attackMoveMult: 0.86,
      bloodMult: 1.4,
      killHeal: 2,
      breakProjectilesAll: false,
      windup:  [0.05,  0.06,  0.1],
      active:  [0.13,  0.14,  0.17],
      recover: [0.082, 0.09,  0.165],
      dmg:     [26,    35,    56],
      reach:   [108,   118,   136],
      halfArc: [1.65,  1.95,  2.35],
      kb:      [105,   125,   175],
      dashDmg: 42,
      dashReach: 122,
      dashArc: 1.15,
      dashKb: 145
    },
    glaive: {
      id: 'glaive',
      name: 'ECLIPSE GLAIVE',
      shortLabel: 'GLAIVE',
      iconIndex: 4,
      color: '#c79bff',
      pitch: 1.08,
      maxStage: 3,
      speedMult: 1.06,
      attackMoveMult: 0.88,
      bloodMult: 1.1,
      killHeal: 0,
      breakProjectilesAll: false,
      windup:  [0.045, 0.056, 0.094],
      active:  [0.12,  0.13,  0.15],
      recover: [0.074, 0.08,  0.15],
      dmg:     [25,    34,    52],
      reach:   [130,   140,   152],
      halfArc: [0.85,  1.25,  1.52],
      kb:      [120,   140,   185],
      dashDmg: 44,
      dashReach: 146,
      dashArc: 0.68,
      dashKb: 165
    }
  };

  const RARE_WEAPON_IDS = ['fangs', 'greatsword', 'scythe', 'glaive'];

  const PICKUP_ITEMS = {
    katana:     { kind: 'weapon', weaponId: 'katana',     label: 'KATANA',      fullName: 'CRIMSON KATANA',    iconIndex: 0, color: '#ff4f6d' },
    fangs:      { kind: 'weapon', weaponId: 'fangs',      label: 'TWIN FANGS',  fullName: 'TWIN SHADE FANGS',  iconIndex: 1, color: '#7df4ff' },
    greatsword: { kind: 'weapon', weaponId: 'greatsword', label: 'GREATSWORD',  fullName: 'EXECUTIONER BLADE', iconIndex: 2, color: '#f4cc7a' },
    scythe:     { kind: 'weapon', weaponId: 'scythe',     label: 'SCYTHE',      fullName: 'SANGUINE SCYTHE',   iconIndex: 3, color: '#ff4f6d' },
    glaive:     { kind: 'weapon', weaponId: 'glaive',     label: 'GLAIVE',      fullName: 'ECLIPSE GLAIVE',    iconIndex: 4, color: '#c79bff' },
    chalice:    { kind: 'boon',   boonId: 'chalice',      label: 'CHALICE',     fullName: '+35 HP · +50 BLOOD', iconIndex: 5, color: '#7df4a8' },
    signet:     { kind: 'boon',   boonId: 'signet',       label: 'ECLIPSE',     fullName: 'ECLIPSE OVERDRIVE', iconIndex: 6, color: '#f4cc7a' }
  };

  // 20-Level Campaign across 4 Acts, with Bosses at Levels 5, 10, 15, and 20
  const CAMPAIGN_LEVELS = [
    // ACT I — THE OUTER GATE (Levels 1-5)
    {
      title: 'OUTER SANCTUM',
      groups: [
        { delay: 0.2, ghoul: 4 },
        { delay: 3.8, ghoul: 4 }
      ]
    },
    {
      title: 'IRON PATROL',
      groups: [
        { delay: 0.2, ghoul: 4, knight: 1 },
        { delay: 4.5, ghoul: 4 }
      ]
    },
    {
      title: 'BLOOD VESPERS',
      groups: [
        { delay: 0.3, ghoul: 3, acolyte: 2 },
        { delay: 5.0, ghoul: 3, knight: 1 }
      ]
    },
    {
      title: 'CINDER COURTYARD',
      groups: [
        { delay: 0.3, ghoul: 3, bomber: 2 },
        { delay: 5.2, ghoul: 3, knight: 1, acolyte: 1 }
      ]
    },
    {
      title: 'THE IRON WARDEN',
      boss: true,
      bossKind: 'warden',
      groups: [
        { delay: 0.4, bossKind: 'warden', ghoul: 2 }
      ]
    },

    // ACT II — THE SANGUINE CLOISTER (Levels 6-10)
    {
      title: 'VEIL OF ASH',
      groups: [
        { delay: 0.3, ghoul: 3, wraith: 2 },
        { delay: 5.2, ghoul: 3, bomber: 1, acolyte: 1 }
      ]
    },
    {
      title: 'CRIMSON GALLERY',
      groups: [
        { delay: 0.3, knight: 2, acolyte: 2 },
        { delay: 5.5, ghoul: 4, wraith: 1 }
      ]
    },
    {
      title: 'ALCHEMIST KILN',
      groups: [
        { delay: 0.3, bomber: 3, ghoul: 3 },
        { delay: 5.5, wraith: 2, knight: 1 }
      ]
    },
    {
      title: 'CLOISTER AMBUSH',
      groups: [
        { delay: 0.3, wraith: 3, acolyte: 2 },
        { delay: 5.8, knight: 2, ghoul: 3 }
      ]
    },
    {
      title: 'THE BLOOD ARCHON',
      boss: true,
      bossKind: 'archon',
      groups: [
        { delay: 0.4, bossKind: 'archon', acolyte: 2 }
      ]
    },

    // ACT III — HALL OF BLADES (Levels 11-15)
    {
      title: 'STEEL CORRIDOR',
      groups: [
        { delay: 0.3, knight: 3, ghoul: 2 },
        { delay: 5.8, bomber: 2, acolyte: 2 }
      ]
    },
    {
      title: 'PHANTOM RING',
      groups: [
        { delay: 0.3, wraith: 3, ghoul: 3 },
        { delay: 5.8, knight: 2, acolyte: 2 }
      ]
    },
    {
      title: 'VOLATILE NAVE',
      groups: [
        { delay: 0.3, bomber: 3, ghoul: 4 },
        { delay: 6.0, knight: 2, wraith: 2 }
      ]
    },
    {
      title: 'ECLIPSE VIGIL',
      groups: [
        { delay: 0.3, knight: 2, wraith: 2, acolyte: 2 },
        { delay: 6.2, ghoul: 4, bomber: 2 }
      ]
    },
    {
      title: 'THE PALE TWIN-BLADE',
      boss: true,
      bossKind: 'twinblade',
      groups: [
        { delay: 0.4, bossKind: 'twinblade', wraith: 2 }
      ]
    },

    // ACT IV — THRONE OF THE CRESCENT (Levels 16-20)
    {
      title: 'CRIMSON BASTION',
      groups: [
        { delay: 0.3, knight: 3, acolyte: 3 },
        { delay: 6.2, wraith: 3, bomber: 2 }
      ]
    },
    {
      title: 'NIGHT OF FANGS',
      groups: [
        { delay: 0.3, ghoul: 5, wraith: 3 },
        { delay: 6.2, knight: 2, bomber: 2, acolyte: 2 }
      ]
    },
    {
      title: 'PYRE OF SAINTS',
      groups: [
        { delay: 0.3, knight: 3, bomber: 3 },
        { delay: 6.5, wraith: 3, acolyte: 3 }
      ]
    },
    {
      title: 'ROYAL GUARD',
      groups: [
        { delay: 0.3, knight: 3, wraith: 2, acolyte: 2 },
        { delay: 6.8, knight: 2, wraith: 2, bomber: 2, ghoul: 3 }
      ]
    },
    {
      title: 'THE SKULL-REAPER',
      boss: true,
      bossKind: 'reaper',
      groups: [
        { delay: 0.5, bossKind: 'reaper', ghoul: 2, acolyte: 1, wraith: 1 }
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
    overchargeTag: document.getElementById('overcharge-tag'),
    hudWeaponIcon: document.getElementById('hud-weapon-icon'),
    hudWeaponName: document.getElementById('hud-weapon-name'),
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
        f.fillStyle = 'rgba(255, 235, 245, 0.03)';
        f.fillRect(x + 2, y + 2, tile - 4, 2);
        f.fillRect(x + 2, y + 2, 2, tile - 4);
      }
    }

    // Center Pixel Blood-Crescent Sanctum Sigil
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
  let lastHudWeaponId = '';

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
    currentWaveTitle: 'OUTER SANCTUM',
    currentWaveIsBoss: false,
    waveBannerTimer: 0,
    pendingGroups: [],
    waveClock: 0,
    waveClearDelay: 0,
    waveClearedAwarded: false,
    score: 0,
    bestScore: Number(safeGetStorage('blood_crescent_best', '0') || 0),
    combo: 0,
    maxCombo: 1,
    maxStreak: 0,
    comboTimer: 0,
    parriesLanded: 0,
    kills: 0,
    killsSinceLastDrop: 0,
    lastDroppedWeaponId: '',
    enemies: [],
    pickups: [],
    projectiles: [],
    mortars: [],
    hazardZones: [],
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
    weaponId: 'katana',
    overchargeTimer: 0,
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
    isDashAttack: false,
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

  function getCurrentWeapon() {
    return WEAPONS[player.weaponId] || WEAPONS.katana;
  }

  function equipWeapon(weaponId) {
    if (!WEAPONS[weaponId]) return;
    player.weaponId = weaponId;
    player.comboStage = 0;
    player.isDashAttack = false;
    renderHudWeaponBadge(true);
  }

  function renderHudWeaponBadge(force = false) {
    const wep = getCurrentWeapon();
    if (!force && lastHudWeaponId === wep.id) return;
    lastHudWeaponId = wep.id;

    if (ui.hudWeaponName) {
      ui.hudWeaponName.textContent = wep.name;
      ui.hudWeaponName.style.color = wep.color;
    }
    if (ui.hudWeaponIcon && atlas.loaded && atlas.frames.pickups) {
      const ictx = ui.hudWeaponIcon.getContext('2d');
      ictx.imageSmoothingEnabled = false;
      ictx.clearRect(0, 0, ui.hudWeaponIcon.width, ui.hudWeaponIcon.height);
      const spr = atlas.frames.pickups[wep.iconIndex];
      if (spr) {
        ictx.drawImage(spr, 3, 3, 26, 26, 0, 0, 22, 22);
      }
    }
  }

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
    return 1.0;
  }

  // --------------------------------------------------------------------------
  // 7. MOVEMENT, FACING & SMART AUTO-AIM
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

  // Updates player.aimAngle and state.lockedTarget ONLY (does not flip player.facing!)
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

      const wep = getCurrentWeapon();
      const assistRange = player.empowered || player.overchargeTimer > 0 ? 440 : Math.max(240, wep.reach[wep.maxStage - 1] + 95);
      const target = findAssistedTarget(baseAngle, assistRange, cone, false);
      state.lockedTarget = target;
      player.aimAngle = target ? Math.atan2(target.y - player.y, target.x - player.x) : baseAngle;
    }
  }

  // Character faces movement direction unless attacking, in which case it faces the attack direction!
  function updatePlayerFacing() {
    if (player.attackState !== 'none') {
      const c = Math.cos(player.attackAngle);
      if (Math.abs(c) > 0.01) {
        player.facing = c >= 0 ? 1 : -1;
      }
      return;
    }

    if (player.dashTimer > 0) {
      if (Math.abs(player.dashDirX) > 0.05) {
        player.facing = player.dashDirX > 0 ? 1 : -1;
      }
      return;
    }

    const { mx } = getMovementVector();
    if (Math.abs(mx) > 0.05) {
      player.facing = mx > 0 ? 1 : -1;
    }
  }

  // --------------------------------------------------------------------------
  // 8. RUN RESET, 20-LEVEL SPAWNER, PICKUPS & ENEMY/BOSS CONSTRUCTORS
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
      player.facing = 1;
      player.hp = player.maxHp;
      player.hpTrail = player.maxHp;
      player.blood = 25;
      player.dashStamina = 3;
      player.empowered = false;
      player.overchargeTimer = 0;
      equipWeapon('katana');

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
      state.killsSinceLastDrop = 0;
      state.lastDroppedWeaponId = '';
      state.pickups = [];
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
    player.isDashAttack = false;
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
    renderHudWeaponBadge(true);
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
    if (index < CAMPAIGN_LEVELS.length) {
      def = CAMPAIGN_LEVELS[index];
    } else {
      const extra = index - CAMPAIGN_LEVELS.length + 1;
      const isBossLevel = (index + 1) % 5 === 0;
      const bossCycle = ['warden', 'archon', 'twinblade', 'reaper'];
      const bKind = bossCycle[Math.floor((index - CAMPAIGN_LEVELS.length) / 5) % bossCycle.length];
      const bossNames = {
        warden: 'ECLIPSE WARDEN',
        archon: 'ECLIPSE ARCHON',
        twinblade: 'ECLIPSE TWIN-BLADE',
        reaper: 'ECLIPSE REAPER'
      };
      def = {
        title: isBossLevel ? bossNames[bKind] : `BLOOD MOON ${extra}`,
        boss: isBossLevel,
        bossKind: isBossLevel ? bKind : null,
        groups: isBossLevel
          ? [
              {
                delay: 0.4,
                bossKind: bKind,
                ghoul: 2 + Math.floor(extra / 3),
                wraith: 1 + Math.floor(extra / 4),
                acolyte: 1 + Math.floor(extra / 4)
              }
            ]
          : [
              {
                delay: 0.3,
                ghoul: 4 + Math.floor(extra * 0.6),
                knight: 2 + Math.floor(extra / 3),
                acolyte: 2 + Math.floor(extra / 4),
                wraith: 1 + Math.floor(extra / 3)
              },
              {
                delay: 6.5,
                ghoul: 3 + Math.floor(extra * 0.5),
                knight: 2,
                bomber: 2 + Math.floor(extra / 4),
                wraith: 2
              }
            ]
      };
    }

    for (const g of def.groups) {
      state.pendingGroups.push({ ...g, spawned: false });
    }

    state.currentWaveTitle = def.title;
    state.currentWaveIsBoss = Boolean(def.boss);
    const actNum = Math.floor(index / 5) + 1;
    ui.bannerSub.textContent = def.boss
      ? `LEVEL ${index + 1} · BOSS`
      : state.endless
      ? `ENDLESS · LEVEL ${index + 1}`
      : `ACT ${actNum} · LEVEL ${index + 1}`;
    ui.bannerTitle.textContent = def.title;
    ui.waveBanner.classList.remove('hidden');
    state.waveBannerTimer = 1.75;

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
        pending += (g.bossKind ? 1 : 0) + (g.ghoul || 0) + (g.knight || 0) +
                   (g.acolyte || 0) + (g.bomber || 0) + (g.wraith || 0);
      }
    }
    return state.enemies.length + pending;
  }

  // Rare Pickup Spawner & Collector
  function pickRandomDropWeaponId() {
    // Prefer rare weapons different from both currently equipped and most recently dropped
    const poolFresh = RARE_WEAPON_IDS.filter(
      (id) => id !== player.weaponId && id !== state.lastDroppedWeaponId
    );
    const pool = poolFresh.length > 0
      ? poolFresh
      : RARE_WEAPON_IDS.filter((id) => id !== player.weaponId);
    const chosen = pool[Math.floor(Math.random() * pool.length)] || 'fangs';
    state.lastDroppedWeaponId = chosen;
    return chosen;
  }

  function spawnPickup(itemId, rawX, rawY) {
    const def = PICKUP_ITEMS[itemId];
    if (!def) return null;

    let x = clamp(rawX, ARENA.wallPad + 42, ARENA.w - ARENA.wallPad - 42);
    let y = clamp(rawY, ARENA.wallPad + 42, ARENA.h - ARENA.wallPad - 42);
    for (const pil of ARENA.pillars) {
      const dx = x - pil.x;
      const dy = y - pil.y;
      const d = Math.hypot(dx, dy);
      if (d < pil.r + 30) {
        const ang = d > 0.1 ? Math.atan2(dy, dx) : 0;
        x = pil.x + Math.cos(ang) * (pil.r + 32);
        y = pil.y + Math.sin(ang) * (pil.r + 32);
      }
    }

    const p = {
      itemId,
      def,
      x,
      y,
      grace: 0.45,
      life: 18.0,
      maxLife: 18.0,
      bobSeed: rand(0, TAU)
    };
    state.pickups.push(p);
    sfx.dropSpawn();
    spawnPixels(x, y - 6, 8, def.color, 130);
    return p;
  }

  function maybeDropRareLoot(enemy) {
    // Act Bosses (Levels 5, 10, 15, and Endless bosses) ALWAYS drop a rare weapon!
    if (enemy.isBoss) {
      const isFinalCampaignBoss = !state.endless && state.waveIndex === CAMPAIGN_LEVELS.length - 1;
      if (!isFinalCampaignBoss) {
        const wepId = pickRandomDropWeaponId();
        spawnPickup(wepId, enemy.x, enemy.y);
        if (player.hp < 70) {
          spawnPickup('chalice', enemy.x + 48, enemy.y + 10);
        }
        state.killsSinceLastDrop = 0;
      }
      return;
    }

    state.killsSinceLastDrop++;
    if (state.pickups.length >= 2 || state.killsSinceLastDrop < 8) return;

    const baseChance =
      enemy.type === 'knight'
        ? 0.085
        : enemy.type === 'ghoul'
        ? 0.035
        : 0.055;
    const pityTriggered = state.killsSinceLastDrop >= 26 && state.pickups.length === 0;

    if (!pityTriggered && Math.random() > baseChance) return;

    state.killsSinceLastDrop = 0;
    const rollWeapon = player.weaponId === 'katana' ? Math.random() < 0.75 : Math.random() < 0.62;
    if (rollWeapon) {
      spawnPickup(pickRandomDropWeaponId(), enemy.x, enemy.y);
    } else {
      const needSustain = player.hp < 72 || player.blood < 45;
      spawnPickup(needSustain ? 'chalice' : 'signet', enemy.x, enemy.y);
    }
  }

  function collectPickup(p) {
    const def = p.def;
    if (def.kind === 'weapon') {
      equipWeapon(def.weaponId);
      sfx.pickup(true);
      spawnPixels(p.x, p.y - 8, 12, def.color, 180);
      spawnText(player.x, player.y - 26, def.fullName, def.color, 12);
      awardPoints(SCORE_VALUES.pickup, p.x, p.y - 8, false);
    } else if (def.boonId === 'chalice') {
      sfx.pickup(false);
      player.hp = Math.min(player.maxHp, player.hp + 35);
      player.blood = Math.min(player.maxBlood, player.blood + 50);
      spawnPixels(p.x, p.y - 8, 10, '#7df4a8', 165);
      spawnText(player.x, player.y - 26, '+35 HP · +50 BLOOD', '#7df4a8', 12);
      awardPoints(SCORE_VALUES.pickup, p.x, p.y - 8, false);
    } else if (def.boonId === 'signet') {
      sfx.pickup(false);
      player.overchargeTimer = 9.0;
      player.dashStamina = player.maxDash;
      spawnPixels(p.x, p.y - 8, 12, '#f4cc7a', 185);
      spawnText(player.x, player.y - 26, 'ECLIPSE OVERDRIVE!', '#f4cc7a', 12);
      awardPoints(SCORE_VALUES.pickup, p.x, p.y - 8, false);
    }
  }

  function spawnEnemy(type, pos) {
    // Gentle HP scaling across the 20 campaign levels + Endless
    const campaignScale = 1 + Math.min(19, state.waveIndex) * 0.025;
    const endlessScale = state.endless ? 1 + (state.waveIndex - 19) * 0.12 : 1;
    const scaleMult = campaignScale * endlessScale;
    const isBossType = type.startsWith('boss');
    const spawnDur = isBossType ? 0.6 : 0.45;

    if (type === 'ghoul') {
      // 1. GHOUL THRALL — Light skirmisher (weight 1.0)
      const hp = Math.round(42 * scaleMult);
      state.enemies.push({
        type: 'ghoul',
        tier: 'light',
        weight: 1.0,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 14,
        hp,
        maxHp: hp,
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
      // 2. IRON HALBERDIER — Heavy armored charger (weight 2.8, barely budges on light hits!)
      const hp = Math.round(112 * scaleMult);
      state.enemies.push({
        type: 'knight',
        tier: 'heavy',
        weight: 2.8,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 18,
        hp,
        maxHp: hp,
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
      // 3. SANGUINE ACOLYTE — Ranged ritualist (weight 1.25)
      const hp = Math.round(56 * scaleMult);
      state.enemies.push({
        type: 'acolyte',
        tier: 'light',
        weight: 1.25,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 15,
        hp,
        maxHp: hp,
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
      // 4. CINDER ALCHEMIST — Mortar grenadier + death bomb (weight 1.45)
      const hp = Math.round(64 * scaleMult);
      state.enemies.push({
        type: 'bomber',
        tier: 'aoe',
        weight: 1.45,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 16,
        hp,
        maxHp: hp,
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
      // 5. WRAITH STALKER — Agile phantom flanker (weight 0.85, slides furthest on hit)
      const hp = Math.round(68 * scaleMult);
      state.enemies.push({
        type: 'wraith',
        tier: 'medium',
        weight: 0.85,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 15,
        hp,
        maxHp: hp,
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
    } else if (isBossType) {
      const bossKind = type === 'boss' ? 'reaper' : type.replace('boss_', '');
      const bossConfigs = {
        warden:    { title: 'THE IRON WARDEN',     baseHp: 640,  weight: 10.0, speed: 146, radius: 28 },
        archon:    { title: 'THE BLOOD ARCHON',    baseHp: 780,  weight: 7.5,  speed: 136, radius: 26 },
        twinblade: { title: 'THE PALE TWIN-BLADE', baseHp: 880,  weight: 6.5,  speed: 195, radius: 26 },
        reaper:    { title: 'THE SKULL-REAPER',    baseHp: 1020, weight: 9.5,  speed: 158, radius: 30 }
      };
      const cfg = bossConfigs[bossKind] || bossConfigs.reaper;
      const hp = Math.round(cfg.baseHp * endlessScale * (state.waveIndex >= 20 ? 1.25 : 1));

      state.enemies.push({
        type: `boss_${bossKind}`,
        bossKind,
        bossTitle: cfg.title,
        isBoss: true,
        tier: 'heavy',
        weight: cfg.weight,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        z: 0,
        radius: cfg.radius,
        hp,
        maxHp: hp,
        hpTrail: hp,
        enraged: false,
        speed: cfg.speed,
        facing: 1,
        spawnTimer: spawnDur,
        maxSpawnTimer: spawnDur,
        aiState: 'stalk',
        aiTimer: 0.75,
        windupDuration: 0.64,
        attackCooldown: 0.75,
        strikeAngle: 0,
        chainsLeft: 0,
        beamCount: 3,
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

      if (ui.bossName) ui.bossName.textContent = cfg.title;
      ui.bossHud.classList.remove('hidden');
      ui.bossHpFill.style.width = '100%';
      ui.bossHpTrail.style.width = '100%';
    }

    spawnPixels(pos.x, pos.y, 6, '#e02443', 80);
  }

  // --------------------------------------------------------------------------
  // 9. SIMPLIFIED SCORING, LOW-NOISE PIXEL PARTICLES & WEIGHT-BASED KNOCKBACK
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
      life: 0.62,
      maxLife: 0.62
    });
  }

  function spawnPixels(x, y, count, color, speed = 150, angleCenter = null, spread = Math.PI) {
    if (state.particles.length > 95) count = Math.min(count, 3);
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
      attacker.staggerTimer = attacker.isBoss ? 1.4 : attacker.type === 'wraith' ? 2.6 : 2.1;
      if (attacker.isBoss) {
        attacker.staggerImmuneTimer = 2.6;
        attacker.chainsLeft = 0;
        attacker.smashChainsLeft = 0;
      }
      attacker.parryable = false;
      attacker.hitDone = true;
      const pushAng = Math.atan2(attacker.y - player.y, attacker.x - player.x);
      const pushSpd = 260 / Math.sqrt(attacker.weight || 1.0);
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
    const wep = getCurrentWeapon();
    const staggeredMult = enemy.aiState === 'stagger' ? (enemy.isBoss ? 1.4 : 1.5) : 1.0;
    const dmg = Math.round(rawDamage * staggeredMult);
    enemy.hp -= dmg;
    enemy.hurtFlash = 0.12;

    if (!options.noBloodGain) {
      const gain = Math.round((options.bloodGain ?? 6) * wep.bloodMult);
      player.blood = Math.min(player.maxBlood, player.blood + gain);
    }

    // Slight physical knockback scaled inversely by enemy weight!
    const weight = enemy.weight || 1.0;
    const pushSpeed = knockback / weight;
    enemy.vx += Math.cos(hitAngle) * pushSpeed;
    enemy.vy += Math.sin(hitAngle) * pushSpeed;

    if (options.forceStagger && (!enemy.isBoss || enemy.aiState !== 'leap_air')) {
      enemy.aiState = 'stagger';
      enemy.staggerTimer = Math.max(enemy.staggerTimer, enemy.isBoss ? 0.8 : 1.25);
      enemy.parryable = false;
    }

    const heavy = options.heavy || staggeredMult > 1.0;
    sfx.hit(heavy);
    if (heavy) {
      addHitstop(0.036);
      addShake(3.2);
    } else {
      addHitstop(0.015);
    }

    spawnPixels(
      enemy.x,
      enemy.y - 8,
      heavy ? 7 : 4,
      options.cyan ? '#7df4ff' : options.tintColor || '#ff4f6d',
      heavy ? 185 : 130,
      hitAngle,
      0.75
    );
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

    const wep = getCurrentWeapon();
    player.blood = Math.min(player.maxBlood, player.blood + Math.round((enemy.isBoss ? 50 : 9) * wep.bloodMult));

    // Sanguine Scythe vampiric life-leech perk
    if (wep.killHeal > 0 && player.hp < player.maxHp) {
      const healAmt = enemy.isBoss ? wep.killHeal * 5 : wep.killHeal;
      player.hp = Math.min(player.maxHp, player.hp + healAmt);
    }

    stampPixelBlood(enemy.x, enemy.y, enemy.isBoss ? 10 : 4);
    spawnPixels(enemy.x, enemy.y - 8, enemy.isBoss ? 22 : 9, '#e02443', enemy.isBoss ? 240 : 165);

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
    maybeDropRareLoot(enemy);

    if (enemy.isBoss) {
      sfx.bossSlam();
      addHitstop(0.11);
      addShake(6);
      ui.bossHud.classList.add('hidden');
    } else {
      addHitstop(0.024);
    }
  }

  // --------------------------------------------------------------------------
  // 10. PLAYER ACTIONS: DASH, PARRY, BLOOD SWEEP & WEAPON SLASH COMBOS
  // --------------------------------------------------------------------------
  function tryStartDash() {
    if (player.dashStamina < 1 || player.dashTimer > 0) return false;
    if (player.attackState === 'blood_sweep') return false;

    player.dashStamina -= 1;
    player.dashTimer = 0.19;
    player.postDashWindow = 0.22;
    player.iframes = Math.max(player.iframes, 0.24);
    player.attackState = 'none';
    player.isDashAttack = false;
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
    updatePlayerFacing();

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
      }
    }

    player.attackState = 'none';
    player.isDashAttack = false;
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
        p.knockback = 180;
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

    updateAiming();
    player.blood -= 50;
    player.dashTimer = 0;
    player.parryTimer = 0;
    player.isDashAttack = false;
    player.attackAngle = player.aimAngle;
    player.attackState = 'blood_sweep';
    player.stateTimer = 0.36;
    player.iframes = Math.max(player.iframes, 0.4);
    player.hitSet.clear();
    updatePlayerFacing();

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
        scale: 3,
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
        damageEnemy(e, 66, 220, ang, {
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

  function fireCrimsonWave(angle, consumeEmpower = true) {
    if (consumeEmpower) player.empowered = false;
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
      damage: consumeEmpower ? 56 : 38,
      knockback: 185,
      life: 1.05,
      maxLife: 1.05
    });
  }

  function fireWeaponSignatureProjectile(kind, angle, dmg, speed, life, scale = 2) {
    state.projectiles.push({
      kind,
      friendly: true,
      pierce: true,
      hitIds: new Set(),
      x: player.x + Math.cos(angle) * 26,
      y: player.y + Math.sin(angle) * 26,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      radius: 20,
      scale,
      damage: dmg,
      knockback: 135,
      life,
      maxLife: life
    });
  }

  // Starts a stationary/non-lunging melee swing facing the attack direction!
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
    const wep = getCurrentWeapon();
    player.parryTimer = 0;
    player.parryActiveElapsed = 0;
    input.freshSlashQueued = 0;
    const angle = player.aimAngle;
    player.attackAngle = angle;
    player.hitSet.clear();

    // Post-dash strike: stops dash cleanly in place (NO forward lunge velocity!)
    if (player.dashTimer > 0 || player.postDashWindow > 0) {
      player.dashTimer = 0;
      player.postDashWindow = 0;
      player.vx = 0;
      player.vy = 0;
      player.isDashAttack = true;
      player.comboStage = 1;
      player.attackState = 'active';
      player.stateTimer = 0.14;
      updatePlayerFacing();

      sfx.slash(2, wep.pitch);
      state.slashArcs.push({
        x: player.x,
        y: player.y,
        followPlayer: true,
        isThrust: true,
        tint: wep.id === 'glaive' ? 'violet' : wep.id === 'fangs' ? 'cyan' : null,
        scale: wep.id === 'glaive' || wep.id === 'greatsword' ? 3 : 2,
        angle,
        radius: wep.dashReach * 0.44,
        life: 0.17,
        maxLife: 0.17
      });

      if (wep.id === 'glaive') {
        fireWeaponSignatureProjectile('glaive_lance', angle, 34, 560, 0.72, 2);
      }
      if (player.empowered) fireCrimsonWave(angle, true);
      else if (player.overchargeTimer > 0) fireCrimsonWave(angle, false);
      return true;
    }

    player.isDashAttack = false;
    if (player.comboResetTimer > 0 && player.comboStage >= 1 && player.comboStage < wep.maxStage) {
      player.comboStage++;
    } else {
      player.comboStage = 1;
    }

    const idx = player.comboStage - 1;
    player.attackState = 'windup';
    player.stateTimer = wep.windup[idx];
    updatePlayerFacing();

    if (player.empowered) {
      fireCrimsonWave(angle, true);
    } else if (player.overchargeTimer > 0) {
      fireCrimsonWave(angle, false);
    }
    return true;
  }

  // Activates the swing hitbox & weapon-specific pixel VFX WITHOUT moving player forward!
  function activatePlayerSlashHitbox() {
    const wep = getCurrentWeapon();
    const st = player.comboStage;
    const isFinisher = st === wep.maxStage;
    const ang = player.attackAngle;

    sfx.slash(isFinisher ? 3 : st, wep.pitch);
    if (isFinisher) addShake(wep.id === 'greatsword' ? 4.5 : 3);

    if (wep.id === 'fangs' && isFinisher) {
      // Twin Shade Fangs 4th-hit X-cross finisher + phantom wave!
      for (const off of [-0.32, 0.32]) {
        state.slashArcs.push({
          x: player.x,
          y: player.y,
          followPlayer: true,
          angle: ang + off,
          flipY: off < 0 ? -1 : 1,
          tint: 'cyan',
          scale: 2,
          radius: 48,
          heavy: true,
          life: 0.18,
          maxLife: 0.18
        });
      }
      fireWeaponSignatureProjectile('crimson_wave', ang, 30, 580, 0.42, 2);
    } else if (wep.id === 'scythe') {
      // Sanguine Scythe wide reaping double-crescent!
      for (const off of [-0.42, 0.42]) {
        state.slashArcs.push({
          x: player.x,
          y: player.y,
          followPlayer: true,
          angle: ang + off,
          flipY: st === 2 ? -1 : 1,
          scale: isFinisher ? 3 : 2,
          radius: isFinisher ? 58 : 48,
          heavy: isFinisher,
          life: isFinisher ? 0.23 : 0.17,
          maxLife: isFinisher ? 0.23 : 0.17
        });
      }
    } else if (wep.id === 'glaive' && st === 1) {
      // Eclipse Glaive long surgical spear-thrust on stage 1
      state.slashArcs.push({
        x: player.x,
        y: player.y,
        followPlayer: true,
        isThrust: true,
        tint: 'violet',
        scale: 3,
        angle: ang,
        radius: 62,
        life: 0.17,
        maxLife: 0.17
      });
    } else {
      state.slashArcs.push({
        x: player.x,
        y: player.y,
        followPlayer: true,
        angle: ang,
        flipY: st % 2 === 0 ? -1 : 1,
        tint: wep.id === 'fangs' ? 'cyan' : wep.id === 'glaive' ? 'violet' : null,
        scale: wep.id === 'greatsword' ? 3 : isFinisher ? 3 : 2,
        radius: wep.reach[st - 1] * 0.48,
        heavy: wep.id === 'greatsword' || isFinisher,
        life: isFinisher ? 0.22 : 0.16,
        maxLife: isFinisher ? 0.22 : 0.16
      });
    }

    if (wep.id === 'glaive' && isFinisher) {
      fireWeaponSignatureProjectile('glaive_lance', ang, 38, 560, 0.8, 2);
    }

    if (wep.id === 'greatsword' && isFinisher) {
      const ix = player.x + Math.cos(ang) * 56;
      const iy = player.y + Math.sin(ang) * 56;
      state.shockwaves.push({
        x: ix,
        y: iy,
        r: 14,
        maxR: 86,
        color: '#f4cc7a',
        width: 2,
        life: 0.22,
        maxLife: 0.22,
        friendly: true,
        damage: 0
      });
    }
  }

  function evaluateActiveMeleeHits() {
    const wep = getCurrentWeapon();
    const ang = player.attackAngle;
    const isDash = player.isDashAttack;
    const idx = clamp(player.comboStage - 1, 0, wep.maxStage - 1);
    const isFinisher = !isDash && player.comboStage === wep.maxStage;

    const reach = isDash ? wep.dashReach : wep.reach[idx];
    const halfArc = isDash ? wep.dashArc : wep.halfArc[idx];
    const dmg = isDash ? wep.dashDmg : wep.dmg[idx];
    const kb = isDash ? wep.dashKb : wep.kb[idx];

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
          heavy: isFinisher || isDash || wep.id === 'greatsword',
          forceStagger: (isFinisher || (wep.id === 'greatsword' && player.comboStage >= 2)) && !e.isBoss,
          bloodGain: isFinisher ? 10 : isDash ? 9 : 6,
          tintColor: wep.color
        });
      }
    }

    if (isFinisher || wep.breakProjectilesAll) {
      for (const p of state.projectiles) {
        if (p.friendly || p.dead) continue;
        const dx = p.x - player.x;
        const dy = p.y - player.y;
        if (Math.hypot(dx, dy) <= reach + 14 && Math.abs(normAngle(Math.atan2(dy, dx) - ang)) <= halfArc) {
          p.dead = true;
          spawnPixels(p.x, p.y, 4, wep.color, 110);
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 11. COLLISIONS & AI FOR 5 ENEMY ARCHETYPES + 4 DISTINCT ACT BOSSES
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

      if (e.isBoss) {
        if (e.bossKind === 'warden') updateWardenBossAI(e, dt);
        else if (e.bossKind === 'archon') updateArchonBossAI(e, dt);
        else if (e.bossKind === 'twinblade') updateTwinbladeBossAI(e, dt);
        else updateReaperBossAI(e, dt);
      } else if (e.type === 'ghoul') updateGhoulAI(e, dt);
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

      // Pillar-crash stun counterplay for Iron Halberdier AND Level 5 Boss (The Iron Warden)!
      if (hitPillar && ((e.type === 'knight' && e.aiState === 'strike') || (e.bossKind === 'warden' && e.aiState === 'charge_act'))) {
        const crashDmg = e.isBoss ? 48 : 30;
        e.aiState = 'stagger';
        e.staggerTimer = e.isBoss ? 2.0 : 2.1;
        e.chainsLeft = 0;
        e.parryable = false;
        e.vx = -e.vx * 0.3;
        e.vy = -e.vy * 0.3;
        e.hp -= crashDmg;
        e.hurtFlash = 0.16;
        sfx.bossSlam();
        addShake(5);
        spawnPixels(e.x, e.y, 10, '#f4cc7a', 175);
        spawnText(e.x, e.y - 24, `CRASH -${crashDmg}`, '#f4cc7a', 12);
        if (e.hp <= 0) killEnemy(e);
      }

      if (e.parryable && Math.hypot(e.x - player.x, e.y - player.y) < 250) {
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

  // 1. Ghoul Thrall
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

  // 2. Iron Halberdier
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
        damagePlayer(24, e.x, e.y, true, e);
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

  // 3. Sanguine Acolyte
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
        e.volleyCount = state.waveIndex >= 11 ? 3 : state.waveIndex >= 5 ? 2 : 1;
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

  // 4. Cinder Alchemist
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

  // 5. Wraith Stalker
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

  function triggerBossEnrageBurst(b, speedNew, spawns) {
    b.enraged = true;
    b.speed = speedNew;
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
      player.vx += Math.cos(pa) * 290;
      player.vy += Math.sin(pa) * 290;
    }
    state.shockwaves.push({
      x: b.x,
      y: b.y,
      r: 22,
      maxR: 205,
      color: '#e02443',
      width: 3,
      life: 0.4,
      maxLife: 0.4,
      friendly: true
    });
    for (const sp of spawns) {
      spawnEnemy(sp, pickPerimeterSpawn());
    }
  }

  // LEVEL 5 BOSS — THE IRON WARDEN (Chained Bull-Charges, Pillar-Crash Counterplay, Shield Shockwave, Lance Sweep)
  function updateWardenBossAI(b, dt) {
    b.hpTrail = lerp(b.hpTrail, Math.max(0, b.hp), Math.min(1, dt * 4.5));
    if (!b.enraged && b.hp <= b.maxHp * 0.5) {
      triggerBossEnrageBurst(b, 174, ['knight', 'ghoul']);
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
        b.attackCooldown = 0.5;
      }
      return;
    }

    if (b.aiState === 'stalk') {
      b.facing = dx >= 0 ? 1 : -1;
      b.x += Math.cos(toPlayer) * b.speed * dt;
      b.y += Math.sin(toPlayer) * b.speed * dt;

      if (b.attackCooldown <= 0) {
        const pool = ['charge', 'sweep', 'slam'].filter((m) => m !== b.lastMove);
        const pick = dist > 230 ? 'charge' : pool[Math.floor(Math.random() * pool.length)];
        b.lastMove = pick;
        sfx.heavyWarn();

        if (pick === 'charge') {
          b.aiState = 'charge_windup';
          b.chainsLeft = b.enraged ? 3 : 2;
          b.windupDuration = b.enraged ? 0.56 : 0.68;
          b.aiTimer = b.windupDuration;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        } else if (pick === 'sweep') {
          b.aiState = 'sweep_windup';
          b.windupDuration = b.enraged ? 0.52 : 0.64;
          b.aiTimer = b.windupDuration;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        } else {
          b.aiState = 'slam_windup';
          b.windupDuration = b.enraged ? 0.56 : 0.68;
          b.aiTimer = b.windupDuration;
          b.hitDone = false;
        }
      }
    } else if (b.aiState === 'charge_windup') {
      b.aiTimer -= dt;
      if (b.aiTimer > 0.24) {
        b.strikeAngle = toPlayer;
        b.facing = dx >= 0 ? 1 : -1;
      }
      b.parryable = b.aiTimer < 0.26;
      if (b.aiTimer <= 0) {
        b.aiState = 'charge_act';
        b.aiTimer = 0.28;
        b.parryable = true;
        b.hitDone = false;
        b.vx = Math.cos(b.strikeAngle) * 760;
        b.vy = Math.sin(b.strikeAngle) * 760;
        sfx.dash();
      }
    } else if (b.aiState === 'charge_act') {
      b.aiTimer -= dt;
      if (!b.hitDone && dist <= b.radius + player.radius + 22) {
        b.hitDone = true;
        damagePlayer(24, b.x, b.y, true, b);
      }
      if (b.aiTimer <= 0) {
        b.parryable = false;
        b.chainsLeft--;
        if (b.chainsLeft > 0) {
          b.aiState = 'charge_windup';
          b.windupDuration = 0.44;
          b.aiTimer = 0.44;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        } else {
          b.aiState = 'recover';
          b.aiTimer = 0.62;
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
        b.aiTimer = 0.3;
        b.parryable = true;
        sfx.slash(3);
        const count = b.enraged ? 4 : 3;
        for (let k = 0; k < count; k++) {
          const ang = b.strikeAngle + (k - (count - 1) / 2) * 0.3;
          state.projectiles.push({
            kind: 'boss_wave',
            friendly: false,
            owner: b,
            x: b.x + Math.cos(ang) * 30,
            y: b.y + Math.sin(ang) * 30,
            vx: Math.cos(ang) * 330,
            vy: Math.sin(ang) * 330,
            angle: ang,
            radius: 15,
            damage: 20,
            life: 2.5,
            maxLife: 2.5
          });
        }
      }
    } else if (b.aiState === 'sweep_act') {
      b.aiTimer -= dt;
      if (!b.hitDone && dist <= b.radius + player.radius + 48) {
        b.hitDone = true;
        damagePlayer(22, b.x, b.y, true, b);
      }
      if (b.aiTimer <= 0) {
        b.parryable = false;
        b.aiState = 'recover';
        b.aiTimer = 0.56;
      }
    } else if (b.aiState === 'slam_windup') {
      b.aiTimer -= dt;
      b.parryable = b.aiTimer < 0.26;
      if (b.aiTimer <= 0) {
        b.parryable = false;
        sfx.bossSlam();
        addShake(5);
        if (dist <= 82) {
          damagePlayer(24, b.x, b.y, true, b);
        }
        state.shockwaves.push({
          x: b.x,
          y: b.y,
          r: 28,
          maxR: b.enraged ? 225 : 185,
          color: '#ff4f6d',
          width: 3,
          life: 0.48,
          maxLife: 0.48,
          friendly: false,
          owner: b,
          damage: 16,
          hitPlayer: false
        });
        b.aiState = 'recover';
        b.aiTimer = 0.6;
      }
    } else if (b.aiState === 'recover') {
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        b.aiState = 'stalk';
        b.attackCooldown = b.enraged ? 0.5 : 0.78;
      }
    }
  }

  // LEVEL 10 BOSS — THE BLOOD ARCHON (Sanctum Blink + Blood-Eclipse Ring, Cinder-Sun Rain, Triple Eclipse Beams)
  function updateArchonBossAI(b, dt) {
    b.hpTrail = lerp(b.hpTrail, Math.max(0, b.hp), Math.min(1, dt * 4.5));
    if (!b.enraged && b.hp <= b.maxHp * 0.5) {
      triggerBossEnrageBurst(b, 162, ['acolyte', 'acolyte']);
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
        b.attackCooldown = 0.5;
      }
      return;
    }

    b.facing = dx >= 0 ? 1 : -1;

    if (b.aiState === 'stalk') {
      // Keeps medium sanctum distance while orbiting smoothly
      let radial = 0;
      if (dist < 200) radial = -0.8;
      else if (dist > 310) radial = 0.9;
      const mx = Math.cos(toPlayer) * radial - Math.sin(toPlayer) * 0.75;
      const my = Math.sin(toPlayer) * radial + Math.cos(toPlayer) * 0.75;
      const len = Math.hypot(mx, my) || 1;
      b.x += (mx / len) * b.speed * dt;
      b.y += (my / len) * b.speed * dt;

      if (b.attackCooldown <= 0) {
        const pool = ['nova', 'beams', 'rain'].filter((m) => m !== b.lastMove);
        const pick = pool[Math.floor(Math.random() * pool.length)];
        b.lastMove = pick;

        if (pick === 'nova') {
          // Teleport near sanctum center or opposite side before casting Eclipse Ring!
          const oldX = b.x;
          const oldY = b.y;
          const spots = [
            { x: ARENA.w * 0.5, y: ARENA.h * 0.5 },
            { x: ARENA.w * 0.34, y: ARENA.h * 0.5 },
            { x: ARENA.w * 0.66, y: ARENA.h * 0.5 }
          ];
          spots.sort((s1, s2) => Math.abs(Math.hypot(s1.x - player.x, s1.y - player.y) - 210) - Math.abs(Math.hypot(s2.x - player.x, s2.y - player.y) - 210));
          b.x = spots[0].x;
          b.y = spots[0].y;
          state.blinkTrails.push({ x0: oldX, y0: oldY - 18, x1: b.x, y1: b.y - 18, life: 0.32, maxLife: 0.32 });
          spawnPixels(oldX, oldY - 16, 8, '#ff4f6d', 140);
          spawnPixels(b.x, b.y - 16, 8, '#f4cc7a', 140);
          sfx.blink();

          b.aiState = 'nova_windup';
          b.windupDuration = b.enraged ? 0.56 : 0.68;
          b.aiTimer = b.windupDuration;
        } else if (pick === 'beams') {
          sfx.heavyWarn();
          b.aiState = 'beam_windup';
          b.beamCount = b.enraged ? 5 : 3;
          b.windupDuration = b.enraged ? 0.6 : 0.72;
          b.aiTimer = b.windupDuration;
          b.strikeAngle = toPlayer;
        } else {
          sfx.heavyWarn();
          b.aiState = 'rain_windup';
          b.windupDuration = 0.55;
          b.aiTimer = 0.55;
        }
      }
    } else if (b.aiState === 'nova_windup') {
      b.aiTimer -= dt;
      b.parryable = b.aiTimer < 0.24;
      if (b.aiTimer <= 0) {
        b.parryable = false;
        sfx.bloodSweep();
        const count = b.enraged ? 12 : 8;
        const rotOffset = state.time * 0.7;
        for (let k = 0; k < count; k++) {
          const ang = rotOffset + (k * TAU) / count;
          state.projectiles.push({
            kind: 'orb',
            friendly: false,
            owner: b,
            x: b.x + Math.cos(ang) * 26,
            y: b.y + Math.sin(ang) * 26,
            vx: Math.cos(ang) * 265,
            vy: Math.sin(ang) * 265,
            angle: ang,
            radius: 11,
            damage: 17,
            life: 3.1,
            maxLife: 3.1
          });
        }
        b.aiState = 'recover';
        b.aiTimer = 0.62;
      }
    } else if (b.aiState === 'beam_windup') {
      b.aiTimer -= dt;
      if (b.aiTimer > 0.22) b.strikeAngle = toPlayer;
      b.parryable = b.aiTimer < 0.24;
      if (b.aiTimer <= 0) {
        b.parryable = false;
        sfx.slash(3);
        const count = b.beamCount || 3;
        for (let k = 0; k < count; k++) {
          const ang = b.strikeAngle + (k - (count - 1) / 2) * 0.24;
          state.projectiles.push({
            kind: 'boss_wave',
            friendly: false,
            owner: b,
            x: b.x + Math.cos(ang) * 28,
            y: b.y + Math.sin(ang) * 28,
            vx: Math.cos(ang) * 410,
            vy: Math.sin(ang) * 410,
            angle: ang,
            radius: 16,
            damage: 22,
            life: 2.6,
            maxLife: 2.6
          });
        }
        b.aiState = 'recover';
        b.aiTimer = 0.58;
      }
    } else if (b.aiState === 'rain_windup') {
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        const count = b.enraged ? 4 : 3;
        for (let k = 0; k < count; k++) {
          const ang = (k * TAU) / count + rand(-0.3, 0.3);
          const distOff = k === 0 ? 18 : rand(75, 130);
          const tx = clamp(player.x + Math.cos(ang) * distOff, ARENA.wallPad + 54, ARENA.w - ARENA.wallPad - 54);
          const ty = clamp(player.y + Math.sin(ang) * distOff, ARENA.wallPad + 54, ARENA.h - ARENA.wallPad - 54);
          state.mortars.push({
            startX: b.x,
            startY: b.y - 24,
            x: b.x,
            y: b.y - 24,
            targetX: tx,
            targetY: ty,
            z: 20,
            elapsed: -k * 0.12,
            duration: 0.9,
            blastRadius: 64,
            playerDamage: 20,
            enemyDamage: 0,
            droppedOnDeath: false
          });
        }
        b.aiState = 'recover';
        b.aiTimer = 0.65;
      }
    } else if (b.aiState === 'recover') {
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        b.aiState = 'stalk';
        b.attackCooldown = b.enraged ? 0.52 : 0.8;
      }
    }
  }

  // LEVEL 15 BOSS — THE PALE TWIN-BLADE (Chained Phantom Flank Blinks, Criss-Cross Crescent Fan, Razor X-Dash)
  function updateTwinbladeBossAI(b, dt) {
    b.hpTrail = lerp(b.hpTrail, Math.max(0, b.hp), Math.min(1, dt * 4.5));
    if (!b.enraged && b.hp <= b.maxHp * 0.5) {
      triggerBossEnrageBurst(b, 224, ['wraith', 'wraith']);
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
      const flank = toPlayer + Math.sin(b.animTime * 2.5) * 0.65;
      b.x += Math.cos(flank) * b.speed * dt;
      b.y += Math.sin(flank) * b.speed * dt;

      if (b.attackCooldown <= 0) {
        const pool = ['flurry', 'fan', 'xdash'].filter((m) => m !== b.lastMove);
        const pick = pool[Math.floor(Math.random() * pool.length)];
        b.lastMove = pick;

        if (pick === 'flurry') {
          b.chainsLeft = b.enraged ? 3 : 2;
          performTwinbladeBlink(b);
        } else if (pick === 'fan') {
          sfx.heavyWarn();
          b.aiState = 'sweep_windup';
          b.windupDuration = b.enraged ? 0.5 : 0.6;
          b.aiTimer = b.windupDuration;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        } else {
          sfx.heavyWarn();
          b.aiState = 'charge_windup';
          b.chainsLeft = 1;
          b.windupDuration = b.enraged ? 0.5 : 0.62;
          b.aiTimer = b.windupDuration;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        }
      }
    } else if (b.aiState === 'flurry_windup') {
      b.aiTimer -= dt;
      if (b.aiTimer > 0.22) {
        b.strikeAngle = toPlayer;
        b.facing = dx >= 0 ? 1 : -1;
      }
      b.parryable = b.aiTimer < 0.25;
      if (b.aiTimer <= 0) {
        b.aiState = 'flurry_act';
        b.aiTimer = 0.2;
        b.parryable = true;
        b.hitDone = false;
        b.vx = Math.cos(b.strikeAngle) * 580;
        b.vy = Math.sin(b.strikeAngle) * 580;
        sfx.slash(2, 1.25);
      }
    } else if (b.aiState === 'flurry_act') {
      b.aiTimer -= dt;
      if (!b.hitDone && dist <= b.radius + player.radius + 32) {
        b.hitDone = true;
        damagePlayer(22, b.x, b.y, true, b);
      }
      if (b.aiTimer <= 0) {
        b.parryable = false;
        b.chainsLeft--;
        if (b.chainsLeft > 0) {
          performTwinbladeBlink(b);
        } else {
          b.aiState = 'recover';
          b.aiTimer = 0.6;
        }
      }
    } else if (b.aiState === 'sweep_windup') {
      b.aiTimer -= dt;
      if (b.aiTimer > 0.2) {
        b.strikeAngle = toPlayer;
        b.facing = dx >= 0 ? 1 : -1;
      }
      b.parryable = b.aiTimer < 0.24;
      if (b.aiTimer <= 0) {
        b.aiState = 'sweep_act';
        b.aiTimer = 0.26;
        b.parryable = true;
        sfx.slash(3, 1.18);
        const count = b.enraged ? 5 : 4;
        for (let k = 0; k < count; k++) {
          const ang = b.strikeAngle + (k - (count - 1) / 2) * 0.25;
          state.projectiles.push({
            kind: 'boss_wave',
            friendly: false,
            owner: b,
            x: b.x + Math.cos(ang) * 28,
            y: b.y + Math.sin(ang) * 28,
            vx: Math.cos(ang) * 400,
            vy: Math.sin(ang) * 400,
            angle: ang,
            radius: 15,
            damage: 21,
            life: 2.4,
            maxLife: 2.4
          });
        }
      }
    } else if (b.aiState === 'sweep_act') {
      b.aiTimer -= dt;
      if (!b.hitDone && dist <= b.radius + player.radius + 44) {
        b.hitDone = true;
        damagePlayer(22, b.x, b.y, true, b);
      }
      if (b.aiTimer <= 0) {
        b.parryable = false;
        b.aiState = 'recover';
        b.aiTimer = 0.54;
      }
    } else if (b.aiState === 'charge_windup') {
      b.aiTimer -= dt;
      if (b.aiTimer > 0.22) {
        b.strikeAngle = toPlayer;
        b.facing = dx >= 0 ? 1 : -1;
      }
      b.parryable = b.aiTimer < 0.25;
      if (b.aiTimer <= 0) {
        b.aiState = 'charge_act';
        b.aiTimer = 0.24;
        b.parryable = true;
        b.hitDone = false;
        b.vx = Math.cos(b.strikeAngle) * 840;
        b.vy = Math.sin(b.strikeAngle) * 840;
        sfx.slash(3, 1.3);
      }
    } else if (b.aiState === 'charge_act') {
      b.aiTimer -= dt;
      if (!b.hitDone && dist <= b.radius + player.radius + 26) {
        b.hitDone = true;
        damagePlayer(25, b.x, b.y, true, b);
      }
      if (b.aiTimer <= 0) {
        b.parryable = false;
        b.aiState = 'recover';
        b.aiTimer = 0.58;
      }
    } else if (b.aiState === 'recover') {
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        b.aiState = 'stalk';
        b.attackCooldown = b.enraged ? 0.45 : 0.72;
      }
    }
  }

  function performTwinbladeBlink(b) {
    const oldX = b.x;
    const oldY = b.y;
    const sideAng = rand(0, TAU);
    b.x = clamp(player.x + Math.cos(sideAng) * 105, ARENA.wallPad + 44, ARENA.w - ARENA.wallPad - 44);
    b.y = clamp(player.y + Math.sin(sideAng) * 105, ARENA.wallPad + 44, ARENA.h - ARENA.wallPad - 44);
    resolveArenaBoundsAndPillars(b);

    state.blinkTrails.push({ x0: oldX, y0: oldY - 18, x1: b.x, y1: b.y - 18, life: 0.3, maxLife: 0.3 });
    spawnPixels(oldX, oldY - 14, 7, '#f2eadf', 135);
    spawnPixels(b.x, b.y - 14, 7, '#ff4f6d', 135);
    sfx.blink();

    b.aiState = 'flurry_windup';
    b.windupDuration = b.enraged ? 0.46 : 0.54;
    b.aiTimer = b.windupDuration;
    b.strikeAngle = Math.atan2(player.y - b.y, player.x - b.x);
    b.facing = Math.cos(b.strikeAngle) >= 0 ? 1 : -1;
    b.hitDone = false;
  }

  // LEVEL 20 FINAL BOSS — THE SKULL-REAPER
  function updateReaperBossAI(b, dt) {
    b.hpTrail = lerp(b.hpTrail, Math.max(0, b.hp), Math.min(1, dt * 4.5));
    if (!b.enraged && b.hp <= b.maxHp * 0.55) {
      triggerBossEnrageBurst(b, 188, ['ghoul', 'wraith']);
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

    const wep = getCurrentWeapon();
    player.animTime += dt;
    player.hpTrail = lerp(player.hpTrail, player.hp, Math.min(1, dt * 5));
    if (player.overchargeTimer > 0) {
      player.overchargeTimer = Math.max(0, player.overchargeTimer - dt);
    }
    const dashRegenRate = player.overchargeTimer > 0 ? 1.15 : 0.58;
    player.dashStamina = Math.min(player.maxDash, player.dashStamina + dt * dashRegenRate);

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
          ? wep.attackMoveMult
          : player.parryTimer > 0
          ? 0.5
          : 1.0;

      const overchargeMult = player.overchargeTimer > 0 ? 1.12 : 1.0;
      const baseSpeed = 278 * wep.speedMult * overchargeMult * moveMult;
      player.x += (mx * baseSpeed + player.vx) * dt;
      player.y += (my * baseSpeed + player.vy) * dt;

      const pdamp = Math.exp(-11 * dt);
      player.vx *= pdamp;
      player.vy *= pdamp;
    }

    if (player.attackState === 'windup') {
      player.stateTimer -= dt;
      if (player.stateTimer <= 0) {
        const idx = clamp(player.comboStage - 1, 0, wep.maxStage - 1);
        player.attackState = 'active';
        player.stateTimer = wep.active[idx];
        activatePlayerSlashHitbox();
        evaluateActiveMeleeHits();
      }
    } else if (player.attackState === 'active') {
      player.stateTimer -= dt;
      evaluateActiveMeleeHits();
      if (player.stateTimer <= 0) {
        const idx = clamp(player.comboStage - 1, 0, wep.maxStage - 1);
        player.attackState = 'recover';
        player.stateTimer = player.isDashAttack ? 0.08 : wep.recover[idx];
        player.comboResetTimer = 0.68;
      }
    } else if (player.attackState === 'recover') {
      player.stateTimer -= dt;
      if (player.stateTimer <= 0) {
        player.attackState = 'none';
        player.isDashAttack = false;
      }
    } else if (player.attackState === 'blood_sweep') {
      player.stateTimer -= dt;
      if (player.stateTimer <= 0) player.attackState = 'none';
    }

    // Update facing cleanly: faces movement direction unless actively attacking!
    updatePlayerFacing();
    resolveArenaBoundsAndPillars(player);

    // Update battlefield pickups
    for (const p of state.pickups) {
      if (p.grace > 0) p.grace -= dt;
      p.life -= dt;
      if (p.grace <= 0 && p.life > 0 && Math.hypot(player.x - p.x, player.y - p.y) <= player.radius + 21) {
        p.collected = true;
        collectPickup(p);
      }
    }
    state.pickups = state.pickups.filter((p) => !p.collected && p.life > 0);

    // Spawn level groups
    state.waveClock += dt;
    let unspawnedGroups = 0;
    for (const g of state.pendingGroups) {
      if (!g.spawned) {
        if (state.waveClock >= g.delay || state.enemies.length === 0) {
          g.spawned = true;
          if (g.bossKind) spawnEnemy(`boss_${g.bossKind}`, pickPerimeterSpawn(true));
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

    // Update arcing mortars & volatile death bombs
    for (const m of state.mortars) {
      m.elapsed += dt;
      if (m.elapsed < 0) continue;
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
          damagePlayer(m.playerDamage, m.targetX, m.targetY, false, null);
        }

        if (m.enemyDamage > 0) {
          for (const e of state.enemies) {
            if (!e.dead && Math.hypot(e.x - m.targetX, e.y - m.targetY) <= m.blastRadius + e.radius) {
              const ang = Math.atan2(e.y - m.targetY, e.x - m.targetX);
              damageEnemy(e, m.enemyDamage, 190, ang, { heavy: true, noBloodGain: true });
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
            damageEnemy(e, p.damage, p.knockback || 150, ang, {
              heavy: true,
              cyan: p.deflected || p.kind === 'crimson_wave',
              tintColor: p.kind === 'glaive_lance' ? '#c79bff' : '#7df4ff',
              forceStagger: !e.isBoss && p.kind !== 'glaive_lance'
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

    // Level Clear Check
    if (unspawnedGroups === 0 && state.enemies.length === 0 && state.mortars.length === 0 && state.mode === 'playing') {
      if (!state.waveClearedAwarded) {
        state.waveClearedAwarded = true;
        const isFinalWin = !state.endless && state.waveIndex >= CAMPAIGN_LEVELS.length - 1;
        sfx.waveClear(isFinalWin);
        const clearBonus = state.currentWaveIsBoss ? SCORE_VALUES.bossLevelClear : SCORE_VALUES.levelClear;
        state.score += clearBonus;
        if (state.score > state.bestScore) {
          state.bestScore = state.score;
          safeSetStorage('blood_crescent_best', state.bestScore);
        }
        if (!isFinalWin) {
          spawnText(player.x, player.y - 22, `+${clearBonus} CLEAR`, '#f4cc7a', 12);
        }
      }
      state.waveClearDelay += dt;
      const transitionWait = state.currentWaveIsBoss ? 1.65 : 1.05;
      if (state.waveClearDelay >= transitionWait) {
        if (!state.endless && state.waveIndex >= CAMPAIGN_LEVELS.length - 1) {
          endRun(true);
        } else {
          const wasBoss = state.currentWaveIsBoss;
          state.waveIndex++;
          const healCap = wasBoss ? 30 : 15;
          const heal = Math.min(healCap, player.maxHp - player.hp);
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
        ? clamp((input.worldMouseX - player.x) * 0.14, -95, 95)
        : Math.cos(player.aimAngle) * 40;
    const lookY =
      input.mode === 'mouse'
        ? clamp((input.worldMouseY - player.y) * 0.14, -65, 65)
        : Math.sin(player.aimAngle) * 28;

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
      ui.endDetail.textContent = 'ALL 20 SANCTUM LEVELS CONQUERED';
      ui.btnEndless.classList.remove('hidden');
    } else {
      ui.endHeading.textContent = 'FALLEN';
      ui.endDetail.textContent = `LEVEL ${state.waveIndex + 1} · ${state.currentWaveTitle}`;
      ui.btnEndless.classList.add('hidden');
    }

    ui.statScore.textContent = state.score.toLocaleString();
    ui.statWave.textContent = state.endless
      ? `${state.waveIndex + 1}`
      : `${Math.min(state.waveIndex + 1, CAMPAIGN_LEVELS.length)}/${CAMPAIGN_LEVELS.length}`;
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
    if (ui.overchargeTag) {
      const showOver = player.overchargeTimer > 0;
      ui.overchargeTag.classList.toggle('hidden', !showOver);
      if (showOver) {
        ui.overchargeTag.textContent = `ECLIPSE ${Math.ceil(player.overchargeTimer)}S`;
      }
    }

    renderHudWeaponBadge(false);

    if (ui.waveLabel) {
      ui.waveLabel.textContent = state.endless
        ? `LVL ${state.waveIndex + 1}`
        : `LVL ${Math.min(state.waveIndex + 1, CAMPAIGN_LEVELS.length)}/${CAMPAIGN_LEVELS.length}`;
    }

    if (ui.waveDotsWrap) {
      const stepInAct = state.waveIndex % 5;
      for (let i = 0; i < ui.waveDots.length; i++) {
        ui.waveDots[i].classList.toggle('cleared', i < stepInAct);
        ui.waveDots[i].classList.toggle('current', i === stepInAct);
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
      ui.touchSlash.classList.toggle('empowered', player.empowered || player.overchargeTimer > 0);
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
        const waveTag = row.victory ? 'CLEARED' : `L${waveNum}`;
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
  // 15. PIXEL-PERFECT RENDERER, FLOOR PICKUPS & TELEGRAPHS
  // --------------------------------------------------------------------------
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

    // 2. Smoldering ember zones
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

    // 3. Strength-Coded Ground Attack Telegraphs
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

    // 5. Shadow-Blink Trails & Dash After-Images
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

    // 6. Rare Battlefield Pickups (Weapons & Boons)
    for (const p of state.pickups) {
      drawPickup(p);
    }

    // 7. Depth-Sorted Pillars, Player, and Enemies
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

    // 8. Crisp Pixel Weapon Slash Crescents
    if (atlas.loaded) {
      for (const a of state.slashArcs) {
        const prog = 1 - clamp(a.life / a.maxLife, 0, 1);
        let groupName = 'vfx_slash_light';
        let frameIdx = Math.min(2, Math.floor(prog * 3));
        if (a.isThrust) {
          groupName = 'vfx_thrust';
          frameIdx = Math.min(1, Math.floor(prog * 2));
        } else if (a.heavy) {
          groupName = 'vfx_slash_heavy';
        }
        const spr = a.tint && atlas.tinted[groupName]?.[a.tint]
          ? atlas.tinted[groupName][a.tint][frameIdx]
          : atlas.frames[groupName][frameIdx];
        const px = a.x + Math.cos(a.angle) * a.radius * 0.58;
        const py = a.y - 10 + Math.sin(a.angle) * a.radius * 0.58;
        drawRotatedPixelSprite(spr, px, py, a.scale || (a.heavy ? 3 : 2), a.angle, a.flipY || 1, 1);
      }
    }

    // 9. Projectiles & Arcing Flasks
    if (atlas.loaded) {
      for (const p of state.projectiles) drawProjectile(p);
      for (const m of state.mortars) {
        if (m.elapsed < 0) continue;
        drawPixelShadow(m.x, m.y + 4, 8, 4);
        const spr = atlas.frames.vfx_flask[Math.floor(state.time * 10) % 2];
        drawRotatedPixelSprite(spr, m.x, m.y - m.z, 2, 0, 1, 1);
      }
    }

    // 10. Crisp Integer Pixel Sparks
    for (const pt of state.particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 11. Pixel Floating Numbers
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

    // 12. Pixel Target Lock Corners
    if (state.lockedTarget && state.mode === 'playing') {
      const t = state.lockedTarget;
      const r = t.radius + 10;
      const tx = Math.round(t.x);
      const ty = Math.round(t.y - 12 - (t.z || 0));
      ctx.fillStyle = t.parryable ? '#7df4ff' : '#ff4f6d';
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

    // 13. Pixel Crosshair Reticle (Mouse Mode)
    if (state.mode === 'playing' && input.mode === 'mouse') {
      drawPixelReticle(Math.round(input.mouseX), Math.round(input.mouseY));
    }
  }

  function drawPickup(p) {
    if (!atlas.loaded || !atlas.frames.pickups) return;
    if (p.life < 3.5 && Math.floor(state.time * 12) % 2 === 0) return;

    const ix = Math.round(p.x);
    const iy = Math.round(p.y);
    const bob = Math.round(Math.sin(state.time * 4.5 + p.bobSeed) * 3);
    const spr = atlas.frames.pickups[p.def.iconIndex];

    drawPixelShadow(ix, iy + 8, 12, 5);

    // Crisp pixel pedestal ring
    ctx.strokeStyle = p.def.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(ix, iy + 6, 16, 7, 0, 0, TAU);
    ctx.stroke();

    // 2x pixel weapon/boon icon
    if (spr) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spr, ix - 32, iy - 38 + bob, 64, 64);
      ctx.restore();
    }

    // Crisp pixel label above pickup
    ctx.font = '10px "BloodPixel", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#06030a';
    ctx.fillText(p.def.label, ix + 2, iy - 34 + bob + 2);
    ctx.fillStyle = p.def.color;
    ctx.fillText(p.def.label, ix, iy - 34 + bob);
  }

  function drawAllTelegraphs() {
    // 1. Arcing Mortar / Dropped Volatile Bomb Target Circles (AMBER = Unparryable AOE!)
    for (const m of state.mortars) {
      const t = clamp(Math.max(0, m.elapsed) / m.duration, 0, 1);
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

      ctx.strokeStyle = '#ffe28a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, Math.round(r * t)), 0, TAU);
      ctx.stroke();

      ctx.fillStyle = '#ff9836';
      ctx.fillRect(-5, -1, 10, 2);
      ctx.fillRect(-1, -5, 2, 10);
      ctx.restore();
    }

    // 2. Enemy & Boss Attack Telegraphs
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
      } else if ((e.type === 'wraith' && e.aiState === 'windup') || (e.bossKind === 'twinblade' && e.aiState === 'flurry_windup')) {
        const coneLen = e.isBoss ? 124 : 96;
        const coneW = e.isBoss ? 34 : 24;
        ctx.save();
        ctx.translate(Math.round(e.x), Math.round(e.y));
        ctx.rotate(e.strikeAngle);
        const col = isParryNow ? '#7df4ff' : '#e6d8de';
        ctx.fillStyle = isParryNow ? 'rgba(125, 244, 255, 0.16)' : 'rgba(224, 36, 67, 0.16)';
        ctx.strokeStyle = col;
        ctx.lineWidth = e.isBoss ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(coneLen, -coneW);
        ctx.lineTo(coneLen, coneW);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isParryNow ? '#7df4ff' : '#ff4f6d';
        ctx.fillRect(0, -2, Math.round(coneLen * prog), 4);
        ctx.restore();
      } else if ((e.type === 'knight' && e.aiState === 'windup') || (e.isBoss && e.aiState === 'charge_windup')) {
        const len = e.isBoss ? 245 : 195;
        const halfW = e.isBoss ? 24 : 18;
        ctx.save();
        ctx.translate(Math.round(e.x), Math.round(e.y));
        ctx.rotate(e.strikeAngle);
        ctx.fillStyle = isParryNow ? 'rgba(125, 244, 255, 0.2)' : 'rgba(224, 36, 67, 0.18)';
        ctx.fillRect(0, -halfW, Math.round(len * prog), halfW * 2);

        ctx.strokeStyle = isParryNow ? '#7df4ff' : '#e02443';
        ctx.lineWidth = e.isBoss ? 3 : 2;
        ctx.strokeRect(0, -halfW, len, halfW * 2);
        ctx.strokeStyle = isParryNow ? '#ffffff' : 'rgba(244, 204, 122, 0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(3, -halfW + 3, len - 6, halfW * 2 - 6);
        ctx.restore();
      } else if (e.isBoss && (e.aiState === 'leap_crouch' || e.aiState === 'leap_air')) {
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
      } else if (e.isBoss && (e.aiState === 'slam_windup' || e.aiState === 'nova_windup')) {
        const r = e.aiState === 'slam_windup' ? 92 : 76;
        ctx.save();
        ctx.translate(Math.round(e.x), Math.round(e.y));
        ctx.fillStyle = isParryNow ? 'rgba(125, 244, 255, 0.18)' : 'rgba(224, 36, 67, 0.14)';
        ctx.strokeStyle = isParryNow ? '#7df4ff' : '#f4cc7a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, Math.round(r * prog), 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (e.isBoss && e.aiState === 'beam_windup') {
        const count = e.beamCount || 3;
        ctx.save();
        ctx.strokeStyle = isParryNow ? '#7df4ff' : '#ff4f6d';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        for (let k = 0; k < count; k++) {
          const ang = e.strikeAngle + (k - (count - 1) / 2) * 0.24;
          ctx.beginPath();
          ctx.moveTo(Math.round(e.x), Math.round(e.y));
          ctx.lineTo(Math.round(e.x + Math.cos(ang) * 260), Math.round(e.y + Math.sin(ang) * 260));
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  function drawPixelPillar(pil) {
    const ix = Math.round(pil.x);
    const iy = Math.round(pil.y);
    const r = pil.r;

    drawPixelShadow(ix + 3, iy + 8, r, Math.round(r * 0.65));

    ctx.fillStyle = '#1b1524';
    ctx.fillRect(ix - r, iy - r + 6, r * 2, r * 2 - 12);
    ctx.fillRect(ix - r + 6, iy - r, r * 2 - 12, r * 2);

    ctx.fillStyle = '#2d243b';
    ctx.fillRect(ix - r + 4, iy - r + 4, r * 2 - 10, r * 2 - 12);

    ctx.strokeStyle = '#5a2236';
    ctx.lineWidth = 2;
    ctx.strokeRect(ix - r + 4, iy - r + 4, r * 2 - 8, r * 2 - 8);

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

    const wep = getCurrentWeapon();
    ctx.strokeStyle =
      player.parryTimer > 0
        ? '#ffffff'
        : player.overchargeTimer > 0
        ? '#f4cc7a'
        : (state.parryAlertActive && input.mode !== 'mouse') || player.empowered
        ? '#7df4ff'
        : wep.id !== 'katana'
        ? wep.color
        : 'rgba(224, 36, 67, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(ix, iy + 7, 16, 7, 0, 0, TAU);
    ctx.stroke();

    // Only draw close-in aim square when actively attacking, parrying, or twin-stick/drag aiming
    // so there is never an orbiting dot pointing behind the character while walking!
    if (
      player.attackState !== 'none' ||
      player.parryTimer > 0 ||
      input.arrowAimActive ||
      input.slashDragAngle !== null
    ) {
      const pointerAng = player.attackState !== 'none' ? player.attackAngle : player.aimAngle;
      const ax = Math.round(ix + Math.cos(pointerAng) * 24);
      const ay = Math.round(iy + 2 + Math.sin(pointerAng) * 24);
      ctx.fillStyle = player.empowered ? '#7df4ff' : wep.color;
      ctx.fillRect(ax - 2, ay - 2, 4, 4);
    }

    let group = 'player_idle';
    let idx = Math.floor(player.animTime * 5) % 4;
    const { mag } = getMovementVector();

    if (player.parryTimer > 0) {
      group = 'player_parry';
      idx = Math.floor(player.animTime * 14) % 2;
    } else if (player.dashTimer > 0 || (player.isDashAttack && player.attackState === 'active')) {
      group = 'player_dash';
      idx = Math.floor(player.animTime * 16) % 3;
    } else if (player.attackState === 'blood_sweep') {
      group = 'player_slash2';
      idx = 1 + (Math.floor(player.animTime * 20) % 3);
    } else if (player.attackState !== 'none') {
      const isFinisher = player.comboStage === wep.maxStage;
      group = isFinisher ? 'player_slash3' : player.comboStage % 2 === 0 ? 'player_slash2' : 'player_slash1';
      if (player.attackState === 'windup') idx = 0;
      else if (player.attackState === 'active') idx = 1 + (Math.floor(player.animTime * 18) % 2);
      else idx = 3;
    } else if (mag > 0.1) {
      group = 'player_run';
      idx = Math.floor(player.animTime * 12) % 6;
    }

    const spr = player.hurtFlash > 0 ? atlas.tinted[group].white[idx] : atlas.frames[group][idx];
    const alpha = player.iframes > 0 && player.dashTimer <= 0 && Math.floor(state.time * 22) % 2 === 0 ? 0.6 : 1;
    drawAnchoredSprite(spr, ix, iy + 8, 2, player.facing, alpha);
  }

  function drawEnemy(e) {
    if (!atlas.loaded) return;

    const ix = Math.round(e.x);
    const iy = Math.round(e.y);
    drawPixelShadow(ix, iy + (e.isBoss ? 14 : 8), e.isBoss ? 26 : 13, e.isBoss ? 10 : 5);

    const floatBob = e.bossKind === 'archon' ? Math.round(Math.sin(e.animTime * 4) * 3) : 0;
    const footY = iy + (e.isBoss ? 14 : 8) - Math.round(e.z || 0) + floatBob;
    let group, idx;

    if (e.isBoss) {
      if (e.bossKind === 'warden' || e.bossKind === 'archon' || e.bossKind === 'twinblade') {
        group = `boss_${e.bossKind}`;
        const inWindup = e.aiState.endsWith('_windup') || e.aiState === 'stagger';
        const inAct = e.aiState.endsWith('_act');
        if (inWindup) idx = 2;
        else if (inAct) idx = 3;
        else idx = Math.floor(e.animTime * 5) % 2;
      } else {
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

    // Sanguine Acolyte visible orb-assembly indicator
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

    const inWindup = e.aiState.endsWith('windup') || e.aiState === 'leap_crouch';

    if (e.parryable) {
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

    if (e.aiState === 'stagger') {
      ctx.fillStyle = '#7df4ff';
      for (let s = 0; s < 3; s++) {
        const a = state.time * 6 + (s * TAU) / 3;
        ctx.fillRect(Math.round(ix + Math.cos(a) * 12) - 2, Math.round(headTopY + Math.sin(a) * 4) - 2, 4, 4);
      }
    }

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
      drawRotatedPixelSprite(atlas.frames.vfx_wave_cyan[phase], p.x, p.y, p.scale || 3, ang, 1, 1);
    } else if (p.kind === 'glaive_lance') {
      const spr = atlas.tinted.vfx_thrust.violet[phase] || atlas.frames.vfx_thrust[phase];
      drawRotatedPixelSprite(spr, p.x, p.y, p.scale || 2, ang, 1, 1);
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
      : player.empowered || player.overchargeTimer > 0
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

  // Expose debug helper (#boss1 -> L5 Warden, #boss2 -> L10 Archon, #boss3 -> L15 Twin-Blade, #boss/#boss4 -> L20 Reaper)
  window.__BLOOD_CRESCENT__ = {
    state,
    player,
    input,
    atlas,
    WEAPONS,
    CAMPAIGN_LEVELS,
    setInputMode,
    equipWeapon,
    spawnPickup,
    spawnEnemy,
    stepSimulation: updateSimulation,
    endRun,
    jumpToBossWave(bossNum = 4) {
      if (!atlas.loaded) return;
      const levelIdx = bossNum === 1 ? 4 : bossNum === 2 ? 9 : bossNum === 3 ? 14 : 19;
      startNewRun(false, true);
      state.enemies = [];
      state.projectiles = [];
      state.mortars = [];
      state.waveIndex = levelIdx;
      player.blood = 75;
      beginWave(levelIdx);
      updateHud();
    }
  };

  // Boot
  paintBaseArenaFloor();
  syncControlOverlays();

  atlas
    .load('assets/sprites.png?v=3')
    .then(() => {
      renderHudWeaponBadge(true);
      ui.btnStart.disabled = false;
      ui.btnStart.textContent = 'PLAY';
      const h = window.location.hash;
      if (h.includes('boss1')) {
        window.__BLOOD_CRESCENT__.jumpToBossWave(1);
      } else if (h.includes('boss2')) {
        window.__BLOOD_CRESCENT__.jumpToBossWave(2);
      } else if (h.includes('boss3')) {
        window.__BLOOD_CRESCENT__.jumpToBossWave(3);
      } else if (h.includes('boss')) {
        window.__BLOOD_CRESCENT__.jumpToBossWave(4);
      } else if (h.includes('leaderboard')) {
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
