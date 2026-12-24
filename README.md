# Blood Crescent (`bc.senkrov.com`)

**Blood Crescent** is a fast-paced, zero-dependency 2D top-down dark fantasy combat arena deployed at [bc.senkrov.com](https://bc.senkrov.com) on Cloudflare Workers Static Assets + Cloudflare D1 (`blood-crescent-db`).

Control a cursed dark swordsman fighting through a **20-Level Campaign** (plus **Endless Mode**) across 4 Acts filled with 5 distinct enemy archetypes, rare weapon & relic pickups (**Crimson Katana**, **Twin Shade Fangs**, **Executioner Blade**, **Sanguine Scythe**, **Eclipse Glaive**, **Blood Chalice**, and **Eclipse Signet**), and **4 Act Bosses** (**The Iron Warden**, **The Blood Archon**, **The Pale Twin-Blade**, and **The Skull-Reaper**). Play seamlessly on **Laptop Keyboard (no trackpad)**, **Mouse & Keyboard**, or **Mobile & Tablet Touchscreen**, and inscribe your high scores in the global **Hall of Blood** leaderboard.

## Architecture

- **Zero-Dependency Pixel Runtime (`public/`)** — Vanilla HTML5 Canvas, pixelated UI (`public/assets/pixel.ttf`), procedural Web Audio SFX synthesizer, lossless feet-anchored RGBA pixel sprite sheet (`public/assets/sprites.png`), stationary precision swings with weight-based enemy knockback, movement-direction facing (snapping to attack angle on swing), 20 campaign levels + 4 Act Bosses, 5 playable weapons + rare boons, strength-coded progressive attack telegraphs, whole-number streak scoring, smart melee/parry target-assist, and multi-touch virtual twin-pad controls.
- **Cloudflare Workers + D1 Leaderboard (`worker.js`, `migrations/0001_init.sql`, `wrangler.jsonc`)** — Static game assets serve directly from the edge (`assets.run_worker_first: ["/api/*"]`), while `/api/leaderboard` reads and records validated run scores in Cloudflare D1 (`blood-crescent-db`).

## Controls

| Mode | Move & Dash | Slash / Combo | Parry / Deflect | Blood Sweep (`50%`) |
| --- | --- | --- | --- | --- |
| **Laptop Keyboard** *(no trackpad)* | `WASD` + `Space` | `J` / `Enter` / `Z` or `↑ ↓ ← →` 8-way slash | `K` / `;` / `X` / `Right-Shift` | `L` / `Q` / `Left-Shift` |
| **Mouse & Keyboard** | `WASD` + `Space` (360° cursor aim) | `Left-Click` | `Right-Click` | `Q` or `Shift` |
| **Mobile / Tablet Touch** | Left floating analog thumbstick + `DASH` | `SLASH` (tap/hold combo, drag to 360° aim) | `PARRY` (pulses cyan on incoming strike) | `SWEEP` |

Append `#boss1`, `#boss2`, `#boss3`, or `#boss` (`#boss4`) to the URL (for example, `https://bc.senkrov.com/#boss1`) to jump straight into any of the 4 Act Boss encounters for practice (leaderboard submission is disabled on `#boss*` runs).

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
