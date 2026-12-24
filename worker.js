// Cloudflare Worker API for Blood Crescent (bc.senkrov.com)
// Static game files in `public/` bypass this Worker directly at the edge via
// `assets.run_worker_first: ["/api/*"]`. Only `/api/*` invokes this Worker.

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-store'
};

const VALID_INPUT_MODES = new Set(['mouse', 'keyboard', 'touch']);
const ipBuckets = new Map();
let schemaReady = false;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS
    }
  });
}

function checkRateLimit(ip) {
  const now = Date.now();
  if (ipBuckets.size > 512) ipBuckets.clear();
  const recent = (ipBuckets.get(ip) || []).filter((ts) => now - ts < 60_000);
  if (recent.length >= 8) {
    ipBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipBuckets.set(ip, recent);
  return true;
}

function sanitizeName(raw) {
  if (typeof raw !== 'string') return 'CURSED BLADE';
  const cleaned = raw
    .replace(/[^\w\s.\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return cleaned.length > 0 ? cleaned.toUpperCase() : 'CURSED BLADE';
}

function toBoundedInt(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const i = Math.trunc(n);
  if (i < min || i > max) return null;
  return i;
}

async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS leaderboard (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_name TEXT NOT NULL,
        score INTEGER NOT NULL,
        wave INTEGER NOT NULL,
        max_combo INTEGER NOT NULL DEFAULT 1,
        parries INTEGER NOT NULL DEFAULT 0,
        kills INTEGER NOT NULL DEFAULT 0,
        victory INTEGER NOT NULL DEFAULT 0,
        input_mode TEXT NOT NULL DEFAULT 'mouse',
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
      )
    `),
    db.prepare(`
      CREATE INDEX IF NOT EXISTS idx_leaderboard_ranking
        ON leaderboard (score DESC, wave DESC, parries DESC, id ASC)
    `)
  ]);
  schemaReady = true;
}

async function fetchTopEntries(db, limit = 15) {
  const { results } = await db
    .prepare(
      `SELECT id, player_name AS playerName, score, wave, max_combo AS maxCombo,
              parries, kills, victory, input_mode AS inputMode, created_at AS createdAt
         FROM leaderboard
        ORDER BY score DESC, wave DESC, parries DESC, id ASC
        LIMIT ?1`
    )
    .bind(limit)
    .all();
  return results || [];
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return new Response('Not Found', { status: 404, headers: SECURITY_HEADERS });
    }

    if (!env.DB) {
      return jsonResponse({ ok: false, error: 'Leaderboard database binding unavailable.' }, 503);
    }

    if (url.pathname === '/api/leaderboard') {
      try {
        await ensureSchema(env.DB);

        if (request.method === 'GET') {
          const reqLimit = Number(url.searchParams.get('limit') || 15);
          const limit = Number.isFinite(reqLimit) ? Math.min(50, Math.max(1, Math.trunc(reqLimit))) : 15;
          const entries = await fetchTopEntries(env.DB, limit);
          return jsonResponse({ ok: true, entries });
        }

        if (request.method === 'POST') {
          const ip = request.headers.get('CF-Connecting-IP') || 'local';
          if (!checkRateLimit(ip)) {
            return jsonResponse({ ok: false, error: 'Too many submissions. Wait a moment.' }, 429);
          }

          const ct = request.headers.get('Content-Type') || '';
          if (!ct.includes('application/json')) {
            return jsonResponse({ ok: false, error: 'Expected application/json.' }, 415);
          }

          const rawText = await request.text();
          if (rawText.length > 2048) {
            return jsonResponse({ ok: false, error: 'Payload too large.' }, 413);
          }

          let body;
          try {
            body = JSON.parse(rawText);
          } catch {
            return jsonResponse({ ok: false, error: 'Invalid JSON.' }, 400);
          }

          const playerName = sanitizeName(body.playerName);
          const score = toBoundedInt(body.score, 1, 5_000_000);
          const wave = toBoundedInt(body.wave, 1, 999);
          const maxCombo = toBoundedInt(body.maxCombo ?? 1, 1, 9999);
          const parries = toBoundedInt(body.parries ?? 0, 0, 9999);
          const kills = toBoundedInt(body.kills ?? 0, 0, 99999);
          const victory = body.victory ? 1 : 0;
          const inputMode = VALID_INPUT_MODES.has(body.inputMode) ? body.inputMode : 'mouse';

          if (score === null || wave === null || maxCombo === null || parries === null || kills === null) {
            return jsonResponse({ ok: false, error: 'Invalid run statistics.' }, 400);
          }

          const maxPlausible = (kills + 1) * 5500 + parries * 2200 + wave * 8500;
          if (score > maxPlausible) {
            return jsonResponse({ ok: false, error: 'Score failed plausibility check.' }, 400);
          }

          const insertRes = await env.DB
            .prepare(
              `INSERT INTO leaderboard (player_name, score, wave, max_combo, parries, kills, victory, input_mode)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
            )
            .bind(playerName, score, wave, maxCombo, parries, kills, victory, inputMode)
            .run();

          const insertedId = Number(insertRes?.meta?.last_row_id || 0);
          const rankRow = await env.DB
            .prepare(
              `SELECT COUNT(*) + 1 AS rank
                 FROM leaderboard
                WHERE score > ?1 OR (score = ?1 AND id < ?2)`
            )
            .bind(score, insertedId)
            .first();

          const rank = Number(rankRow?.rank || 1);
          const entries = await fetchTopEntries(env.DB, 15);
          return jsonResponse({ ok: true, id: insertedId, rank, entries }, 201);
        }

        return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405);
      } catch (err) {
        console.error('Leaderboard D1 error:', err);
        return jsonResponse({ ok: false, error: 'Internal leaderboard error.' }, 500);
      }
    }

    return jsonResponse({ ok: false, error: 'Not found.' }, 404);
  }
};
