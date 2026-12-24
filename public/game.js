/* ============================================================================
 * BLOOD CRESCENT — 2D Dark Fantasy Top-Down Combat Arena
 * Zero-dependency vanilla HTML5 Canvas + Web Audio + Sprite Slicer/Chroma-Keyer
 * ============================================================================ */
(() => {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. VERIFIED SPRITE SHEET FRAME DEFINITIONS (assets/spritesheet.jpg 1024x632)
  // --------------------------------------------------------------------------
  const SPRITE_DEFS = {
    player_idle: [
      [628, 21, 12, 16], [640, 21, 12, 16], [653, 21, 12, 16], [665, 21, 12, 16]
    ],
    player_run: [
      [626, 38, 13, 16], [640, 38, 12, 16], [653, 38, 12, 16],
      [665, 38, 12, 16], [677, 38, 13, 16], [693, 38, 12, 16]
    ],
    player_slash1: [
      [705, 38, 11, 16], [715, 37, 10, 17], [724, 37, 10, 17], [734, 38, 13, 16]
    ],
    player_slash2: [
      [802, 20, 14, 17], [816, 20, 16, 17], [833, 20, 14, 17]
    ],
    player_slash3: [
      [774, 38, 13, 16], [788, 38, 13, 16], [801, 38, 14, 16], [815, 38, 13, 16]
    ],
    player_dash: [
      [709, 65, 13, 15], [723, 65, 14, 15], [738, 65, 13, 15], [752, 65, 13, 15]
    ],
    enemy_shadow: [
      [141, 20, 14, 18], [158, 20, 14, 18], [175, 20, 14, 18],
      [202, 20, 14, 18], [218, 20, 15, 18], [235, 20, 15, 18]
    ],
    enemy_knight: [
      [720, 101, 15, 17], [737, 101, 15, 17], [754, 101, 16, 17],
      [772, 101, 15, 17], [788, 101, 15, 17], [804, 101, 15, 17]
    ],
    enemy_caster: [
      [693, 118, 13, 17], [706, 118, 13, 17], [719, 118, 13, 17],
      [732, 118, 13, 17], [745, 118, 13, 17], [758, 118, 14, 17]
    ],
    vfx_crescents: [
      [320, 198, 19, 23], // 0: crimson-white vertical crescent
      [459, 187, 15, 35], // 1: tall sweeping crimson blade arc
      [485, 185, 26, 25], // 2: heavy diagonal crimson-white cleave arc
      [501, 297, 25, 25], // 3: wide C-shaped crimson crescent
      [824, 118, 18, 17], // 4: white-hot crescent wave A
      [842, 118, 17, 17], // 5: white-hot crescent wave B
      [642, 206, 17, 15], // 6: swirling blood vortex A
      [658, 206, 16, 15]  // 7: swirling blood vortex B
    ],
    vfx_projectiles: [
      [355, 387, 26, 14], // 0: heavy crimson-white comet wave
      [397, 344, 22, 14], // 1: medium crimson comet bolt
      [541, 362, 22, 9],  // 2: razor dash-thrust crimson beam
      [547, 331, 17, 17], // 3: crimson starburst spell orb A
      [322, 360, 16, 17]  // 4: crimson starburst spell orb B
    ],
    vfx_blood: [
      [666, 143, 38, 16], // 0: dark crimson blood surge A
      [706, 143, 38, 16], // 1: dark crimson blood surge B
      [666, 281, 13, 10], // 2: crimson shockwave ring A
      [680, 281, 13, 10]  // 3: crimson shockwave ring B
    ],
    boss_idle: [
      [626, 346, 27, 38], [654, 346, 26, 38], [681, 346, 26, 38],
      [708, 346, 26, 38], [735, 346, 26, 38], [762, 346, 26, 38], [789, 346, 27, 38]
    ],
    boss_leap: [
      [682, 385, 27, 47], [711, 385, 27, 50], [741, 385, 27, 51],
      [770, 385, 28, 51], [800, 385, 31, 47]
    ],
    boss_sweep: [
      [627, 438, 32, 40], [660, 438, 27, 40], [688, 438, 31, 40],
      [721, 438, 38, 40], [760, 438, 38, 40]
    ],
    boss_smash: [
      [764, 530, 34, 46], [629, 577, 37, 50], [667, 577, 35, 50],
      [704, 577, 41, 46], [748, 577, 25, 46], [776, 577, 26, 50]
    ]
  };

  // --------------------------------------------------------------------------
  // 2. CANVAS SPRITE EXTRACTOR & EUCLIDEAN DARK CHROMA-KEYER
  // --------------------------------------------------------------------------
  class SpriteAtlas {
    constructor() {
      this.frames = {};
      this.tinted = {};
      this.loaded = false;
    }

    load(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          this.extractAll(img);
          this.loaded = true;
          resolve(this);
        };
        img.onerror = (err) => reject(err);
        img.src = src;
      });
    }

    extractAll(img) {
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = img.width;
      srcCanvas.height = img.height;
      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      sctx.drawImage(img, 0, 0);

      for (const [group, list] of Object.entries(SPRITE_DEFS)) {
        const isVfx = group.startsWith('vfx_');
        this.frames[group] = [];
        this.tinted[group] = { white: [], crimson: [], cyan: [] };

        for (const [x, y, w, h] of list) {
          const frameCanvas = this.sliceAndKey(sctx, x, y, w, h, isVfx);
          this.frames[group].push(frameCanvas);
          this.tinted[group].white.push(this.makeSilhouette(frameCanvas, '#ffffff', 0.92));
          this.tinted[group].crimson.push(this.makeSilhouette(frameCanvas, '#ff1e3c', 0.78));
          this.tinted[group].cyan.push(this.makeSilhouette(frameCanvas, '#7df4ff', 0.85));
        }
      }
    }

    sliceAndKey(sctx, x, y, w, h, isVfx) {
      const imgData = sctx.getImageData(x, y, w, h);
      const d = imgData.data;
      const alphas = new Uint8Array(w * h);
      const isSmallChar = !isVfx && w <= 18;

      // Estimate local background from perimeter pixels (handles JPEG halo variation in dense rows)
      let bgR = 33, bgG = 32, bgB = 31;
      if (isSmallChar) {
        const rs = [], gs = [], bs = [];
        for (let py = 0; py < h; py++) {
          for (let px = 0; px < w; px++) {
            if (px === 0 || px === w - 1 || py === 0 || py === h - 1) {
              const i = (py * w + px) * 4;
              if (d[i] < 85 && d[i + 1] < 75 && d[i + 2] < 75) {
                rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]);
              }
            }
          }
        }
        if (rs.length >= 6) {
          rs.sort((a, b) => a - b); gs.sort((a, b) => a - b); bs.sort((a, b) => a - b);
          const mid = rs.length >> 1;
          bgR = rs[mid]; bgG = gs[mid]; bgB = bs[mid];
        }
      }

      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const idx = (py * w + px) * 4;
          let r = d[idx];
          let g = d[idx + 1];
          let b = d[idx + 2];

          const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
          const redness = Math.max(0, r - Math.max(g, b));

          let a = 0;
          if (isVfx) {
            const lum = Math.max(r, g, b);
            const eff = Math.max(0, lum - 36) + redness * 0.9;
            if (eff < 16) a = 0;
            else if (eff < 45) a = Math.round((255 * (eff - 16)) / 29);
            else a = 255;

            r = Math.min(255, Math.round(r * 1.15));
            g = Math.min(255, Math.round(g * 1.04));
            b = Math.min(255, Math.round(b * 1.04));
          } else if (isSmallChar) {
            // Dense small characters: suppress noisy JPEG background & eliminate rectangular box corners
            const lum = (r + g + b) / 3;
            const eff = dist + redness * 0.85 + Math.max(0, lum - 58) * 0.45;
            if (eff < 24) a = 0;
            else if (eff < 36) a = Math.round((255 * (eff - 24)) / 12);
            else a = 255;

            // Elliptical humanoid silhouette falloff removes rectangular corner artifacts completely
            const nx = (px + 0.5 - w * 0.5) / (w * 0.5);
            const ny = (py + 0.5 - h * 0.5) / (h * 0.52);
            const rad = Math.hypot(nx, ny);
            if (rad > 0.88) {
              const cornerFade = clamp((1.14 - rad) / 0.26, 0, 1);
              a = Math.round(a * cornerFade);
            }

            r = Math.max(0, Math.min(255, Math.round((r - 26) * 1.22 + 20 + redness * 0.18)));
            g = Math.max(0, Math.min(255, Math.round((g - 26) * 1.18 + 18)));
            b = Math.max(0, Math.min(255, Math.round((b - 26) * 1.18 + 20)));
          } else {
            // Large Skull-Reaper Boss frames
            const eff = dist + redness * 0.68;
            if (eff < 15.5) a = 0;
            else if (eff < 24) a = Math.round((255 * (eff - 15.5)) / 8.5);
            else a = 255;

            r = Math.max(0, Math.min(255, Math.round((r - 24) * 1.16 + 22 + redness * 0.14)));
            g = Math.max(0, Math.min(255, Math.round((g - 24) * 1.14 + 20)));
            b = Math.max(0, Math.min(255, Math.round((b - 24) * 1.14 + 22)));
          }

          d[idx] = r;
          d[idx + 1] = g;
          d[idx + 2] = b;
          d[idx + 3] = a;
          alphas[py * w + px] = a;
        }
      }

      // Flood-strip dull background remnants connected to the outer border on small dense sprites
      if (isSmallChar) {
        const visited = new Uint8Array(w * h);
        const queue = [];
        for (let py = 0; py < h; py++) {
          for (let px = 0; px < w; px++) {
            if (px === 0 || px === w - 1 || py === 0 || py === h - 1) {
              const p = py * w + px;
              visited[p] = 1;
              queue.push(p);
            }
          }
        }
        while (queue.length > 0) {
          const p = queue.pop();
          const idx = p * 4;
          const r = d[idx], g = d[idx + 1], b = d[idx + 2];
          const redness = Math.max(0, r - Math.max(g, b));
          const lum = Math.max(r, g, b);
          if (lum < 76 && redness < 22) {
            d[idx + 3] = 0;
            alphas[p] = 0;
            const px = p % w;
            const py = (p / w) | 0;
            const nbs = [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]];
            for (const [nx, ny] of nbs) {
              if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                const np = ny * w + nx;
                if (!visited[np]) {
                  visited[np] = 1;
                  queue.push(np);
                }
              }
            }
          }
        }
      }

      // Remove isolated 1-2px JPEG edge noise specks
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const p = py * w + px;
          if (alphas[p] === 0) continue;
          let neighbors = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = px + dx;
              const ny = py + dy;
              if (nx >= 0 && nx < w && ny >= 0 && ny < h && alphas[ny * w + nx] > 50) {
                neighbors++;
              }
            }
          }
          const onBorder = px <= 1 || px >= w - 2 || py <= 1 || py >= h - 2;
          if (neighbors <= 1 || (onBorder && neighbors <= 2 && alphas[p] < 190)) {
            d[p * 4 + 3] = 0;
          }
        }
      }

      const raw = document.createElement('canvas');
      raw.width = w;
      raw.height = h;
      raw.getContext('2d').putImageData(imgData, 0, 0);

      // Apply EPX / Scale2x pixel-art upscaling + crisp 1px dark gothic outline on characters
      if (!isVfx) {
        return this.upscaleEPXWithOutline(imgData, w, h, isSmallChar);
      }
      return raw;
    }

    upscaleEPXWithOutline(imgData, w, h, addOutline) {
      const s = imgData.data;
      const ow = w * 2 + 2;
      const oh = h * 2 + 2;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = ow;
      outCanvas.height = oh;
      const octx = outCanvas.getContext('2d');
      const outImg = octx.createImageData(ow, oh);
      const dst = outImg.data;

      const getPx = (px, py) => {
        if (px < 0 || px >= w || py < 0 || py >= h) return [0, 0, 0, 0];
        const i = (py * w + px) * 4;
        return [s[i], s[i + 1], s[i + 2], s[i + 3]];
      };

      const similar = (a, b) => {
        if ((a[3] > 40) !== (b[3] > 40)) return false;
        if (a[3] <= 40 && b[3] <= 40) return true;
        return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 78;
      };

      const setDst = (dx, dy, c) => {
        const i = (dy * ow + dx) * 4;
        dst[i] = c[0]; dst[i + 1] = c[1]; dst[i + 2] = c[2]; dst[i + 3] = c[3];
      };

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const P = getPx(x, y);
          const A = getPx(x, y - 1);
          const B = getPx(x + 1, y);
          const C = getPx(x - 1, y);
          const D = getPx(x, y + 1);

          let p1 = P, p2 = P, p3 = P, p4 = P;
          if (!similar(C, B) && !similar(A, D)) {
            if (similar(C, A)) p1 = A[3] > C[3] ? A : C;
            if (similar(A, B)) p2 = A[3] > B[3] ? A : B;
            if (similar(D, C)) p3 = D[3] > C[3] ? D : C;
            if (similar(B, D)) p4 = D[3] > B[3] ? D : B;
          }

          const ox = x * 2 + 1;
          const oy = y * 2 + 1;
          setDst(ox, oy, p1);
          setDst(ox + 1, oy, p2);
          setDst(ox, oy + 1, p3);
          setDst(ox + 1, oy + 1, p4);
        }
      }

      // Add crisp 1px dark obsidian silhouette rim so small characters pop sharply against tiles
      if (addOutline) {
        const copy = new Uint8ClampedArray(dst);
        for (let y = 1; y < oh - 1; y++) {
          for (let x = 1; x < ow - 1; x++) {
            const idx = (y * ow + x) * 4;
            if (copy[idx + 3] > 35) continue;
            const hasOpaqueNeighbor =
              copy[((y - 1) * ow + x) * 4 + 3] > 110 ||
              copy[((y + 1) * ow + x) * 4 + 3] > 110 ||
              copy[(y * ow + (x - 1)) * 4 + 3] > 110 ||
              copy[(y * ow + (x + 1)) * 4 + 3] > 110;
            if (hasOpaqueNeighbor) {
              dst[idx] = 10;
              dst[idx + 1] = 6;
              dst[idx + 2] = 12;
              dst[idx + 3] = 215;
            }
          }
        }
      }

      octx.putImageData(outImg, 0, 0);
      return outCanvas;
    }

    makeSilhouette(srcCanvas, color, alpha) {
      const c = document.createElement('canvas');
      c.width = srcCanvas.width;
      c.height = srcCanvas.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(srcCanvas, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(0, 0, c.width, c.height);
      return c;
    }
  }

  // --------------------------------------------------------------------------
  // 3. PROCEDURAL WEB AUDIO DARK FANTASY SYNTHESIZER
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

    noiseBuffer(duration = 0.25) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * duration);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.38));
      }
      return buf;
    }

    slash(stage = 1) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Airy blade whoosh
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(stage === 3 ? 0.26 : 0.16);
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      const baseF = stage === 1 ? 1150 : stage === 2 ? 860 : 620;
      filt.frequency.setValueAtTime(baseF * 1.4, now);
      filt.frequency.exponentialRampToValueAtTime(baseF * 0.45, now + (stage === 3 ? 0.22 : 0.14));
      filt.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(stage === 3 ? 0.28 : 0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (stage === 3 ? 0.24 : 0.15));

      src.connect(filt).connect(gain).connect(ctx.destination);
      src.start(now);

      // Metallic edge ring
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(stage === 3 ? 320 : 480 + stage * 70, now);
      osc.frequency.exponentialRampToValueAtTime(130, now + 0.12);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.08, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(og).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    }

    hit(heavy = false) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(heavy ? 145 : 195, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + (heavy ? 0.16 : 0.09));

      const g = ctx.createGain();
      g.gain.setValueAtTime(heavy ? 0.26 : 0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.17 : 0.1));

      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (heavy ? 0.18 : 0.11));
    }

    parry() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Sekiro-inspired resonant metallic bell clang
      const freqs = [1180, 1765, 2640, 3520];
      freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + 0.36);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.15 / (i + 1), now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);
        osc.connect(g).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      });
    }

    parryStance() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    dash() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(0.14);
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(1600, now);
      filt.frequency.exponentialRampToValueAtTime(240, now + 0.13);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(filt).connect(g).connect(ctx.destination);
      src.start(now);
    }

    bloodSweep() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(0.45);
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(420, now);
      filt.frequency.exponentialRampToValueAtTime(1450, now + 0.22);
      filt.frequency.exponentialRampToValueAtTime(280, now + 0.44);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      src.connect(filt).connect(g).connect(ctx.destination);
      src.start(now);

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.2);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.45);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.18, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(og).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    }

    bossSlam() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.35);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.36, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(0.3);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 540;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.24, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      src.connect(f).connect(ng).connect(ctx.destination);
      src.start(now);
    }

    hurt() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.linearRampToValueAtTime(75, now + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    }
  }

  // --------------------------------------------------------------------------
  // 4. MATH & GEOMETRY HELPERS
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

  // --------------------------------------------------------------------------
  // 5. ARENA & WAVE DEFINITIONS
  // --------------------------------------------------------------------------
  const ARENA = {
    w: 1520,
    h: 980,
    wallPad: 58,
    pillars: [
      { x: 410, y: 280, r: 28 },
      { x: 1110, y: 280, r: 28 },
      { x: 410, y: 700, r: 28 },
      { x: 1110, y: 700, r: 28 }
    ]
  };

  const WAVES = [
    {
      title: 'SHADOWS AT THE GATE',
      groups: [
        { delay: 0.3, shadow: 5, knight: 0, caster: 0 },
        { delay: 5.0, shadow: 5, knight: 1, caster: 0 }
      ]
    },
    {
      title: 'CRIMSON VANGUARD',
      groups: [
        { delay: 0.4, shadow: 5, knight: 1, caster: 2 },
        { delay: 6.5, shadow: 6, knight: 1, caster: 1 }
      ]
    },
    {
      title: 'COVENANT OF BLOOD',
      groups: [
        { delay: 0.4, shadow: 5, knight: 2, caster: 2 },
        { delay: 7.0, shadow: 6, knight: 2, caster: 2 }
      ]
    },
    {
      title: 'NIGHT OF THE ECLIPSE',
      groups: [
        { delay: 0.4, shadow: 7, knight: 2, caster: 3 },
        { delay: 7.5, shadow: 7, knight: 3, caster: 2 }
      ]
    },
    {
      title: 'THE SKULL-REAPER',
      boss: true,
      groups: [
        { delay: 0.6, boss: 1, shadow: 2, knight: 0, caster: 1 }
      ]
    }
  ];

  // --------------------------------------------------------------------------
  // 6. DOM ELEMENTS & INITIALIZATION
  // --------------------------------------------------------------------------
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const ui = {
    hud: document.getElementById('hud'),
    controlsStrip: document.getElementById('controls-strip'),
    vignette: document.getElementById('vignette-overlay'),
    flash: document.getElementById('flash-overlay'),
    hpText: document.getElementById('hp-text'),
    hpFill: document.getElementById('hp-fill'),
    hpTrail: document.getElementById('hp-trail'),
    bloodText: document.getElementById('blood-text'),
    bloodFill: document.getElementById('blood-fill'),
    bloodBadge: document.getElementById('blood-ready-badge'),
    dashPips: Array.from(document.querySelectorAll('#dash-pips .dash-pip-fill')),
    empoweredBadge: document.getElementById('empowered-badge'),
    waveNum: document.getElementById('wave-num'),
    waveName: document.getElementById('wave-name'),
    enemiesLeft: document.getElementById('enemies-left'),
    scoreVal: document.getElementById('score-val'),
    comboBox: document.getElementById('combo-box'),
    comboMult: document.getElementById('combo-mult'),
    comboTimerFill: document.getElementById('combo-timer-fill'),
    waveBanner: document.getElementById('wave-banner'),
    bannerSub: document.getElementById('banner-sub'),
    bannerTitle: document.getElementById('banner-title'),
    parryPrompt: document.getElementById('parry-prompt'),
    bossHud: document.getElementById('boss-hud'),
    bossName: document.getElementById('boss-name'),
    bossPhase: document.getElementById('boss-phase'),
    bossHpFill: document.getElementById('boss-hp-fill'),
    bossHpTrail: document.getElementById('boss-hp-trail'),
    titleScreen: document.getElementById('title-screen'),
    pauseScreen: document.getElementById('pause-screen'),
    endScreen: document.getElementById('end-screen'),
    endEyebrow: document.getElementById('end-eyebrow'),
    endHeading: document.getElementById('end-heading'),
    endDetail: document.getElementById('end-detail'),
    statScore: document.getElementById('stat-score'),
    statWave: document.getElementById('stat-wave'),
    statCombo: document.getElementById('stat-combo'),
    statParries: document.getElementById('stat-parries'),
    statKills: document.getElementById('stat-kills'),
    statBest: document.getElementById('stat-best'),
    btnStart: document.getElementById('btn-start'),
    btnResume: document.getElementById('btn-resume'),
    btnRestartPause: document.getElementById('btn-restart-pause'),
    btnRetry: document.getElementById('btn-retry'),
    btnEndless: document.getElementById('btn-endless'),
    btnMute: document.getElementById('btn-mute'),
    btnPause: document.getElementById('btn-pause')
  };

  const atlas = new SpriteAtlas();
  const sfx = new SoundEngine();

  // Persistent floor layer (gothic tiles + persistent blood splatters)
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = ARENA.w;
  floorCanvas.height = ARENA.h;
  const floorCtx = floorCanvas.getContext('2d');

  function paintBaseArenaFloor() {
    const f = floorCtx;
    f.fillStyle = '#110d14';
    f.fillRect(0, 0, ARENA.w, ARENA.h);

    // Carved stone grid tiles with subtle variation
    const tile = 64;
    for (let y = 0; y < ARENA.h; y += tile) {
      for (let x = 0; x < ARENA.w; x += tile) {
        const shade = ((x * 13 + y * 7) % 11) - 5;
        f.fillStyle = `rgb(${19 + shade}, ${15 + Math.floor(shade * 0.7)}, ${22 + shade})`;
        f.fillRect(x + 1, y + 1, tile - 2, tile - 2);

        // Subtle stone bevel & cracks
        f.strokeStyle = 'rgba(255, 220, 230, 0.025)';
        f.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }

    // Center Cursed Blood Crescent Sanctum Sigil
    const cx = ARENA.w / 2;
    const cy = ARENA.h / 2;
    f.save();
    f.translate(cx, cy);
    f.strokeStyle = 'rgba(175, 24, 42, 0.22)';
    f.lineWidth = 3;
    f.beginPath();
    f.arc(0, 0, 210, 0, TAU);
    f.stroke();

    f.lineWidth = 1.5;
    f.strokeStyle = 'rgba(175, 24, 42, 0.16)';
    f.beginPath();
    f.arc(0, 0, 178, 0, TAU);
    f.stroke();

    // Inner crescent & ritual spokes
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      f.beginPath();
      f.moveTo(Math.cos(a) * 95, Math.sin(a) * 95);
      f.lineTo(Math.cos(a) * 210, Math.sin(a) * 210);
      f.stroke();
    }

    // Carved crimson crescent emblem in center
    f.fillStyle = 'rgba(165, 20, 38, 0.14)';
    f.beginPath();
    f.arc(0, 0, 82, 0, TAU);
    f.fill();
    f.fillStyle = '#130f16';
    f.beginPath();
    f.arc(24, -12, 70, 0, TAU);
    f.fill();
    f.restore();

    // Perimeter Sanctum Walls
    const pad = ARENA.wallPad;
    f.strokeStyle = 'rgba(210, 42, 60, 0.35)';
    f.lineWidth = 4;
    f.strokeRect(pad, pad, ARENA.w - pad * 2, ARENA.h - pad * 2);

    f.fillStyle = '#08050a';
    f.fillRect(0, 0, ARENA.w, pad - 2);
    f.fillRect(0, ARENA.h - pad + 2, ARENA.w, pad);
    f.fillRect(0, 0, pad - 2, ARENA.h);
    f.fillRect(ARENA.w - pad + 2, 0, pad, ARENA.h);
  }

  function addBloodDecal(x, y, amount = 1, angle = 0) {
    const f = floorCtx;
    f.save();
    f.translate(x, y);
    f.rotate(angle);

    // Optional extracted blood surge stamp for heavy kills
    if (amount >= 1.4 && atlas.loaded && Math.random() < 0.65) {
      const spr = atlas.frames.vfx_blood[Math.random() < 0.5 ? 0 : 1];
      f.globalAlpha = 0.38;
      const sc = rand(1.1, 1.8) * Math.min(amount, 2.2);
      f.drawImage(spr, (-spr.width * sc) / 2, (-spr.height * sc) / 2, spr.width * sc, spr.height * sc);
    }

    const drops = Math.floor(4 + amount * 5);
    for (let i = 0; i < drops; i++) {
      const dist = rand(0, 26 * amount);
      const spread = rand(-0.65, 0.65);
      const dx = Math.cos(spread) * dist;
      const dy = Math.sin(spread) * dist * 0.75;
      const rad = rand(2.2, 6.5 * Math.sqrt(amount));
      const dark = Math.random() < 0.5;
      f.fillStyle = dark ? 'rgba(72, 6, 16, 0.55)' : 'rgba(138, 12, 26, 0.48)';
      f.beginPath();
      f.ellipse(dx, dy, rad * rand(0.9, 1.5), rad * rand(0.6, 1.0), spread, 0, TAU);
      f.fill();
    }
    f.restore();
  }

  // --------------------------------------------------------------------------
  // 7. GAME STATE & ENTITIES
  // --------------------------------------------------------------------------
  const input = {
    keys: Object.create(null),
    mouseX: window.innerWidth * 0.6,
    mouseY: window.innerHeight * 0.5,
    worldMouseX: ARENA.w * 0.6,
    worldMouseY: ARENA.h * 0.5,
    lmbQueued: 0,
    rmbQueued: 0,
    dashQueued: 0,
    specialQueued: 0
  };

  const state = {
    mode: 'title', // 'title' | 'playing' | 'paused' | 'gameover' | 'victory'
    endless: false,
    time: 0,
    hitstop: 0,
    shake: 0,
    shakeX: 0,
    shakeY: 0,
    camX: ARENA.w / 2,
    camY: ARENA.h / 2,
    waveIndex: 0,
    waveBannerTimer: 0,
    parryPromptTimer: 0,
    pendingGroups: [],
    waveClock: 0,
    waveClearDelay: 0,
    score: 0,
    bestScore: Number(localStorage.getItem('blood_crescent_best') || 0),
    combo: 0,
    maxCombo: 1,
    comboTimer: 0,
    parriesLanded: 0,
    kills: 0,
    enemies: [],
    projectiles: [],
    slashArcs: [],
    shockwaves: [],
    afterImages: [],
    particles: [],
     embers: [],
    floatingTexts: [],
    lockedTarget: null,
    parryAlertActive: false
  };

  const player = {
    x: ARENA.w / 2,
    y: ARENA.h / 2 + 80,
    vx: 0,
    vy: 0,
    radius: 17,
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
    // Attack combo machine
    attackState: 'none', // 'none' | 'windup' | 'active' | 'recover' | 'blood_sweep'
    comboStage: 0,       // 1, 2, 3, or 4 (dash-thrust)
    comboResetTimer: 0,
    stateTimer: 0,
    attackAngle: 0,
    hitSet: new Set(),
    // Parry machine
    parryTimer: 0,       // active parry window (>0 means parrying!)
    parryCooldown: 0,
    animTime: 0,
    afterImageTick: 0
  };

  function initAmbientEmbers() {
    state.embers = [];
    for (let i = 0; i < 45; i++) {
      state.embers.push({
        x: rand(60, ARENA.w - 60),
        y: rand(60, ARENA.h - 60),
        vx: rand(-14, 14),
        vy: rand(-26, -8),
        size: rand(1.2, 2.8),
        alpha: rand(0.2, 0.75),
        hueCrimson: Math.random() < 0.75
      });
    }
  }

  // --------------------------------------------------------------------------
  // 8. RESET, WAVE SPAWNING & ENEMY CONSTRUCTORS
  // --------------------------------------------------------------------------
  function startNewRun(endlessContinue = false) {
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
      state.score = 0;
      state.combo = 0;
      state.maxCombo = 1;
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
    player.parryCooldown = 0;

    state.enemies = [];
    state.projectiles = [];
    state.slashArcs = [];
    state.shockwaves = [];
    state.afterImages = [];
    state.particles = [];
    state.floatingTexts = [];
    state.hitstop = 0;
    state.shake = 0;
    state.camX = player.x;
    state.camY = player.y;

    state.mode = 'playing';
    canvas.classList.add('combat-cursor');
    ui.titleScreen.classList.add('hidden');
    ui.pauseScreen.classList.add('hidden');
    ui.endScreen.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    ui.controlsStrip.classList.remove('hidden');

    beginWave(state.waveIndex);
    updateHud();
  }

  function beginWave(index) {
    state.waveClock = 0;
    state.waveClearDelay = 0;
    state.pendingGroups = [];

    let def;
    if (index < WAVES.length) {
      def = WAVES[index];
    } else {
      const extra = index - WAVES.length + 1;
      const isBossWave = index % 3 === 1;
      def = {
        title: isBossWave ? `ECLIPSE REAPER TIER ${extra}` : `ENDLESS BLOOD MOON ${extra}`,
        boss: isBossWave,
        groups: [
          { delay: 0.5, boss: isBossWave ? 1 : 0, shadow: 5 + extra * 2, knight: 2 + Math.floor(extra / 2), caster: 2 + Math.floor(extra / 2) },
          { delay: 7.5, shadow: 5 + extra, knight: 2, caster: 2 }
        ]
      };
    }

    for (const g of def.groups) {
      state.pendingGroups.push({ ...g, spawned: false });
    }

    const totalWavesLabel = state.endless ? `WAVE ${index + 1}` : `WAVE ${index + 1} / ${WAVES.length}`;
    ui.waveNum.textContent = totalWavesLabel;
    ui.waveName.textContent = def.title;

    ui.bannerSub.textContent = def.boss ? 'HERALD OF THE ECLIPSE APPROACHES' : totalWavesLabel;
    ui.bannerTitle.textContent = def.title;
    ui.waveBanner.classList.remove('hidden');
    state.waveBannerTimer = 2.6;

    if (!def.boss) {
      ui.bossHud.classList.add('hidden');
    }
  }

  function pickPerimeterSpawn(preferBossTop = false) {
    const pad = ARENA.wallPad + 48;
    if (preferBossTop) {
      return { x: ARENA.w / 2, y: pad + 75 };
    }
    for (let tries = 0; tries < 12; tries++) {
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

  function spawnEnemy(type, pos) {
    const scaleMult = state.endless ? 1 + (state.waveIndex - 4) * 0.14 : 1;
    if (type === 'shadow') {
      state.enemies.push({
        type: 'shadow',
        name: 'Shadow Soldier',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 16,
        hp: Math.round(42 * scaleMult),
        maxHp: Math.round(42 * scaleMult),
        speed: rand(168, 196),
        facing: 1,
        aiState: 'chase', // 'chase' | 'windup' | 'strike' | 'recover' | 'stagger'
        aiTimer: rand(0.1, 0.4),
        attackCooldown: rand(0.3, 0.9),
        strikeAngle: 0,
        hitDone: false,
        parryable: false,
        staggerTimer: 0,
        hurtFlash: 0,
        animTime: rand(0, 5),
        strafeSeed: rand(-1, 1)
      });
    } else if (type === 'knight') {
      state.enemies.push({
        type: 'knight',
        name: 'Elite Blood-Knight',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 21,
        hp: Math.round(115 * scaleMult),
        maxHp: Math.round(115 * scaleMult),
        speed: 132,
        facing: 1,
        aiState: 'chase',
        aiTimer: 0.4,
        attackCooldown: rand(0.9, 1.6),
        strikeAngle: 0,
        hitDone: false,
        parryable: false,
        staggerTimer: 0,
        hurtFlash: 0,
        animTime: rand(0, 5),
        strafeSeed: Math.random() < 0.5 ? -1 : 1
      });
    } else if (type === 'caster') {
      state.enemies.push({
        type: 'caster',
        name: 'Cultist Phantom',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        radius: 17,
        hp: Math.round(64 * scaleMult),
        maxHp: Math.round(64 * scaleMult),
        speed: 122,
        facing: 1,
        aiState: 'orbit',
        aiTimer: 0.5,
        attackCooldown: rand(1.1, 2.1),
        strikeAngle: 0,
        hitDone: false,
        parryable: false,
        staggerTimer: 0,
        hurtFlash: 0,
        animTime: rand(0, 5),
        strafeSeed: Math.random() < 0.5 ? -1 : 1
      });
    } else if (type === 'boss') {
      const hp = Math.round(820 * scaleMult);
      const boss = {
        type: 'boss',
        isBoss: true,
        name: 'The Skull-Reaper',
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        z: 0, // vertical elevation during aerial leap!
        radius: 34,
        hp,
        maxHp: hp,
        hpTrail: hp,
        enraged: false,
        speed: 136,
        facing: 1,
        aiState: 'stalk', // 'stalk' | 'sweep_windup' | 'sweep_act' | 'leap_crouch' | 'leap_air' | 'smash_windup' | 'smash_act' | 'recover' | 'stagger'
        aiTimer: 1.0,
        attackCooldown: 1.1,
        strikeAngle: 0,
        leapTargetX: pos.x,
        leapTargetY: pos.y,
        leapStartX: pos.x,
        leapStartY: pos.y,
        smashChainsLeft: 0,
        lastMove: '',
        hitDone: false,
        parryable: false,
        staggerTimer: 0,
        hurtFlash: 0,
        animTime: 0
      };
      state.enemies.push(boss);
      ui.bossHud.classList.remove('hidden');
      ui.bossPhase.textContent = 'PHASE I';
      ui.bossHpFill.style.width = '100%';
      ui.bossHpTrail.style.width = '100%';
    }

    // Spawn portal particles
    burstParticles(pos.x, pos.y, 14, '#c8142b', 95);
  }

  // --------------------------------------------------------------------------
  // 9. COMBAT HELPERS: PARTICLES, TEXT, SHAKE, HITSTOP, PARRY
  // --------------------------------------------------------------------------
  function addShake(amount) {
    state.shake = Math.max(state.shake, amount);
  }

  function addHitstop(duration) {
    state.hitstop = Math.max(state.hitstop, duration);
  }

  function screenFlash(color, opacity = 0.25) {
    ui.flash.style.background = color;
    ui.flash.style.opacity = String(opacity);
    setTimeout(() => {
      ui.flash.style.opacity = '0';
    }, 65);
  }

  function spawnText(x, y, text, color = '#ffffff', size = 16) {
    state.floatingTexts.push({
      x: x + rand(-10, 10),
      y: y - 16,
      vy: -54,
      text,
      color,
      size,
      life: 0.72,
      maxLife: 0.72
    });
  }

  function burstParticles(x, y, count, color, speed = 170, angleCenter = null, spread = Math.PI) {
    for (let i = 0; i < count; i++) {
      const ang = angleCenter === null ? rand(0, TAU) : angleCenter + rand(-spread, spread);
      const spd = rand(speed * 0.25, speed);
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: rand(2, 5.2),
        color,
        life: rand(0.2, 0.52),
        maxLife: 0.52,
        drag: 5.5
      });
    }
  }

  function bumpCombo(points) {
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    state.comboTimer = 4.2;
    const mult = 1 + Math.floor(state.combo / 4) * 0.25;
    state.score += Math.round(points * mult);
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      localStorage.setItem('blood_crescent_best', String(state.bestScore));
    }
    ui.comboBox.classList.remove('pop');
    void ui.comboBox.offsetWidth;
    ui.comboBox.classList.add('pop');
  }

  function triggerPerfectParry(sourceX, sourceY, attacker = null) {
    sfx.parry();
    state.parriesLanded++;
    addHitstop(0.075);
    addShake(11);
    screenFlash('radial-gradient(circle, rgba(140,250,255,0.45), rgba(20,90,120,0.08))', 0.85);

    // Instant rewards: restore Dash stamina, grant Blood meter, empower next LMB into Crimson Wave, reset Parry CD!
    player.dashStamina = Math.min(player.maxDash, player.dashStamina + 1.5);
    player.blood = Math.min(player.maxBlood, player.blood + 28);
    player.empowered = true;
    player.parryTimer = 0.08;
    player.parryCooldown = 0; // Chain-parries allowed!
    player.iframes = Math.max(player.iframes, 0.35);

    // Visual sparks (blue/white flash + shockwave ring)
    const mx = (player.x + sourceX) * 0.5;
    const my = (player.y + sourceY) * 0.5;
    burstParticles(mx, my, 24, '#9ff8ff', 310);
    burstParticles(mx, my, 16, '#ffffff', 240);
    state.shockwaves.push({
      x: mx,
      y: my,
      r: 10,
      maxR: 115,
      color: '#8cf6ff',
      width: 4.5,
      life: 0.24,
      maxLife: 0.24,
      friendly: true,
      damage: 0
    });

    // Stagger melee attacker and nearby crowding enemies
    if (attacker) {
      attacker.aiState = 'stagger';
      attacker.staggerTimer = attacker.isBoss ? 1.55 : 2.2;
      attacker.parryable = false;
      attacker.hitDone = true;
      const pushAng = Math.atan2(attacker.y - player.y, attacker.x - player.x);
      const pushSpd = attacker.isBoss ? 160 : 340;
      attacker.vx = Math.cos(pushAng) * pushSpd;
      attacker.vy = Math.sin(pushAng) * pushSpd;
      spawnText(attacker.x, attacker.y - 18, 'STAGGERED!', '#7df4ff', 15);
    }

    for (const e of state.enemies) {
      if (e === attacker) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < 105) {
        e.aiState = 'stagger';
        e.staggerTimer = Math.max(e.staggerTimer, e.isBoss ? 1.0 : 1.5);
        e.parryable = false;
        const pa = Math.atan2(e.y - player.y, e.x - player.x);
        e.vx += Math.cos(pa) * 230;
        e.vy += Math.sin(pa) * 230;
      }
    }

    bumpCombo(120);
    spawnText(player.x, player.y - 26, 'PERFECT PARRY! +WAVE', '#8cf6ff', 17);
    ui.parryPrompt.textContent = 'PERFECT PARRY! • CRIMSON WAVE ARMED';
    ui.parryPrompt.classList.remove('hidden');
    state.parryPromptTimer = 1.15;
  }

  function damagePlayer(amount, srcX, srcY, canParry = true, attacker = null) {
    if (state.mode !== 'playing') return false;

    // Check active Parry window!
    if (canParry && player.parryTimer > 0) {
      triggerPerfectParry(srcX, srcY, attacker);
      return false;
    }

    if (player.iframes > 0) return false;

    player.hp = Math.max(0, player.hp - amount);
    player.iframes = 0.55;
    player.hurtFlash = 0.22;
    state.combo = 0;
    state.comboTimer = 0;

    sfx.hurt();
    addShake(10);
    addHitstop(0.045);
    screenFlash('rgba(210, 14, 32, 0.36)', 0.9);
    burstParticles(player.x, player.y, 16, '#ff2640', 210);
    addBloodDecal(player.x, player.y, 0.9, Math.atan2(player.y - srcY, player.x - srcX));
    spawnText(player.x, player.y - 12, `-${Math.round(amount)}`, '#ff485e', 17);

    const kbAng = Math.atan2(player.y - srcY, player.x - srcX);
    player.vx += Math.cos(kbAng) * 260;
    player.vy += Math.sin(kbAng) * 260;

    if (player.hp <= 0) {
      endRun(false);
    }
    return true;
  }

  function damageEnemy(enemy, rawDamage, knockback, hitAngle, options = {}) {
    const staggeredMult = enemy.aiState === 'stagger' ? 1.5 : 1.0;
    const dmg = Math.round(rawDamage * staggeredMult);
    enemy.hp -= dmg;
    enemy.hurtFlash = 0.14;

    // Build Blood meter on slashes
    if (!options.noBloodGain) {
      player.blood = Math.min(player.maxBlood, player.blood + (options.bloodGain ?? 6));
    }

    // Knockback & light flinch
    const kbResist = enemy.isBoss ? 0.18 : enemy.type === 'knight' ? 0.55 : 1.0;
    enemy.vx += Math.cos(hitAngle) * knockback * kbResist;
    enemy.vy += Math.sin(hitAngle) * knockback * kbResist;

    if (options.forceStagger && (!enemy.isBoss || enemy.aiState !== 'leap_air')) {
      enemy.aiState = 'stagger';
      enemy.staggerTimer = Math.max(enemy.staggerTimer, enemy.isBoss ? 0.8 : 1.25);
      enemy.parryable = false;
    } else if (!enemy.isBoss && enemy.type === 'shadow' && enemy.aiState === 'chase') {
      enemy.aiTimer = Math.max(enemy.aiTimer, 0.12);
    }

    const heavy = options.heavy || staggeredMult > 1.0;
    sfx.hit(heavy);
    if (heavy) {
      addHitstop(0.048);
      addShake(7.5);
    } else {
      addHitstop(0.02);
      addShake(3.2);
    }

    // Blood particles + permanent floor splatter
    burstParticles(enemy.x, enemy.y, heavy ? 16 : 9, '#df152c', heavy ? 250 : 175, hitAngle, 0.85);
    burstParticles(enemy.x, enemy.y, 4, '#ffd7dc', 140, hitAngle, 0.45);
    addBloodDecal(enemy.x, enemy.y, heavy ? 1.35 : 0.7, hitAngle);

    const col = options.cyan ? '#7df4ff' : staggeredMult > 1 ? '#ffd36b' : heavy ? '#ff4d63' : '#f7ecec';
    spawnText(enemy.x, enemy.y - enemy.radius, `${dmg}${staggeredMult > 1 ? '!' : ''}`, col, heavy ? 19 : 15);
    bumpCombo(dmg);

    if (enemy.hp <= 0) {
      killEnemy(enemy, hitAngle);
    }
  }

  function killEnemy(enemy, hitAngle) {
    enemy.dead = true;
    state.kills++;
    player.blood = Math.min(player.maxBlood, player.blood + (enemy.isBoss ? 50 : 9));

    addBloodDecal(enemy.x, enemy.y, enemy.isBoss ? 2.8 : 1.75, hitAngle);
    burstParticles(enemy.x, enemy.y, enemy.isBoss ? 55 : 22, '#e61730', enemy.isBoss ? 360 : 240);
    burstParticles(enemy.x, enemy.y, enemy.isBoss ? 25 : 8, '#580611', 160);

    if (enemy.isBoss) {
      sfx.bossSlam();
      addHitstop(0.14);
      addShake(18);
      screenFlash('rgba(255, 45, 70, 0.5)', 1);
      ui.bossHud.classList.add('hidden');
      bumpCombo(1500);
    } else {
      addHitstop(0.032);
      bumpCombo(enemy.type === 'knight' ? 140 : enemy.type === 'caster' ? 110 : 70);
    }
  }

  // --------------------------------------------------------------------------
  // 10. PLAYER ACTIONS: COMBO SLASHES, CRIMSON WAVE, PARRY, DASH, BLOOD SWEEP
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

    // Move along WASD vector, or toward mouse cursor if standing still
    let dx = (input.keys.KeyD || input.keys.ArrowRight ? 1 : 0) - (input.keys.KeyA || input.keys.ArrowLeft ? 1 : 0);
    let dy = (input.keys.KeyS || input.keys.ArrowDown ? 1 : 0) - (input.keys.KeyW || input.keys.ArrowUp ? 1 : 0);
    const len = Math.hypot(dx, dy);
    if (len > 0.01) {
      player.dashDirX = dx / len;
      player.dashDirY = dy / len;
    } else {
      player.dashDirX = Math.cos(player.aimAngle);
      player.dashDirY = Math.sin(player.aimAngle);
    }
    player.facing = player.dashDirX >= 0 ? 1 : -1;

    sfx.dash();
    burstParticles(player.x, player.y, 14, '#ff2644', 185, Math.atan2(-player.dashDirY, -player.dashDirX), 0.7);
    spawnAfterImage();
    return true;
  }

  function spawnAfterImage() {
    const frames = atlas.tinted.player_dash?.crimson || atlas.frames.player_dash;
    if (!frames || !frames.length) return;
    const spr = frames[Math.floor(Math.random() * frames.length)];
    state.afterImages.push({
      x: player.x,
      y: player.y,
      facing: player.facing,
      spr,
      scale: 1.55,
      life: 0.26,
      maxLife: 0.26
    });
  }

  function tryStartParry() {
    if (player.parryTimer > 0 || player.parryCooldown > 0) return false;
    if (player.attackState === 'blood_sweep') return false;

    // Cancel attack recovery/windup into Parry for crisp reactive defense!
    player.attackState = 'none';
    player.dashTimer = 0;
    player.parryTimer = 0.27;
    player.parryCooldown = 0.52;

    sfx.parryStance();

    // Immediately check if any incoming enemy projectile is right inside parry reach!
    checkProjectileParry();
    return true;
  }

  function checkProjectileParry() {
    if (player.parryTimer <= 0) return;
    for (const p of state.projectiles) {
      if (p.friendly || p.dead) continue;
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      if (d <= player.radius + p.radius + 38) {
        // Deflect projectile back toward nearest enemy or cursor!
        p.friendly = true;
        p.deflected = true;
        let targetAng = player.aimAngle;
        if (p.owner && !p.owner.dead) {
          targetAng = Math.atan2(p.owner.y - p.y, p.owner.x - p.x);
        }
        const spd = Math.max(540, Math.hypot(p.vx, p.vy) * 1.85);
        p.vx = Math.cos(targetAng) * spd;
        p.vy = Math.sin(targetAng) * spd;
        p.damage = Math.round(p.damage * 3.2);
        p.life = 2.2;
        triggerPerfectParry(p.x, p.y, null);
      }
    }
  }

  function tryStartBloodSweep() {
    if (player.blood < 50 || player.attackState === 'blood_sweep') return false;

    player.blood -= 50;
    player.dashTimer = 0;
    player.parryTimer = 0;
    player.attackState = 'blood_sweep';
    player.stateTimer = 0.42;
    player.iframes = Math.max(player.iframes, 0.44);
    player.hitSet.clear();

    sfx.bloodSweep();
    addHitstop(0.055);
    addShake(15);
    screenFlash('radial-gradient(circle, rgba(255,30,60,0.45), rgba(80,0,15,0.15))', 0.95);

    // Spawn 360-degree crimson blade storm visuals & expanding shockwave
    for (let i = 0; i < 6; i++) {
      state.slashArcs.push({
        x: player.x,
        y: player.y,
        followPlayer: true,
        angle: (i * TAU) / 6,
        spinSpeed: 13.5,
        radius: 92 + (i % 2) * 26,
        sprIndex: i % 2 === 0 ? 1 : 3,
        scale: 3.1,
        life: 0.42,
        maxLife: 0.42,
        tint: 'crimson'
      });
    }

    state.shockwaves.push({
      x: player.x,
      y: player.y,
      r: 22,
      maxR: 185,
      color: '#ff1f42',
      width: 7,
      life: 0.36,
      maxLife: 0.36,
      friendly: true,
      damage: 0
    });

    burstParticles(player.x, player.y, 40, '#ff1e3c', 330);

    // Vaporize nearby enemy projectiles & hit enemies in 180px radius
    for (const p of state.projectiles) {
      if (!p.friendly && Math.hypot(p.x - player.x, p.y - player.y) < 190) {
        p.dead = true;
        burstParticles(p.x, p.y, 6, '#ff8095', 130);
      }
    }

    for (const e of state.enemies) {
      if (e.dead) continue;
      if (e.isBoss && e.z > 28) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d <= 182 + e.radius) {
        const ang = Math.atan2(e.y - player.y, e.x - player.x);
        damageEnemy(e, 68, 420, ang, { heavy: true, forceStagger: true, noBloodGain: true });
      }
    }

    spawnText(player.x, player.y - 30, 'BLOOD SWEEP!', '#ff3a58', 19);
    return true;
  }

  function fireCrimsonWave(angle) {
    player.empowered = false;
    sfx.slash(3);
    addShake(8);

    state.projectiles.push({
      kind: 'crimson_wave',
      friendly: true,
      pierce: true,
      hitIds: new Set(),
      x: player.x + Math.cos(angle) * 26,
      y: player.y + Math.sin(angle) * 26,
      vx: Math.cos(angle) * 640,
      vy: Math.sin(angle) * 640,
      angle,
      radius: 34,
      damage: 58,
      knockback: 340,
      life: 1.15,
      maxLife: 1.15
    });

    burstParticles(player.x + Math.cos(angle) * 22, player.y + Math.sin(angle) * 22, 16, '#7df4ff', 220, angle, 0.55);
    spawnText(player.x, player.y - 24, 'CRIMSON WAVE!', '#ff5c77', 16);
  }

  function tryStartSlash() {
    if (player.attackState === 'windup' || player.attackState === 'active' || player.attackState === 'blood_sweep') {
      return false;
    }

    player.parryTimer = 0;
    const angle = player.aimAngle;
    player.attackAngle = angle;
    player.facing = Math.cos(angle) >= 0 ? 1 : -1;
    player.hitSet.clear();

    // Check Dash-Thrust!
    if (player.dashTimer > 0 || player.postDashWindow > 0) {
      player.dashTimer = 0;
      player.postDashWindow = 0;
      player.comboStage = 4; // Dash-Thrust!
      player.attackState = 'active';
      player.stateTimer = 0.17;
      player.vx = Math.cos(angle) * 640;
      player.vy = Math.sin(angle) * 640;

      sfx.slash(2);
      state.slashArcs.push({
        x: player.x,
        y: player.y,
        followPlayer: true,
        isThrust: true,
        angle,
        radius: 52,
        sprIndex: 2,
        scale: 3.0,
        life: 0.19,
        maxLife: 0.19
      });

      if (player.empowered) fireCrimsonWave(angle);
      return true;
    }

    // Advance 3-stage combo
    if (player.comboResetTimer > 0 && player.comboStage >= 1 && player.comboStage < 3) {
      player.comboStage++;
    } else {
      player.comboStage = 1;
    }

    const st = player.comboStage;
    player.attackState = 'windup';
    player.stateTimer = st === 1 ? 0.045 : st === 2 ? 0.06 : 0.11;

    if (player.empowered) {
      fireCrimsonWave(angle);
    }
    return true;
  }

  function activatePlayerSlashHitbox() {
    const st = player.comboStage;
    const ang = player.attackAngle;
    sfx.slash(st === 4 ? 2 : st);

    // Forward step impulse
    const lunge = st === 1 ? 190 : st === 2 ? 240 : st === 3 ? 450 : 520;
    player.vx = Math.cos(ang) * lunge;
    player.vy = Math.sin(ang) * lunge;

    if (st === 3) {
      addShake(6.5);
    }

    // Spawn authentic spritesheet crescent arc VFX
    const sprMap = { 1: 0, 2: 3, 3: 2, 4: 1 };
    state.slashArcs.push({
      x: player.x,
      y: player.y,
      followPlayer: true,
      angle: ang,
      flipArc: st === 2 ? -1 : 1,
      radius: st === 1 ? 44 : st === 2 ? 56 : 68,
      sprIndex: sprMap[st] ?? 0,
      scale: st === 1 ? 2.6 : st === 2 ? 3.1 : 3.7,
      life: st === 3 ? 0.25 : 0.18,
      maxLife: st === 3 ? 0.25 : 0.18,
      heavy: st === 3
    });

    if (st === 3) {
      // Extra outer blood surge wave on stage 3 finisher
      state.slashArcs.push({
        x: player.x,
        y: player.y,
        followPlayer: true,
        angle: ang,
        flipArc: -1,
        radius: 82,
        sprIndex: 4,
        scale: 3.4,
        life: 0.22,
        maxLife: 0.22,
        heavy: true
      });
    }
  }

  function evaluateActiveMeleeHits() {
    const st = player.comboStage;
    const ang = player.attackAngle;
    const reach = st === 1 ? 82 : st === 2 ? 98 : st === 3 ? 118 : 112;
    const halfArc = st === 1 ? 1.05 : st === 2 ? 1.48 : st === 3 ? 1.72 : 0.65;
    const dmg = st === 1 ? 20 : st === 2 ? 28 : st === 3 ? 46 : 34;
    const kb = st === 1 ? 180 : st === 2 ? 245 : st === 3 ? 430 : 290;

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

    // Heavy stage 3 slash can also cleave incoming enemy orbs!
    if (st === 3) {
      for (const p of state.projectiles) {
        if (p.friendly || p.dead) continue;
        const dx = p.x - player.x;
        const dy = p.y - player.y;
        if (Math.hypot(dx, dy) <= reach + 15 && Math.abs(normAngle(Math.atan2(dy, dx) - ang)) <= halfArc) {
          p.dead = true;
          burstParticles(p.x, p.y, 6, '#ff687e', 140);
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 11. COLLISION & OBSTACLE RESOLUTION
  // --------------------------------------------------------------------------
  function resolveArenaBoundsAndPillars(ent) {
    const minX = ARENA.wallPad + ent.radius;
    const maxX = ARENA.w - ARENA.wallPad - ent.radius;
    const minY = ARENA.wallPad + ent.radius;
    const maxY = ARENA.h - ARENA.wallPad - ent.radius;
    ent.x = clamp(ent.x, minX, maxX);
    ent.y = clamp(ent.y, minY, maxY);

    if (ent.z && ent.z > 20) return; // Airborne boss leaps cleanly over pillars

    for (const pil of ARENA.pillars) {
      const dx = ent.x - pil.x;
      const dy = ent.y - pil.y;
      const dist = Math.hypot(dx, dy);
      const minD = ent.radius + pil.r;
      if (dist < minD && dist > 0.001) {
        const push = minD - dist;
        ent.x += (dx / dist) * push;
        ent.y += (dy / dist) * push;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 12. ENEMY & SKULL-REAPER BOSS AI
  // --------------------------------------------------------------------------
  function updateEnemies(dt) {
    let anyParryWindowNear = false;

    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (e.dead) continue;

      e.animTime += dt;
      if (e.hurtFlash > 0) e.hurtFlash = Math.max(0, e.hurtFlash - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      if (e.isBoss) {
        updateBossAI(e, dt);
      } else if (e.type === 'shadow') {
        updateShadowAI(e, dt);
      } else if (e.type === 'knight') {
        updateKnightAI(e, dt);
      } else if (e.type === 'caster') {
        updateCasterAI(e, dt);
      }

      // Soft separation between enemies
      for (let j = i + 1; j < state.enemies.length; j++) {
        const o = state.enemies[j];
        if (o.dead || (e.z > 20) || (o.z > 20)) continue;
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

      resolveArenaBoundsAndPillars(e);

      if (e.parryable && Math.hypot(e.x - player.x, e.y - player.y) < 250) {
        anyParryWindowNear = true;
      }
    }

    // Also check nearby incoming projectiles for reticle parry alert
    for (const p of state.projectiles) {
      if (!p.friendly && !p.dead && Math.hypot(p.x - player.x, p.y - player.y) < 150) {
        anyParryWindowNear = true;
      }
    }

    state.parryAlertActive = anyParryWindowNear;
    state.enemies = state.enemies.filter((e) => !e.dead);
  }

  function updateShadowAI(e, dt) {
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
      const flank = toPlayer + e.strafeSeed * (dist < 160 ? 0.35 : 0.18);
      e.x += Math.cos(flank) * e.speed * dt;
      e.y += Math.sin(flank) * e.speed * dt;

      if (dist < 68 && e.attackCooldown <= 0) {
        e.aiState = 'windup';
        e.aiTimer = 0.36;
        e.strikeAngle = toPlayer;
        e.hitDone = false;
      }
    } else if (e.aiState === 'windup') {
      e.aiTimer -= dt;
      e.parryable = e.aiTimer < 0.24;
      if (e.aiTimer <= 0) {
        e.aiState = 'strike';
        e.aiTimer = 0.16;
        e.parryable = true;
        e.vx = Math.cos(e.strikeAngle) * 370;
        e.vy = Math.sin(e.strikeAngle) * 370;
      }
    } else if (e.aiState === 'strike') {
      e.aiTimer -= dt;
      if (!e.hitDone && Math.hypot(player.x - e.x, player.y - e.y) <= e.radius + player.radius + 20) {
        e.hitDone = true;
        damagePlayer(14, e.x, e.y, true, e);
      }
      if (e.aiTimer <= 0) {
        e.parryable = false;
        e.aiState = 'recover';
        e.aiTimer = 0.42;
        e.attackCooldown = rand(0.7, 1.25);
      }
    } else if (e.aiState === 'recover') {
      e.aiTimer -= dt;
      if (e.aiTimer <= 0) e.aiState = 'chase';
    }
  }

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
      const moveAng = dist > 185 ? toPlayer : toPlayer + e.strafeSeed * 0.95;
      e.x += Math.cos(moveAng) * e.speed * dt;
      e.y += Math.sin(moveAng) * e.speed * dt;

      if (dist < 235 && e.attackCooldown <= 0) {
        e.aiState = 'windup';
        e.aiTimer = 0.56;
        e.strikeAngle = toPlayer;
        e.hitDone = false;
      }
    } else if (e.aiState === 'windup') {
      e.aiTimer -= dt;
      // Track slightly during early windup, lock angle in final 0.25s
      if (e.aiTimer > 0.25) {
        e.strikeAngle = toPlayer;
        e.facing = dx >= 0 ? 1 : -1;
      }
      e.parryable = e.aiTimer < 0.28;
      if (e.aiTimer <= 0) {
        e.aiState = 'strike';
        e.aiTimer = 0.24;
        e.parryable = true;
        e.vx = Math.cos(e.strikeAngle) * 660;
        e.vy = Math.sin(e.strikeAngle) * 660;
        sfx.dash();
      }
    } else if (e.aiState === 'strike') {
      e.aiTimer -= dt;
      // Crimson lance trail particles
      if (Math.random() < 0.7) {
        burstParticles(e.x, e.y, 1, '#ff2640', 60);
      }
      if (!e.hitDone && Math.hypot(player.x - e.x, player.y - e.y) <= e.radius + player.radius + 24) {
        e.hitDone = true;
        damagePlayer(24, e.x, e.y, true, e);
      }
      if (e.aiTimer <= 0) {
        e.parryable = false;
        e.aiState = 'recover';
        e.aiTimer = 0.65;
        e.attackCooldown = rand(1.3, 2.1);
      }
    } else if (e.aiState === 'recover') {
      e.aiTimer -= dt;
      if (e.aiTimer <= 0) e.aiState = 'chase';
    }
  }

  function updateCasterAI(e, dt) {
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
      else if (dist > 370) radial = 1;
      const moveX = Math.cos(toPlayer) * radial - Math.sin(toPlayer) * e.strafeSeed * 0.85;
      const moveY = Math.sin(toPlayer) * radial + Math.cos(toPlayer) * e.strafeSeed * 0.85;
      const len = Math.hypot(moveX, moveY) || 1;
      e.x += (moveX / len) * e.speed * dt;
      e.y += (moveY / len) * e.speed * dt;

      if (e.attackCooldown <= 0) {
        e.aiState = 'cast';
        e.aiTimer = 0.65;
        e.strikeAngle = toPlayer;
      }
    } else if (e.aiState === 'cast') {
      e.aiTimer -= dt;
      e.strikeAngle = toPlayer;
      if (e.aiTimer <= 0) {
        // Fire 1 orb on early waves, or 3-orb spread from wave 3+
        const spreadCount = state.waveIndex >= 2 ? 3 : 1;
        for (let k = 0; k < spreadCount; k++) {
          const offset = spreadCount === 1 ? 0 : (k - 1) * 0.24;
          const ang = e.strikeAngle + offset;
          state.projectiles.push({
            kind: 'orb',
            friendly: false,
            owner: e,
            x: e.x + Math.cos(ang) * 20,
            y: e.y + Math.sin(ang) * 20,
            vx: Math.cos(ang) * 290,
            vy: Math.sin(ang) * 290,
            angle: ang,
            radius: 13,
            damage: 16,
            life: 3.4,
            maxLife: 3.4
          });
        }
        burstParticles(e.x, e.y, 8, '#ff3558', 110);
        e.aiState = 'orbit';
        e.attackCooldown = rand(1.9, 2.9);
      }
    }
  }

  function updateBossAI(b, dt) {
    // Trail bar & Phase II Enrage check at 55% HP
    b.hpTrail = lerp(b.hpTrail, Math.max(0, b.hp), Math.min(1, dt * 4.5));
    if (!b.enraged && b.hp <= b.maxHp * 0.55) {
      b.enraged = true;
      b.speed = 165;
      ui.bossPhase.textContent = 'PHASE II • BLOOD ECLIPSE';
      sfx.bloodSweep();
      addShake(14);
      state.shockwaves.push({
        x: b.x,
        y: b.y,
        r: 20,
        maxR: 230,
        color: '#ff1e3c',
        width: 6,
        life: 0.45,
        maxLife: 0.45,
        friendly: true
      });
      spawnText(b.x, b.y - 42, 'BLOOD ECLIPSE ENRAGED!', '#ff3a58', 20);
      // Summon 2 shadow acolytes on enrage
      spawnEnemy('shadow', pickPerimeterSpawn());
      spawnEnemy('shadow', pickPerimeterSpawn());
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
        // Choose signature attack based on distance & last move
        let pick;
        if (dist > 280 && b.lastMove !== 'leap') {
          pick = Math.random() < 0.65 ? 'leap' : 'sweep';
        } else {
          const pool = ['smash', 'sweep', 'leap'].filter((m) => m !== b.lastMove);
          pick = pool[Math.floor(Math.random() * pool.length)];
        }
        b.lastMove = pick;

        if (pick === 'sweep') {
          b.aiState = 'sweep_windup';
          b.aiTimer = b.enraged ? 0.46 : 0.58;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        } else if (pick === 'leap') {
          b.aiState = 'leap_crouch';
          b.aiTimer = b.enraged ? 0.48 : 0.62;
          b.leapStartX = b.x;
          b.leapStartY = b.y;
          b.leapTargetX = clamp(player.x, ARENA.wallPad + 60, ARENA.w - ARENA.wallPad - 60);
          b.leapTargetY = clamp(player.y, ARENA.wallPad + 60, ARENA.h - ARENA.wallPad - 60);
        } else {
          b.aiState = 'smash_windup';
          b.smashChainsLeft = b.enraged ? 2 : 1;
          b.aiTimer = b.enraged ? 0.5 : 0.64;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        }
      }
    } else if (b.aiState === 'sweep_windup') {
      b.aiTimer -= dt;
      if (b.aiTimer > 0.2) {
        b.strikeAngle = toPlayer;
        b.facing = dx >= 0 ? 1 : -1;
      }
      b.parryable = b.aiTimer < 0.26;
      if (b.aiTimer <= 0) {
        b.aiState = 'sweep_act';
        b.aiTimer = 0.34;
        b.parryable = true;
        sfx.slash(3);
        b.vx = Math.cos(b.strikeAngle) * 280;
        b.vy = Math.sin(b.strikeAngle) * 280;

        // Hurl sweeping fan of crimson crescent projectiles!
        const count = b.enraged ? 5 : 3;
        const step = 0.28;
        for (let k = 0; k < count; k++) {
          const ang = b.strikeAngle + (k - (count - 1) / 2) * step;
          state.projectiles.push({
            kind: 'boss_crescent',
            friendly: false,
            owner: b,
            x: b.x + Math.cos(ang) * 34,
            y: b.y + Math.sin(ang) * 34,
            vx: Math.cos(ang) * (b.enraged ? 390 : 340),
            vy: Math.sin(ang) * (b.enraged ? 390 : 340),
            angle: ang,
            radius: 18,
            damage: 20,
            life: 2.8,
            maxLife: 2.8
          });
        }
      }
    } else if (b.aiState === 'sweep_act') {
      b.aiTimer -= dt;
      if (!b.hitDone && dist <= b.radius + player.radius + 54) {
        b.hitDone = true;
        damagePlayer(24, b.x, b.y, true, b);
      }
      if (b.aiTimer <= 0) {
        b.parryable = false;
        b.aiState = 'recover';
        b.aiTimer = b.enraged ? 0.52 : 0.72;
      }
    } else if (b.aiState === 'leap_crouch') {
      b.aiTimer -= dt;
      // Track player slightly before takeoff
      b.leapTargetX = lerp(b.leapTargetX, clamp(player.x, 110, ARENA.w - 110), dt * 3.5);
      b.leapTargetY = lerp(b.leapTargetY, clamp(player.y, 110, ARENA.h - 110), dt * 3.5);
      if (b.aiTimer <= 0) {
        b.aiState = 'leap_air';
        b.leapDuration = b.enraged ? 0.56 : 0.68;
        b.aiTimer = b.leapDuration;
        b.leapStartX = b.x;
        b.leapStartY = b.y;
        sfx.dash();
        burstParticles(b.x, b.y, 18, '#c8142b', 200);
      }
    } else if (b.aiState === 'leap_air') {
      b.aiTimer -= dt;
      const t = clamp(1 - b.aiTimer / b.leapDuration, 0, 1);
      b.x = lerp(b.leapStartX, b.leapTargetX, t);
      b.y = lerp(b.leapStartY, b.leapTargetY, t);
      b.z = Math.sin(t * Math.PI) * 145;
      b.parryable = t > 0.78;

      if (b.aiTimer <= 0) {
        b.z = 0;
        b.parryable = false;
        sfx.bossSlam();
        addShake(15);

        // Landing impact + expanding Ground Shockwave Ring!
        if (Math.hypot(player.x - b.x, player.y - b.y) <= 84) {
          damagePlayer(28, b.x, b.y, true, b);
        }

        state.shockwaves.push({
          x: b.x,
          y: b.y,
          r: 36,
          maxR: b.enraged ? 260 : 215,
          color: '#ff2442',
          width: 7,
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
              x: b.x + Math.cos(ang) * 28,
              y: b.y + Math.sin(ang) * 28,
              vx: Math.cos(ang) * 275,
              vy: Math.sin(ang) * 275,
              angle: ang,
              radius: 13,
              damage: 16,
              life: 2.6,
              maxLife: 2.6
            });
          }
        }

        burstParticles(b.x, b.y, 32, '#ff2640', 300);
        b.aiState = 'recover';
        b.aiTimer = b.enraged ? 0.6 : 0.85;
      }
    } else if (b.aiState === 'smash_windup') {
      b.aiTimer -= dt;
      if (b.aiTimer > 0.22) {
        b.strikeAngle = toPlayer;
        b.facing = dx >= 0 ? 1 : -1;
      }
      b.parryable = b.aiTimer < 0.28;
      if (b.aiTimer <= 0) {
        b.aiState = 'smash_act';
        b.aiTimer = 0.32;
        b.parryable = true;
        b.hitDone = false;
        sfx.bossSlam();
        addShake(12);
        b.vx = Math.cos(b.strikeAngle) * 390;
        b.vy = Math.sin(b.strikeAngle) * 390;

        // Heavy Crimson Crescent Flail Smash shockwave bolt forward!
        state.projectiles.push({
          kind: 'boss_comet',
          friendly: false,
          owner: b,
          x: b.x + Math.cos(b.strikeAngle) * 42,
          y: b.y + Math.sin(b.strikeAngle) * 42,
          vx: Math.cos(b.strikeAngle) * 450,
          vy: Math.sin(b.strikeAngle) * 450,
          angle: b.strikeAngle,
          radius: 22,
          damage: 26,
          life: 2.2,
          maxLife: 2.2
        });
      }
    } else if (b.aiState === 'smash_act') {
      b.aiTimer -= dt;
      const hitX = b.x + Math.cos(b.strikeAngle) * 44;
      const hitY = b.y + Math.sin(b.strikeAngle) * 44;
      if (!b.hitDone && Math.hypot(player.x - hitX, player.y - hitY) <= 68) {
        b.hitDone = true;
        damagePlayer(30, b.x, b.y, true, b);
      }
      if (b.aiTimer <= 0) {
        b.parryable = false;
        b.smashChainsLeft--;
        if (b.smashChainsLeft > 0) {
          b.aiState = 'smash_windup';
          b.aiTimer = 0.38;
          b.strikeAngle = toPlayer;
          b.hitDone = false;
        } else {
          b.aiState = 'recover';
          b.aiTimer = b.enraged ? 0.65 : 0.92;
        }
      }
    } else if (b.aiState === 'recover') {
      b.aiTimer -= dt;
      if (b.aiTimer <= 0) {
        b.aiState = 'stalk';
        b.attackCooldown = b.enraged ? 0.65 : 1.05;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 13. MAIN SIMULATION STEP
  // --------------------------------------------------------------------------
  function updateSimulation(dt) {
    state.time += dt;

    // Ambient embers
    for (const em of state.embers) {
      em.x += em.vx * dt;
      em.y += em.vy * dt;
      if (em.y < 40) {
        em.y = ARENA.h - 50;
        em.x = rand(60, ARENA.w - 60);
      }
    }

    if (state.mode !== 'playing') return;

    // Hitstop freeze frames (visual shake decays slightly, simulation pauses for impact!)
    if (state.hitstop > 0) {
      state.hitstop = Math.max(0, state.hitstop - dt);
      return;
    }

    // Timers
    if (state.waveBannerTimer > 0) {
      state.waveBannerTimer -= dt;
      if (state.waveBannerTimer <= 0) ui.waveBanner.classList.add('hidden');
    }
    if (state.parryPromptTimer > 0) {
      state.parryPromptTimer -= dt;
      if (state.parryPromptTimer <= 0) ui.parryPrompt.classList.add('hidden');
    }
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }

    //Queued input decay
    if (input.lmbQueued > 0) input.lmbQueued = Math.max(0, input.lmbQueued - dt);
    if (input.rmbQueued > 0) input.rmbQueued = Math.max(0, input.rmbQueued - dt);
    if (input.dashQueued > 0) input.dashQueued = Math.max(0, input.dashQueued - dt);
    if (input.specialQueued > 0) input.specialQueued = Math.max(0, input.specialQueued - dt);

    // Update world mouse position & player aim
    input.worldMouseX = state.camX - canvas.width * 0.5 + input.mouseX;
    input.worldMouseY = state.camY - canvas.height * 0.5 + input.mouseY;
    player.aimAngle = Math.atan2(input.worldMouseY - player.y, input.worldMouseX - player.x);
    if (player.attackState === 'none' && player.dashTimer <= 0) {
      player.facing = Math.cos(player.aimAngle) >= 0 ? 1 : -1;
    }

    // Target lock lookup near mouse cursor / forward range
    state.lockedTarget = null;
    let bestLockDist = 115;
    for (const e of state.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - input.worldMouseX, e.y - input.worldMouseY);
      if (d < bestLockDist) {
        bestLockDist = d;
        state.lockedTarget = e;
      }
    }

    // Player timers & stamina recharge
    player.animTime += dt;
    player.hpTrail = lerp(player.hpTrail, player.hp, Math.min(1, dt * 5));
    player.dashStamina = Math.min(player.maxDash, player.dashStamina + dt * 0.58);
    if (player.iframes > 0) player.iframes = Math.max(0, player.iframes - dt);
    if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt);
    if (player.postDashWindow > 0) player.postDashWindow = Math.max(0, player.postDashWindow - dt);
    if (player.comboResetTimer > 0) player.comboResetTimer = Math.max(0, player.comboResetTimer - dt);
    if (player.parryCooldown > 0) player.parryCooldown = Math.max(0, player.parryCooldown - dt);
    if (player.parryTimer > 0) {
      player.parryTimer = Math.max(0, player.parryTimer - dt);
      checkProjectileParry();
    }

    // Execute buffered player actions (Priority: Special -> Parry -> Dash -> Slash)
    if (input.specialQueued > 0 && tryStartBloodSweep()) input.specialQueued = 0;
    if (input.rmbQueued > 0 && tryStartParry()) input.rmbQueued = 0;
    if (input.dashQueued > 0 && tryStartDash()) input.dashQueued = 0;
    if (input.lmbQueued > 0 && tryStartSlash()) input.lmbQueued = 0;

    // Player state machine & movement
    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.x += player.dashDirX * 720 * dt;
      player.y += player.dashDirY * 720 * dt;
      player.afterImageTick -= dt;
      if (player.afterImageTick <= 0) {
        player.afterImageTick = 0.045;
        spawnAfterImage();
      }
    } else {
      // WASD Movement
      let mx = (input.keys.KeyD || input.keys.ArrowRight ? 1 : 0) - (input.keys.KeyA || input.keys.ArrowLeft ? 1 : 0);
      let my = (input.keys.KeyS || input.keys.ArrowDown ? 1 : 0) - (input.keys.KeyW || input.keys.ArrowUp ? 1 : 0);
      const mlen = Math.hypot(mx, my);
      if (mlen > 0.01) {
        mx /= mlen;
        my /= mlen;
      }

      const moveMult =
        player.attackState === 'windup' || player.attackState === 'active'
          ? 0.28
          : player.parryTimer > 0
          ? 0.45
          : 1.0;

      const baseSpeed = 282 * moveMult;
      player.x += (mx * baseSpeed + player.vx) * dt;
      player.y += (my * baseSpeed + player.vy) * dt;

      const pdamp = Math.exp(-11 * dt);
      player.vx *= pdamp;
      player.vy *= pdamp;
    }

    // Attack state machine progression
    if (player.attackState === 'windup') {
      player.stateTimer -= dt;
      if (player.stateTimer <= 0) {
        player.attackState = 'active';
        player.stateTimer = player.comboStage === 3 ? 0.16 : 0.12;
        activatePlayerSlashHitbox();
        evaluateActiveMeleeHits();
      }
    } else if (player.attackState === 'active') {
      player.stateTimer -= dt;
      evaluateActiveMeleeHits();
      if (player.stateTimer <= 0) {
        player.attackState = 'recover';
        player.stateTimer = player.comboStage === 3 ? 0.18 : 0.08;
        player.comboResetTimer = 0.68;
      }
    } else if (player.attackState === 'recover') {
      player.stateTimer -= dt;
      if (player.stateTimer <= 0) {
        player.attackState = 'none';
      }
    } else if (player.attackState === 'blood_sweep') {
      player.stateTimer -= dt;
      if (player.stateTimer <= 0) {
        player.attackState = 'none';
      }
    }

    resolveArenaBoundsAndPillars(player);

    // Wave group spawning & wave completion check
    state.waveClock += dt;
    let unspawnedGroups = 0;
    for (const g of state.pendingGroups) {
      if (!g.spawned) {
        if (state.waveClock >= g.delay || state.enemies.length === 0) {
          g.spawned = true;
          if (g.boss) spawnEnemy('boss', pickPerimeterSpawn(true));
          for (let k = 0; k < (g.shadow || 0); k++) spawnEnemy('shadow', pickPerimeterSpawn());
          for (let k = 0; k < (g.knight || 0); k++) spawnEnemy('knight', pickPerimeterSpawn());
          for (let k = 0; k < (g.caster || 0); k++) spawnEnemy('caster', pickPerimeterSpawn());
        } else {
          unspawnedGroups++;
        }
      }
    }

    // Update enemies
    updateEnemies(dt);

    // Update projectiles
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

      // Pillar block (Crimson Wave pierces over low pillars, orbs hit pillars)
      if (!p.pierce) {
        for (const pil of ARENA.pillars) {
          if (Math.hypot(p.x - pil.x, p.y - pil.y) < pil.r + p.radius * 0.6) {
            p.dead = true;
            burstParticles(p.x, p.y, 7, p.friendly ? '#7df4ff' : '#ff3855', 120);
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
            damageEnemy(e, p.damage, p.knockback || 260, ang, {
              heavy: true,
              cyan: p.deflected || p.kind === 'crimson_wave',
              forceStagger: !e.isBoss
            });
            if (p.pierce) {
              p.hitIds.add(e);
            } else {
              p.dead = true;
              break;
            }
          }
        }
      } else {
        if (Math.hypot(player.x - p.x, player.y - p.y) <= player.radius + p.radius) {
          if (player.parryTimer > 0) {
            checkProjectileParry();
          } else {
            damagePlayer(p.damage, p.x, p.y, true, null);
            p.dead = true;
          }
        }
      }
    }
    state.projectiles = state.projectiles.filter((p) => !p.dead);

    // Update shockwaves (including Boss ground shockwave ring!)
    for (const sw of state.shockwaves) {
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life) / sw.maxLife;
      sw.curR = lerp(sw.r, sw.maxR, t);

      if (!sw.friendly && !sw.hitPlayer && sw.life > 0) {
        const d = Math.hypot(player.x - sw.x, player.y - sw.y);
        if (Math.abs(d - sw.curR) <= 20) {
          sw.hitPlayer = true;
          damagePlayer(sw.damage, sw.x, sw.y, true, sw.owner || null);
        }
      }
    }
    state.shockwaves = state.shockwaves.filter((s) => s.life > 0);

    // Slash arcs, after-images, particles, floating texts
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

    for (const pt of state.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const d = Math.exp(-pt.drag * dt);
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

    // Advance wave when arena is cleared!
    if (unspawnedGroups === 0 && state.enemies.length === 0 && state.mode === 'playing') {
      state.waveClearDelay += dt;
      if (state.waveClearDelay >= 1.25) {
        if (!state.endless && state.waveIndex >= WAVES.length - 1) {
          endRun(true);
        } else {
          state.waveIndex++;
          player.hp = Math.min(player.maxHp, player.hp + 20);
          spawnText(player.x, player.y - 22, '+20 VITALITY RESTORED', '#6ff7a8', 15);
          beginWave(state.waveIndex);
        }
      }
    }

    // Smooth camera tracking biased slightly toward mouse aim + screen shake
    const lookX = clamp((input.worldMouseX - player.x) * 0.18, -125, 125);
    const lookY = clamp((input.worldMouseY - player.y) * 0.18, -85, 85);
    const targetCamX = clamp(player.x + lookX, canvas.width * 0.5 - 60, Math.max(canvas.width * 0.5 - 60, ARENA.w - canvas.width * 0.5 + 60));
    const targetCamY = clamp(player.y + lookY, canvas.height * 0.5 - 60, Math.max(canvas.height * 0.5 - 60, ARENA.h - canvas.height * 0.5 + 60));
    state.camX = lerp(state.camX, ARENA.w <= canvas.width ? ARENA.w / 2 : targetCamX, Math.min(1, dt * 8.5));
    state.camY = lerp(state.camY, ARENA.h <= canvas.height ? ARENA.h / 2 : targetCamY, Math.min(1, dt * 8.5));

    if (state.shake > 0) {
      state.shakeX = rand(-state.shake, state.shake);
      state.shakeY = rand(-state.shake, state.shake);
      state.shake = Math.max(0, state.shake - dt * 36);
    } else {
      state.shakeX = 0;
      state.shakeY = 0;
    }

    updateHud();
  }

  function endRun(victory) {
    state.mode = victory ? 'victory' : 'gameover';
    canvas.classList.remove('combat-cursor');
    ui.endScreen.classList.remove('hidden');

    if (victory) {
      ui.endEyebrow.textContent = 'THE ECLIPSE IS SHATTERED';
      ui.endHeading.textContent = 'VICTORY — SKULL-REAPER SLAIN';
      ui.endDetail.textContent = 'Your crimson blade cleaved through all five waves and broke the Herald of the Eclipse.';
      ui.btnEndless.classList.remove('hidden');
    } else {
      ui.endEyebrow.textContent = 'THE CURSE CLAIMS ANOTHER';
      ui.endHeading.textContent = 'YOU FELL IN BATTLE';
      ui.endDetail.textContent = `Overwhelmed during Wave ${state.waveIndex + 1} (${ui.waveName.textContent}).`;
      ui.btnEndless.classList.add('hidden');
    }

    ui.statScore.textContent = state.score.toLocaleString();
    ui.statWave.textContent = state.endless ? `${state.waveIndex + 1} (Endless)` : `${Math.min(state.waveIndex + 1, 5)} / 5`;
    ui.statCombo.textContent = `x${state.maxCombo}`;
    ui.statParries.textContent = String(state.parriesLanded);
    ui.statKills.textContent = String(state.kills);
    ui.statBest.textContent = state.bestScore.toLocaleString();
  }

  function updateHud() {
    const hpPct = clamp((player.hp / player.maxHp) * 100, 0, 100);
    const trailPct = clamp((player.hpTrail / player.maxHp) * 100, 0, 100);
    ui.hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    ui.hpFill.style.width = `${hpPct}%`;
    ui.hpTrail.style.width = `${trailPct}%`;
    ui.vignette.classList.toggle('low-hp', hpPct <= 32 && state.mode === 'playing');

    const bloodPct = clamp((player.blood / player.maxBlood) * 100, 0, 100);
    ui.bloodText.textContent = `${Math.floor(bloodPct)}%`;
    ui.bloodFill.style.width = `${bloodPct}%`;
    const sweepReady = player.blood >= 50;
    ui.bloodFill.classList.toggle('ready', sweepReady);
    ui.bloodBadge.classList.toggle('active', sweepReady);

    for (let i = 0; i < ui.dashPips.length; i++) {
      const pipVal = clamp(player.dashStamina - i, 0, 1);
      ui.dashPips[i].style.width = `${pipVal * 100}%`;
      ui.dashPips[i].style.opacity = pipVal >= 1 ? '1' : '0.42';
    }

    ui.empoweredBadge.classList.toggle('hidden', !player.empowered);
    ui.enemiesLeft.textContent = `HOSTILES REMAINING: ${state.enemies.length}`;
    ui.scoreVal.textContent = state.score.toLocaleString();

    const dispCombo = Math.max(1, state.combo);
    ui.comboMult.textContent = `x${dispCombo}`;
    ui.comboBox.classList.toggle('active', state.combo >= 2);
    ui.comboTimerFill.style.width = state.combo > 0 ? `${clamp((state.comboTimer / 4.2) * 100, 0, 100)}%` : '0%';

    const boss = state.enemies.find((e) => e.isBoss);
    if (boss) {
      ui.bossHpFill.style.width = `${clamp((boss.hp / boss.maxHp) * 100, 0, 100)}%`;
      ui.bossHpTrail.style.width = `${clamp((boss.hpTrail / boss.maxHp) * 100, 0, 100)}%`;
    }
  }

  // --------------------------------------------------------------------------
  // 14. RENDERER (CRISP PIXEL ART + GOTHIC LIGHTING, ARCS & 360° RETICLE)
  // --------------------------------------------------------------------------
  function drawSpriteCentered(spr, x, y, scale, flipX = 1, rotation = 0, alpha = 1) {
    if (!spr) return;
    ctx.save();
    ctx.translate(x, y);
    if (rotation) ctx.rotate(rotation);
    if (flipX < 0) ctx.scale(-1, 1);
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    const dw = spr.width * scale;
    const dh = spr.height * scale;
    ctx.drawImage(spr, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
  }

  function renderArena() {
    ctx.fillStyle = '#070509';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    const viewX = Math.round(canvas.width * 0.5 - state.camX + state.shakeX);
    const viewY = Math.round(canvas.height * 0.5 - state.camY + state.shakeY);
    ctx.translate(viewX, viewY);

    // 1. Floor + persistent blood splatters
    ctx.drawImage(floorCanvas, 0, 0);

    // 2. Boss aerial landing warning zone (if Skull-Reaper is leaping!)
    for (const e of state.enemies) {
      if (e.isBoss && (e.aiState === 'leap_crouch' || e.aiState === 'leap_air')) {
        const pulse = 0.5 + 0.5 * Math.sin(state.time * 18);
        ctx.save();
        ctx.translate(e.leapTargetX, e.leapTargetY);
        ctx.strokeStyle = `rgba(255, 38, 64, ${0.45 + pulse * 0.4})`;
        ctx.fillStyle = 'rgba(220, 16, 38, 0.16)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 82, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Elite Knight crimson lunge telegraph line
      if (e.type === 'knight' && e.aiState === 'windup') {
        ctx.save();
        ctx.strokeStyle = e.parryable ? 'rgba(125, 244, 255, 0.7)' : 'rgba(255, 38, 64, 0.42)';
        ctx.lineWidth = e.parryable ? 3 : 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.strikeAngle) * 210, e.y + Math.sin(e.strikeAngle) * 210);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Shockwave Rings
    for (const sw of state.shockwaves) {
      const alpha = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.88;
      ctx.lineWidth = sw.width * alpha + 1.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.curR || sw.r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Dash After-Images
    for (const ai of state.afterImages) {
      const alpha = (ai.life / ai.maxLife) * 0.65;
      drawSpriteCentered(ai.spr, ai.x, ai.y - 6, ai.scale, ai.facing, 0, alpha);
    }

    // 5. Depth-sorted Entities (Pillars, Player, Enemies)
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
      if (item.kind === 'pillar') {
        drawPillar(item.obj);
      } else if (item.kind === 'player') {
        drawPlayer();
      } else {
        drawEnemy(item.obj);
      }
    }

    // 6. Extracted Crimson Crescent Slash Arcs (Additive glow!)
    if (atlas.loaded) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const a of state.slashArcs) {
        const t = clamp(a.life / a.maxLife, 0, 1);
        const spr = a.isThrust
          ? atlas.frames.vfx_projectiles[2]
          : atlas.frames.vfx_crescents[a.sprIndex % atlas.frames.vfx_crescents.length];

        const px = a.x + Math.cos(a.angle) * a.radius * 0.62;
        const py = a.y + Math.sin(a.angle) * a.radius * 0.62;

        // Crisp procedural crimson glow backing + authentic spritesheet crescent!
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.angle);
        if (!a.isThrust) {
          ctx.strokeStyle = a.heavy ? `rgba(255, 48, 76, ${t * 0.72})` : `rgba(238, 29, 54, ${t * 0.52})`;
          ctx.lineWidth = (a.heavy ? 18 : 11) * t;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, a.radius * 0.85, -1.15, 1.15);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 235, 240, ${t * 0.65})`;
          ctx.lineWidth = 3 * t;
          ctx.beginPath();
          ctx.arc(0, 0, a.radius * 0.9, -0.95, 0.95);
          ctx.stroke();
        }
        ctx.restore();

        drawSpriteCentered(
          spr,
          px,
          py,
          a.scale * (0.9 + (1 - t) * 0.22),
          1,
          a.angle + (a.isThrust ? 0 : Math.PI * 0.5),
          Math.min(1, t * 1.35)
        );
      }
      ctx.restore();
    }

    // 7. Projectiles (Crimson Waves, Spellcaster Starburst Orbs, Boss Crescents & Comets)
    if (atlas.loaded) {
      for (const p of state.projectiles) {
        drawProjectile(p);
      }
    }

    // 8. Particles & Ambient Embers
    for (const pt of state.particles) {
      const a = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = a;
      ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    for (const em of state.embers) {
      ctx.fillStyle = em.hueCrimson ? `rgba(255, 58, 82, ${em.alpha})` : `rgba(244, 200, 122, ${em.alpha * 0.7})`;
      ctx.fillRect(em.x, em.y, em.size, em.size);
    }

    // 9. Floating Damage Numbers & Callouts
    ctx.textAlign = 'center';
    for (const ft of state.floatingTexts) {
      const a = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = `800 ${ft.size}px "Cinzel", Georgia, serif`;
      ctx.fillStyle = '#070408';
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // 10. Target Lock Bracket in World Space
    if (state.lockedTarget && state.mode === 'playing') {
      const t = state.lockedTarget;
      const r = t.radius + 12 + Math.sin(state.time * 10) * 2;
      ctx.save();
      ctx.translate(t.x, t.y - (t.z || 0));
      ctx.rotate(state.time * 1.4);
      ctx.strokeStyle = t.parryable ? '#7df4ff' : 'rgba(255, 52, 76, 0.75)';
      ctx.lineWidth = 2;
      for (let q = 0; q < 4; q++) {
        const a0 = (q * Math.PI) / 2 + 0.22;
        ctx.beginPath();
        ctx.arc(0, 0, r, a0, a0 + 0.45);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    // 11. Screen-Space 360° Custom Combat Reticle
    if (state.mode === 'playing') {
      drawReticle(input.mouseX, input.mouseY);
    }
  }

  function drawPillar(pil) {
    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(pil.x + 5, pil.y + 10, pil.r * 1.15, pil.r * 0.85, 0, 0, TAU);
    ctx.fill();

    // Obsidian stone column
    const grad = ctx.createRadialGradient(pil.x - 8, pil.y - 10, 4, pil.x, pil.y, pil.r);
    grad.addColorStop(0, '#362b3b');
    grad.addColorStop(0.7, '#1d1622');
    grad.addColorStop(1, '#0e0a12');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pil.x, pil.y, pil.r, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(215, 42, 64, 0.42)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Flickering crimson brazier core atop pillar
    const flick = 0.75 + 0.25 * Math.sin(state.time * 11 + pil.x);
    const glow = ctx.createRadialGradient(pil.x, pil.y - 4, 1, pil.x, pil.y - 4, 24 * flick);
    glow.addColorStop(0, 'rgba(255, 195, 140, 0.92)');
    glow.addColorStop(0.4, 'rgba(238, 29, 54, 0.55)');
    glow.addColorStop(1, 'rgba(238, 29, 54, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(pil.x, pil.y - 4, 24 * flick, 0, TAU);
    ctx.fill();
  }

  function drawPlayer() {
    if (!atlas.loaded) return;

    // Ground shadow + clear player presence ring
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 13, 18, 9, 0, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = player.empowered
      ? 'rgba(125, 244, 255, 0.8)'
      : player.parryTimer > 0
      ? 'rgba(170, 250, 255, 0.9)'
      : 'rgba(238, 29, 54, 0.55)';
    ctx.lineWidth = player.empowered || player.parryTimer > 0 ? 2.5 : 1.6;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 12, 20, 10, 0, 0, TAU);
    ctx.stroke();

    // 360° Directional Aim Chevron & Cursed Blade alignment
    const aimX = player.x + Math.cos(player.aimAngle) * 26;
    const aimY = player.y + Math.sin(player.aimAngle) * 26;
    ctx.save();
    ctx.translate(aimX, aimY);
    ctx.rotate(player.aimAngle);
    ctx.fillStyle = player.empowered ? '#7df4ff' : '#ff2e4c';
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-4, -4.5);
    ctx.lineTo(-1.5, 0);
    ctx.lineTo(-4, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Pick extracted player animation frame
    let group = 'player_idle';
    let idx = Math.floor(player.animTime * 6) % 4;

    const moving =
      input.keys.KeyW || input.keys.KeyA || input.keys.KeyS || input.keys.KeyD ||
      input.keys.ArrowUp || input.keys.ArrowLeft || input.keys.ArrowDown || input.keys.ArrowRight;

    if (player.dashTimer > 0 || player.comboStage === 4 && player.attackState === 'active') {
      group = 'player_dash';
      idx = Math.floor(player.animTime * 18) % atlas.frames.player_dash.length;
    } else if (player.attackState === 'blood_sweep') {
      group = 'player_slash2';
      idx = Math.floor(player.animTime * 24) % atlas.frames.player_slash2.length;
    } else if (player.attackState !== 'none') {
      group = player.comboStage === 2 ? 'player_slash2' : player.comboStage === 3 ? 'player_slash3' : 'player_slash1';
      const arr = atlas.frames[group];
      idx = player.attackState === 'windup' ? 0 : Math.min(arr.length - 1, 1 + (Math.floor(player.animTime * 20) % (arr.length - 1)));
    } else if (moving) {
      group = 'player_run';
      idx = Math.floor(player.animTime * 12) % atlas.frames.player_run.length;
    }

    const spr =
      player.hurtFlash > 0
        ? atlas.tinted[group].white[idx]
        : player.parryTimer > 0
        ? atlas.tinted[group].cyan[idx]
        : atlas.frames[group][idx];

    const alpha = player.iframes > 0 && player.dashTimer <= 0 && Math.floor(state.time * 24) % 2 === 0 ? 0.65 : 1;
    drawSpriteCentered(spr, player.x, player.y - 8, 1.58, player.facing, 0, alpha);

    // Drawn Cursed Crimson Katana along 360° aim angle (or raised cyan barrier during Parry!)
    ctx.save();
    ctx.translate(player.x, player.y - 4);
    if (player.parryTimer > 0) {
      ctx.rotate(player.aimAngle);
      ctx.strokeStyle = '#a8f9ff';
      ctx.shadowColor = '#7df4ff';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(4, 0, 24, -1.05, 1.05);
      ctx.stroke();
    } else if (player.attackState === 'none') {
      ctx.rotate(player.aimAngle + 0.42 * player.facing);
      ctx.strokeStyle = player.empowered ? '#8cf6ff' : '#ff2947';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(6, 2);
      ctx.lineTo(25, 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEnemy(e) {
    if (!atlas.loaded) return;

    // Ground shadow
    const shadowScale = e.isBoss ? clamp(1 - (e.z || 0) / 220, 0.45, 1) : 1;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(
      e.x,
      e.y + (e.isBoss ? 22 : 13),
      (e.isBoss ? 34 : 15) * shadowScale,
      (e.isBoss ? 15 : 7.5) * shadowScale,
      0,
      0,
      TAU
    );
    ctx.fill();

    const drawY = e.y - (e.isBoss ? 14 : 7) - (e.z || 0);

    // Caster chanting crimson ritual circle underneath
    if (e.type === 'caster' && e.aiState === 'cast') {
      const ringSpr = atlas.frames.vfx_blood[2 + (Math.floor(state.time * 10) % 2)];
      drawSpriteCentered(ringSpr, e.x, e.y + 8, 2.8, 1, 0, 0.85);
    }

    // Choose sprite group & frame
    let group, idx, scale;
    if (e.isBoss) {
      scale = 1.28;
      if (e.aiState === 'leap_crouch' || e.aiState === 'leap_air') {
        group = 'boss_leap';
        idx = e.aiState === 'leap_air' ? 4 : Math.min(3, Math.floor((1 - e.aiTimer / 0.62) * 4));
      } else if (e.aiState === 'sweep_windup' || e.aiState === 'sweep_act') {
        group = 'boss_sweep';
        idx = e.aiState === 'sweep_windup' ? (e.aiTimer > 0.28 ? 0 : 1) : Math.min(4, 2 + Math.floor((1 - e.aiTimer / 0.34) * 3));
      } else if (e.aiState === 'smash_windup' || e.aiState === 'smash_act') {
        group = 'boss_smash';
        idx = e.aiState === 'smash_windup' ? 0 : Math.min(4, 1 + Math.floor((1 - e.aiTimer / 0.32) * 3));
      } else {
        group = 'boss_idle';
        idx = Math.floor(e.animTime * 8) % atlas.frames.boss_idle.length;
      }
    } else {
      group = e.type === 'knight' ? 'enemy_knight' : e.type === 'caster' ? 'enemy_caster' : 'enemy_shadow';
      scale = e.type === 'knight' ? 1.58 : 1.45;
      const arr = atlas.frames[group];
      idx = Math.floor(e.animTime * (e.aiState === 'windup' ? 4 : 9)) % arr.length;
    }

    idx = clamp(idx, 0, atlas.frames[group].length - 1);
    const spr = e.hurtFlash > 0 ? atlas.tinted[group].white[idx] : atlas.frames[group][idx];
    drawSpriteCentered(spr, e.x, drawY, scale, e.facing, 0, 1);

    // Parryable attack glint flash (clear cyan/crimson warning star before strike!)
    if (e.parryable) {
      const gx = e.x + e.facing * (e.isBoss ? 22 : 11);
      const gy = drawY - (e.isBoss ? 18 : 10);
      const pulse = 9 + Math.sin(state.time * 35) * 4;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.strokeStyle = '#9ef8ff';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-pulse, 0);
      ctx.lineTo(pulse, 0);
      ctx.moveTo(0, -pulse);
      ctx.lineTo(0, pulse);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Stagger indicator above stunned foes
    if (e.aiState === 'stagger') {
      ctx.save();
      ctx.translate(e.x, drawY - (e.isBoss ? 48 : 26));
      ctx.fillStyle = '#7df4ff';
      for (let s = 0; s < 3; s++) {
        const a = state.time * 6 + (s * TAU) / 3;
        ctx.fillRect(Math.cos(a) * 12 - 2, Math.sin(a) * 4 - 2, 4, 4);
      }
      ctx.restore();
    }

    // Mini health bar for damaged non-boss enemies
    if (!e.isBoss && e.hp < e.maxHp) {
      const bw = e.type === 'knight' ? 36 : 26;
      const bx = e.x - bw * 0.5;
      const by = drawY - 24;
      ctx.fillStyle = 'rgba(8, 5, 10, 0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
      ctx.fillStyle = e.aiState === 'stagger' ? '#7df4ff' : '#e6223b';
      ctx.fillRect(bx, by, bw * clamp(e.hp / e.maxHp, 0, 1), 3);
    }
  }

  function drawProjectile(p) {
    const ang = Math.atan2(p.vy, p.vx);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (p.kind === 'crimson_wave') {
      const comet = atlas.frames.vfx_projectiles[0];
      const wave = atlas.frames.vfx_crescents[4 + (Math.floor(state.time * 16) % 2)];
      drawSpriteCentered(comet, p.x, p.y, 2.8, 1, ang, 0.95);
      drawSpriteCentered(wave, p.x + Math.cos(ang) * 10, p.y + Math.sin(ang) * 10, 3.6, 1, ang + Math.PI * 0.5, 0.95);
    } else if (p.kind === 'boss_crescent') {
      const arc = atlas.frames.vfx_crescents[3];
      drawSpriteCentered(arc, p.x, p.y, 2.2, 1, ang + Math.PI * 0.5, 0.95);
    } else if (p.kind === 'boss_comet') {
      const comet = atlas.frames.vfx_projectiles[0];
      drawSpriteCentered(comet, p.x, p.y, 2.6, 1, ang, 0.98);
    } else {
      const orb = atlas.frames.vfx_projectiles[3 + (Math.floor(state.time * 12) % 2)];
      drawSpriteCentered(orb, p.x, p.y, p.deflected ? 2.5 : 2.1, 1, state.time * 7, 0.95);
    }

    ctx.restore();
  }

  function drawReticle(mx, my) {
    const parryAlert = state.parryAlertActive;
    const locked = Boolean(state.lockedTarget);
    const empowered = player.empowered;

    ctx.save();
    ctx.translate(mx, my);

    const col = parryAlert
      ? '#8cf6ff'
      : empowered
      ? '#ffd875'
      : locked
      ? '#ff3350'
      : 'rgba(242, 225, 228, 0.85)';

    const r = parryAlert ? 17 + Math.sin(state.time * 24) * 2.5 : locked ? 15 : 12;

    ctx.strokeStyle = col;
    ctx.lineWidth = parryAlert ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();

    // Crosshair ticks
    const tickIn = r - 4;
    const tickOut = r + 6;
    ctx.beginPath();
    ctx.moveTo(-tickOut, 0); ctx.lineTo(-tickIn, 0);
    ctx.moveTo(tickIn, 0);  ctx.lineTo(tickOut, 0);
    ctx.moveTo(0, -tickOut); ctx.lineTo(0, -tickIn);
    ctx.moveTo(0, tickIn);   ctx.lineTo(0, tickOut);
    ctx.stroke();

    // Center dot
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, TAU);
    ctx.fill();

    if (parryAlert) {
      ctx.font = '800 10px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9ef8ff';
      ctx.fillText('RMB PARRY', 0, r + 16);
    }
    ctx.restore();
  }

  // Title screen animated sprite previews
  function renderTitlePreviews() {
    if (!atlas.loaded || state.mode !== 'title') return;
    const t = performance.now() * 0.001;

    const pCanvas = document.getElementById('preview-player');
    const sCanvas = document.getElementById('preview-slash');
    const bCanvas = document.getElementById('preview-boss');

    if (pCanvas) {
      const c = pCanvas.getContext('2d');
      c.clearRect(0, 0, pCanvas.width, pCanvas.height);
      c.imageSmoothingEnabled = false;
      const f = atlas.frames.player_slash1[Math.floor(t * 6) % atlas.frames.player_slash1.length];
      c.drawImage(f, (84 - f.width * 2.1) / 2, (84 - f.height * 2.1) / 2, f.width * 2.1, f.height * 2.1);
    }
    if (sCanvas) {
      const c = sCanvas.getContext('2d');
      c.clearRect(0, 0, sCanvas.width, sCanvas.height);
      c.imageSmoothingEnabled = false;
      const f = atlas.frames.vfx_crescents[Math.floor(t * 4) % 4];
      const sc = 2.4;
      c.drawImage(f, (110 - f.width * sc) / 2, (84 - f.height * sc) / 2, f.width * sc, f.height * sc);
    }
    if (bCanvas) {
      const c = bCanvas.getContext('2d');
      c.clearRect(0, 0, bCanvas.width, bCanvas.height);
      c.imageSmoothingEnabled = false;
      const f = atlas.frames.boss_smash[Math.floor(t * 5) % atlas.frames.boss_smash.length];
      const sc = 0.92;
      c.drawImage(f, (96 - f.width * sc) / 2, (96 - f.height * sc) / 2, f.width * sc, f.height * sc);
    }
  }

  // --------------------------------------------------------------------------
  // 15. INPUT EVENTS & LOOP
  // --------------------------------------------------------------------------
  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('keydown', (e) => {
    input.keys[e.code] = true;

    if (e.code === 'Space') {
      e.preventDefault();
      if (state.mode === 'title' && atlas.loaded) {
        startNewRun(false);
      } else if (state.mode === 'playing') {
        input.dashQueued = 0.2;
      }
    } else if (e.code === 'KeyQ' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (state.mode === 'playing') {
        e.preventDefault();
        input.specialQueued = 0.22;
      }
    } else if (e.code === 'Escape') {
      if (state.mode === 'playing') {
        state.mode = 'paused';
        canvas.classList.remove('combat-cursor');
        ui.pauseScreen.classList.remove('hidden');
      } else if (state.mode === 'paused') {
        state.mode = 'playing';
        canvas.classList.add('combat-cursor');
        ui.pauseScreen.classList.add('hidden');
      }
    } else if (e.code === 'KeyR') {
      if (state.mode === 'gameover' || state.mode === 'victory') {
        startNewRun(false);
      }
    } else if (e.code === 'KeyJ') {
      if (state.mode === 'playing') input.lmbQueued = 0.22;
    } else if (e.code === 'KeyK') {
      if (state.mode === 'playing') input.rmbQueued = 0.22;
    } else if (e.code === 'KeyM') {
      toggleMute();
    }
  });

  window.addEventListener('keyup', (e) => {
    input.keys[e.code] = false;
  });

  window.addEventListener('blur', () => {
    for (const k of Object.keys(input.keys)) input.keys[k] = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
  });

  canvas.addEventListener('mousedown', (e) => {
    input.mouseX = e.clientX;
    input.mouseY = e.clientY;
    if (state.mode !== 'playing') return;
    if (e.button === 0) {
      input.lmbQueued = 0.22;
    } else if (e.button === 2) {
      input.rmbQueued = 0.22;
    }
  });

  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  function toggleMute() {
    sfx.muted = !sfx.muted;
    ui.btnMute.textContent = sfx.muted ? 'SFX: OFF' : 'SFX: ON';
  }

  ui.btnStart.addEventListener('click', () => {
    if (atlas.loaded) startNewRun(false);
  });
  ui.btnResume.addEventListener('click', () => {
    if (state.mode === 'paused') {
      state.mode = 'playing';
      canvas.classList.add('combat-cursor');
      ui.pauseScreen.classList.add('hidden');
    }
  });
  ui.btnRestartPause.addEventListener('click', () => startNewRun(false));
  ui.btnRetry.addEventListener('click', () => startNewRun(false));
  ui.btnEndless.addEventListener('click', () => startNewRun(true));
  ui.btnMute.addEventListener('click', toggleMute);
  ui.btnPause.addEventListener('click', () => {
    if (state.mode === 'playing') {
      state.mode = 'paused';
      canvas.classList.remove('combat-cursor');
      ui.pauseScreen.classList.remove('hidden');
    }
  });

  // Expose lightweight debug hook for automated browser inspection
  window.__BLOOD_CRESCENT__ = {
    state,
    player,
    atlas,
    jumpToBossWave() {
      if (!atlas.loaded) return;
      if (state.mode !== 'playing') startNewRun(false);
      state.enemies = [];
      state.projectiles = [];
      state.waveIndex = 4;
      player.blood = 75;
      beginWave(4);
    }
  };

  // Boot & fixed-capped animation loop
  paintBaseArenaFloor();
  initAmbientEmbers();

  atlas
    .load('assets/spritesheet.jpg')
    .then(() => {
      ui.btnStart.disabled = false;
      ui.btnStart.textContent = 'ENTER THE ARENA [SPACE / CLICK]';
      if (window.location.hash === '#boss') {
        window.__BLOOD_CRESCENT__.jumpToBossWave();
      }
    })
    .catch((err) => {
      console.error('Failed to load assets/spritesheet.jpg:', err);
      ui.btnStart.textContent = 'ERROR LOADING SPRITESHEET';
    });

  let lastTs = performance.now();
  function frame(ts) {
    const rawDt = (ts - lastTs) * 0.001;
    lastTs = ts;
    const dt = Math.min(rawDt, 0.05);

    updateSimulation(dt);
    renderArena();
    renderTitlePreviews();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
