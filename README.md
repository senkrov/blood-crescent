# Blood Crescent (`bc.senkrov.com`)

**Blood Crescent** is a fast-paced, zero-dependency 2D top-down dark fantasy combat arena designed for Mouse & Keyboard play, deployed at [bc.senkrov.com](https://bc.senkrov.com) on Cloudflare Workers Static Assets.

Control a cursed dark swordsman fighting through waves of rushing shadow infantry, lunging elite blood-knights, cultist spellcasters, and **The Skull-Reaper** (Wave 5 Boss), wielding crimson crescent slashes, dash-thrusts, parries, and 360° blood blade storms.

## Architecture

- **Zero-Dependency Runtime (`public/`)** — Vanilla HTML5 Canvas, CSS, procedural Web Audio SFX synthesizer, and an offscreen canvas sprite extractor (`Euclidean dark chroma-keying + border flood-strip + EPX 2x pixel-art upscaler`) slicing animations and VFX directly from `public/assets/spritesheet.jpg`.
- **Static Edge Hosting (`wrangler.jsonc`)** — Served directly from Cloudflare Workers Static Assets (`./public`) with strict security headers (`public/_headers`) and zero Worker compute overhead.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / Arrows | Omnidirectional movement (360° Mouse Cursor Aiming) |
| `Left-Click` (`J`) | 3-Stage Slash Combo (Cut → Crimson Crescent Arc → Heavy Lunging Cleave) |
| `Right-Click` (`K`) | Parry / Deflect (Staggers foes, reflects orbs, refills Dash, empowers **Crimson Wave**) |
| `Space` | Phantom Dash with i-frames & crimson after-images (`LMB` during dash for **Dash-Thrust**) |
| `Q` or `Shift` | **Blood Sweep** (`50%` Blood meter — 360° crimson blade storm) |
| `Esc` / `M` / `R` | Pause / Toggle SFX Mute / Quick Retry |

Append `#boss` to the URL (for example, `https://bc.senkrov.com/#boss`) to jump straight into the Wave 5 **Skull-Reaper** boss encounter for testing.

## Tailscale Dev Preview (`oside-omarchy`)

Bind local development servers strictly to Tailscale IP `100.105.199.120` (or `127.0.0.1` for local checks), never `0.0.0.0`:

```bash
wrangler dev --ip 100.105.199.120 --port 8788
```

## Verify & Deploy

Production deployments run automatically via GitHub Actions (`.github/workflows/deploy.yml`, `cloudflare/wrangler-action@v4`) on push to `master`.

```bash
node --check public/game.js && wrangler deploy --dry-run
```

Every commit message must end with an exact `Model: <exact model name>` trailer.
