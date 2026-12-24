# Blood Crescent (`bc.senkrov.com`)

**Blood Crescent** is a fast-paced, zero-dependency 2D top-down dark fantasy combat arena deployed at [bc.senkrov.com](https://bc.senkrov.com) on Cloudflare Workers Static Assets + Cloudflare D1 (`blood-crescent-db`).

Control a cursed dark swordsman fighting through waves of rushing shadow infantry, lunging elite blood-knights, cultist spellcasters, and **The Skull-Reaper** (Wave 5 Boss), playing seamlessly on **Laptop Keyboard (no trackpad)**, **Mouse & Keyboard**, or **Mobile & Tablet Touchscreen**, and inscribe your high scores in the global **Hall of Blood** leaderboard.

## Architecture

- **Zero-Dependency Pixel Runtime (`public/`)** — Vanilla HTML5 Canvas, pixelated UI (`public/assets/pixel.ttf`), procedural Web Audio SFX synthesizer, lossless feet-anchored RGBA pixel sprite sheet (`public/assets/sprites.png`), 5 distinct enemy archetypes with strength-coded progressive attack telegraphs, whole-number streak scoring, smart melee/parry target-assist, and multi-touch virtual twin-pad controls.
- **Cloudflare Workers + D1 Leaderboard (`worker.js`, `migrations/0001_init.sql`, `wrangler.jsonc`)** — Static game assets serve directly from the edge (`assets.run_worker_first: ["/api/*"]`), while `/api/leaderboard` reads and records validated run scores in Cloudflare D1 (`blood-crescent-db`).

## Controls

| Mode | Move & Dash | Slash / Combo | Parry / Deflect | Blood Sweep (`50%`) |
| --- | --- | --- | --- | --- |
| **Laptop Keyboard** *(no trackpad)* | `WASD` + `Space` | `J` / `Enter` / `Z` or `↑ ↓ ← →` 8-way slash | `K` / `;` / `X` / `Right-Shift` | `L` / `Q` / `Left-Shift` |
| **Mouse & Keyboard** | `WASD` + `Space` (360° cursor aim) | `Left-Click` | `Right-Click` | `Q` or `Shift` |
| **Mobile / Tablet Touch** | Left floating analog thumbstick + `DASH` | `SLASH` (tap/hold combo, drag to 360° aim) | `PARRY` (pulses cyan on incoming strike) | `SWEEP` |

Append `#boss` to the URL (for example, `https://bc.senkrov.com/#boss`) to jump straight into the Wave 5 **Skull-Reaper** boss encounter for practice (leaderboard submission is disabled on `#boss` runs).

## Tailscale Dev Preview (`oside-omarchy`)

Bind local development servers strictly to Tailscale IP `100.105.199.120` (or `127.0.0.1` for local checks), never `0.0.0.0`:

```bash
wrangler dev --ip 100.105.199.120 --port 8788
```

## Verify & Deploy

Production deployments run automatically via GitHub Actions (`.github/workflows/deploy.yml`, `cloudflare/wrangler-action@v4`) on push to `master`.

```bash
node --check worker.js && node --check public/game.js && wrangler deploy --dry-run
```

Every commit message must end with an exact `Model: <exact model name>` trailer.
