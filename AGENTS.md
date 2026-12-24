# Agent notes — `senkrov/blood-crescent` (`bc.senkrov.com`)

`senkrov/blood-crescent` (`bc.senkrov.com`) is a zero-dependency, zero-build 2D top-down dark fantasy combat arena served via Cloudflare Workers Static Assets (`public/` + `worker.js` + `wrangler.jsonc`) with a global Hall of Blood leaderboard backed by Cloudflare D1 (`blood-crescent-db`). Keep startup instant with plain HTML5 Canvas, CSS, procedural Web Audio SFX, and vanilla ES modules—no npm runtime packages, bundlers, or external CDNs. The default branch is `master` (SHA-256 object format).

## Layout

- `public/index.html`, `public/styles.css`, `public/favicon.svg`, `public/_headers` — pixelated dark-fantasy arena shell, stepped pixel HUD & modals, multi-touch virtual joystick & combat pad, Hall of Blood leaderboard modal, and security headers.
- `public/game.js` — integer-locked pixel sprite renderer, procedural Web Audio synthesizer, hybrid 3-mode input engine (**Laptop Keyboard-Only**, **Mouse & Keyboard**, and **Mobile Multi-Touch**), stationary swings + weight-based enemy knockback, movement-direction facing (snapping to attack direction on swing), smart melee/parry target-assist, 5 unique enemy archetypes, 20-Level Campaign + Endless Mode, 4 Act Bosses (**The Iron Warden**, **The Blood Archon**, **The Pale Twin-Blade**, and **The Skull-Reaper**), 5 playable weapons + rare pickups, strength-coded progressive attack telegraphs, whole-number streak scoring, and D1 leaderboard client.
- `public/assets/sprites.png`, `public/assets/pixel.ttf`, `public/assets/spritesheet.jpg` — lossless feet-anchored RGBA pixel sprite sheet, local bitmap TrueType pixel font, and reference sprite sheet.
- `worker.js`, `migrations/0001_init.sql`, `wrangler.jsonc` — Cloudflare Worker handling `/api/leaderboard` (`GET` top rankings, validated/rate-limited `POST` score inscription + global rank lookup) against D1 (`DB` -> `blood-crescent-db`), while static assets bypass the Worker at the edge (`assets.run_worker_first: ["/api/*"]`).
- `.github/workflows/deploy.yml` — SHA-256 GitHub Actions workflow deploying via `cloudflare/wrangler-action@v4` on push to `master`.

## Controls & Debug Hooks

- **Laptop Keyboard Mode (Zero Trackpad Needed)**:
  - `WASD` Move + `SPACE` Dash
  - `J` / `Enter` / `Z` (or 8-way `Arrow Keys` twin-stick aim-and-slash) — 3-Stage Slash Combo / Dash-Thrust / Crimson Wave
  - `K` / `;` / `X` / `Right-Shift` / `/` — Parry & Deflect (auto-faces nearest parryable attacker)
  - `L` / `U` / `C` / `Q` / `Left-Shift` — 360° Blood Sweep (`50%` Blood)
- **Mouse & Keyboard Mode**:
  - `WASD` Move, 360° Mouse Cursor Aiming, `LMB` Slash Combo, `RMB` Parry / Deflect, `SPACE` Dash, `Q` / `Shift` Blood Sweep.
- **Mobile & Tablet Multi-Touch Mode**:
  - Left floating virtual analog thumbstick + right-thumb ergonomic combat arc (`SLASH` with hold-combo & 360° drag-aim, `PARRY` with incoming-strike alert glow, `DASH`, and `SWEEP`).
- **`#boss` / `#boss1`..`#boss4` URL Hashes**:
  - Append `#boss1` (Level 5 **The Iron Warden**), `#boss2` (Level 10 **The Blood Archon**), `#boss3` (Level 15 **The Pale Twin-Blade**), or `#boss` / `#boss4` (Level 20 **The Skull-Reaper**) to jump directly into any Act Boss encounter with `75%` Blood meter for testing (leaderboard submission is automatically disabled on `#boss*` debug runs).

## Repo hygiene

Never commit or publish:

- `.env*`, `.dev.vars*`, API keys, service-account JSON, or credentials
- `.wrangler/`, `node_modules/`, `dist/`, `build/`, `logs/`, `*.log`, `*.tar.gz`, `.DS_Store`
- `keystore/`, `*.jks`, `*.keystore`, `local.properties`, `*.apk`, `*.aab`, `*.mp4`, `*.tflite`
- Scratch/debug crops or headless screenshots (`*.png` outside `public/`, `.playwright-cli/`)

## `oside-omarchy` + Tailscale preview workflow

Development lives on `oside-omarchy` under `/home/nev/projects/blood-crescent`. Bind preview servers strictly to Tailscale IP `100.105.199.120` (or `127.0.0.1` for local checks), never `0.0.0.0`:

```sh
wrangler dev --ip 100.105.199.120 --port 8788
```

## Verification

Before committing or deploying changes to `worker.js`, `wrangler.jsonc`, `migrations/`, or `public/`, run:

```sh
node --check worker.js && node --check public/game.js && wrangler deploy --dry-run
```

## Git & CI/CD

- GitHub account: `senkrov` (`nev@senkrov.com`), SHA-256 repository on `master`.
- GitHub Actions (`.github/workflows/deploy.yml`) deploys to Cloudflare Workers via `cloudflare/wrangler-action@v4` on push to `master`.
- Stage files explicitly rather than running blind `git add .` or `git add -A`.
- Do not commit or push unless explicitly asked. Never force-push.
- Every commit message must end with an exact `Model: <exact model name>` trailer (for example, `Model: Gemini 4 Carbon`).
