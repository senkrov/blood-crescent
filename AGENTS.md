# Agent notes — `senkrov/blood-crescent` (`bc.senkrov.com`)

`senkrov/blood-crescent` (`bc.senkrov.com`) is a zero-dependency, zero-build 2D top-down dark fantasy combat arena served directly via Cloudflare Workers Static Assets (`public/` + `wrangler.jsonc`). Keep startup instant with plain HTML5 Canvas, CSS, procedural Web Audio SFX, and vanilla JavaScript—no npm runtime dependencies, bundlers, or external CDNs. The default branch is `master` (SHA-256 object format).

## Layout

- `public/index.html`, `public/styles.css`, `public/favicon.svg`, `public/_headers` — gothic arena shell, HUD overlays, crimson-crescent SVG favicon, and security headers.
- `public/game.js` — runtime sprite atlas slicer (Euclidean dark-background chroma-keying, border flood-strip, and EPX 2x pixel-art upscaling), procedural Web Audio synthesizer, 360° mouse-aim combat engine, 5-wave spawner, and Wave 5 Boss (**The Skull-Reaper**).
- `public/assets/spritesheet.jpg` — composite dark fantasy combat sprite sheet sliced at startup onto offscreen canvases.
- `wrangler.jsonc` — Cloudflare Workers Static Assets configuration bound to `bc.senkrov.com`.
- `.github/workflows/deploy.yml` — SHA-256 GitHub Actions workflow deploying via `cloudflare/wrangler-action@v4` on push to `master`.

## Controls & Debug Hooks

- **`WASD` / Arrow Keys** — Omnidirectional movement with 360° mouse cursor aiming.
- **`SPACE`** — Phantom Dash (i-frames + crimson sprite after-images; `LMB` during/just after dash triggers a piercing **Dash-Thrust**).
- **`Left-Click` (`J` fallback)** — 3-stage slash combo (quick cut → sweeping crimson crescent arc → heavy lunging cleave with hitstop, screen shake, and knockback). Fires a piercing **Crimson Wave** when empowered by a parry.
- **`Right-Click` (`K` fallback)** — Parry / Deflect (staggers melee attackers, reflects enemy spell orbs at `3.2x` damage, restores `+1.5` Dash stamina, builds Blood meter, and empowers the next `Left-Click`).
- **`Q` / `Shift`** — **Blood Sweep** (`50%` Blood meter; 360° crimson blade storm that shreds nearby foes and vaporizes enemy projectiles).
- **`#boss` URL Hash** — Append `#boss` (e.g., `http://100.105.199.120:8788/#boss`) to jump directly into Wave 5 (**The Skull-Reaper**) with `75%` Blood meter for boss testing.

## Repo hygiene

Never commit or publish:

- `.env*`, `.dev.vars*`, API keys, service-account JSON, or credentials
- `.wrangler/`, `node_modules/`, `dist/`, `build/`, `logs/`, `*.log`, `*.tar.gz`, `.DS_Store`
- `keystore/`, `*.jks`, `*.keystore`, `local.properties`, `*.apk`, `*.aab`, `*.mp4`, `*.tflite`
- Scratch/debug crops or headless screenshots (`crop_*.png`, `zoom_*.png`, `verified_*.png`, `boss_keyed_check.png`, `shot_*.png`, `.playwright-cli/`)

## `oside-omarchy` + Tailscale preview workflow

Development lives on `oside-omarchy` under `/home/nev/projects/blood-crescent`. Bind preview servers strictly to Tailscale IP `100.105.199.120` (or `127.0.0.1` for local checks), never `0.0.0.0`:

```sh
wrangler dev --ip 100.105.199.120 --port 8788
```

## Verification

Before committing or deploying changes to `wrangler.jsonc` or `public/`, run:

```sh
node --check public/game.js && wrangler deploy --dry-run
```

## Git & CI/CD

- GitHub account: `senkrov` (`nev@senkrov.com`), SHA-256 repository on `master`.
- GitHub Actions (`.github/workflows/deploy.yml`) deploys to Cloudflare Workers via `cloudflare/wrangler-action@v4` on push to `master`.
- Stage files explicitly rather than running blind `git add .` or `git add -A`.
- Do not commit or push unless explicitly asked. Never force-push.
- Every commit message must end with an exact `Model: <exact model name>` trailer (for example, `Model: Gemini 4 Carbon`).
