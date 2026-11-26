/* ============================================================
   Serveur de classement mondial (sans dépendance).
   Usage direct : node server/leaderboard-server.js
   Variables : PORT (8787), LEADERBOARD_FILE, LEADERBOARD_MAX
   Intégré aussi à serve.js pour le web local.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const core = require('./leaderboard-core.js');

const JSON_LIMIT = 20 * 1024;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_IP = 80;
const RATE_MAX_PLAYER = 8;

function secretHash(secret) {
  return crypto.createHash('sha256').update(String(secret || '')).digest('hex');
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > JSON_LIMIT) {
        reject(new Error('Corps de requête trop volumineux.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function createLeaderboard(options = {}) {
  const file = options.file || process.env.LEADERBOARD_FILE
    || path.join(__dirname, 'data', 'leaderboard.json');
  const maxEntries = Number(options.maxEntries || process.env.LEADERBOARD_MAX) || core.MAX_ENTRIES_DEFAULT;
  let entries = {};
  let season = core.seasonInfo(Date.now());
  let rewards = {};
  let lastSeason = null;
  let saveTimer = null;
  let lastPlayerSubmit = new Map();
  let ipWindow = new Map();

  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    entries = parsed && parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {};
    if (parsed && parsed.season && Number(parsed.season.id) > 0) season = parsed.season;
    rewards = parsed && parsed.rewards && typeof parsed.rewards === 'object' ? parsed.rewards : {};
    lastSeason = parsed && parsed.lastSeason && typeof parsed.lastSeason === 'object' ? parsed.lastSeason : null;
  } catch (error) {
    entries = {};
  }

  function currentParticipants() {
    return Object.values(entries).filter(entry =>
      Number(entry.lastSubmittedAt) >= Number(season.startedAt)
    ).length;
  }

  function ensureSeason(now = Date.now()) {
    const current = core.seasonInfo(now);
    if (Number(season && season.id) === current.id) return season;
    if (season && now >= Number(season.endsAt)) {
      const result = core.finalizeSeason(entries, season, now);
      lastSeason = result.lastSeason;
      rewards = { ...rewards, ...result.rewards };
    }
    season = current;
    persist();
    return season;
  }

  function publicSeason(now = Date.now()) {
    const info = ensureSeason(now);
    return {
      id: info.id,
      days: info.days,
      startedAt: info.startedAt,
      endsAt: info.endsAt,
      endsInMs: Math.max(0, Number(info.endsAt) - now),
      participants: currentParticipants()
    };
  }

  function publicLastSeason() {
    if (!lastSeason) return null;
    return {
      id: lastSeason.id,
      days: lastSeason.days,
      startedAt: lastSeason.startedAt,
      endedAt: lastSeason.endedAt,
      participantCount: lastSeason.participantCount,
      top: Array.isArray(lastSeason.top) ? lastSeason.top.slice(0, 10) : []
    };
  }

  function seasonEntries() {
    return Object.fromEntries(Object.entries(entries).filter(([, entry]) =>
      Number(entry.lastSubmittedAt) >= Number(season.startedAt)
    ));
  }

  function persist() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const payload = JSON.stringify({
          version: 1,
          updatedAt: Date.now(),
          season,
          lastSeason,
          rewards,
          entries
        }, null, 2);
        const temporary = `${file}.tmp`;
        fs.writeFileSync(temporary, payload, 'utf8');
        fs.renameSync(temporary, file);
      } catch (error) {
        console.warn('Classement : écriture impossible', error.message);
      }
    }, 400);
  }

  function ipAllowed(req) {
    const ip = req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : 'unknown';
    const now = Date.now();
    const list = (ipWindow.get(ip) || []).filter(time => now - time < RATE_WINDOW_MS);
    if (list.length >= RATE_MAX_IP) return false;
    list.push(now);
    ipWindow.set(ip, list);
    if (ipWindow.size > 5000) ipWindow = new Map();
    return true;
  }

  /* Clôture automatique de la saison, même sans visiteur. */
  ensureSeason(Date.now());
  const seasonTimer = setInterval(() => ensureSeason(Date.now()), 60 * 1000);
  if (typeof seasonTimer.unref === 'function') seasonTimer.unref();

  function playerAllowed(playerId) {
    const now = Date.now();
    const last = Number(lastPlayerSubmit.get(playerId)) || 0;
    if (now - last < 5000) return false;
    lastPlayerSubmit.set(playerId, now);
    if (lastPlayerSubmit.size > 20000) lastPlayerSubmit = new Map();
    return true;
  }

  async function handle(req, res, urlPath = '') {
    const isApi = urlPath === '/api/leaderboard'
      || urlPath === '/api/leaderboard/claim'
      || urlPath === '/api/leaderboard/leave'
      || urlPath === '/api/leaderboard/health'
      || urlPath.startsWith('/api/leaderboard/player/');
    if (!isApi) return false;

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400'
      });
      res.end();
      return true;
    }

    if (!ipAllowed(req)) {
      sendJson(res, 429, { error: 'Trop de requêtes. Réessayez dans une minute.' });
      return true;
    }
    ensureSeason(Date.now());

    if (urlPath === '/api/leaderboard/health' && req.method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        players: Object.keys(entries).length,
        maxEntries,
        season: publicSeason(),
        updatedAt: Date.now()
      });
      return true;
    }

    if (urlPath.startsWith('/api/leaderboard/player/') && req.method === 'GET') {
      const playerId = decodeURIComponent(urlPath.slice('/api/leaderboard/player/'.length));
      const ranked = core.rankEntries(seasonEntries(), 1, playerId);
      sendJson(res, 200, {
        ok: true,
        me: ranked.me,
        season: publicSeason(),
        reward: rewards[playerId] || null,
        updatedAt: ranked.updatedAt
      });
      return true;
    }

    if (urlPath === '/api/leaderboard' && req.method === 'GET') {
      const url = new URL(req.url || '/', 'http://localhost');
      const limit = Number(url.searchParams.get('limit') || 50);
      const playerId = url.searchParams.get('playerId') || '';
      sendJson(res, 200, {
        ok: true,
        season: publicSeason(),
        lastSeason: publicLastSeason(),
        reward: playerId ? rewards[playerId] || null : null,
        ...core.rankEntries(seasonEntries(), limit, playerId)
      });
      return true;
    }

    if (urlPath === '/api/leaderboard' && req.method === 'POST') {
      let body;
      try {
        body = await readBody(req);
      } catch (error) {
        sendJson(res, 413, { error: error.message });
        return true;
      }
      let input;
      try { input = JSON.parse(body || '{}'); } catch (error) {
        sendJson(res, 400, { error: 'JSON invalide.' });
        return true;
      }
      const validated = core.validateAndNormalize(input);
      if (!validated.ok) {
        sendJson(res, 422, { error: validated.reason });
        return true;
      }
      if (!playerAllowed(validated.entry.playerId)) {
        sendJson(res, 429, { error: 'Mise à jour trop fréquente. Réessayez dans quelques secondes.' });
        return true;
      }
      const result = core.upsertEntry(entries, validated, secretHash(validated.secret), Date.now(), season.id);
      if (!result.ok) {
        sendJson(res, 403, { error: result.reason });
        return true;
      }
      entries = core.pruneEntries(entries, maxEntries);
      persist();
      const ranked = core.rankEntries(seasonEntries(), 1, result.entry.playerId);
      sendJson(res, 200, {
        ok: true,
        me: ranked.me,
        total: ranked.total,
        season: publicSeason(),
        lastSeason: publicLastSeason(),
        reward: rewards[result.entry.playerId] || null,
        updatedAt: ranked.updatedAt
      });
      return true;
    }

    if (urlPath === '/api/leaderboard/claim' && req.method === 'POST') {
      let body;
      try {
        body = await readBody(req);
      } catch (error) {
        sendJson(res, 413, { error: error.message });
        return true;
      }
      let input;
      try { input = JSON.parse(body || '{}'); } catch (error) {
        sendJson(res, 400, { error: 'JSON invalide.' });
        return true;
      }
      const playerId = String(input.playerId || '');
      const playerSecret = String(input.playerSecret || '');
      const entry = entries[playerId];
      const reward = rewards[playerId];
      if (!entry || !reward || secretHash(playerSecret) !== entry.secretHash) {
        sendJson(res, 404, { error: 'Aucune récompense à réclamer.' });
        return true;
      }
      if (Number(input.seasonId) && Number(input.seasonId) !== Number(reward.seasonId)) {
        sendJson(res, 409, { error: 'Cette récompense ne correspond pas à la saison indiquée.' });
        return true;
      }
      delete rewards[playerId];
      persist();
      sendJson(res, 200, { ok: true, reward });
      return true;
    }

    if (urlPath === '/api/leaderboard/leave' && req.method === 'POST') {
      let body;
      try {
        body = await readBody(req);
      } catch (error) {
        sendJson(res, 413, { error: error.message });
        return true;
      }
      let input;
      try { input = JSON.parse(body || '{}'); } catch (error) {
        sendJson(res, 400, { error: 'JSON invalide.' });
        return true;
      }
      const playerId = String(input.playerId || '');
      const entry = entries[playerId];
      if (!entry || secretHash(String(input.playerSecret || '')) !== entry.secretHash) {
        sendJson(res, 404, { error: 'Joueur introuvable.' });
        return true;
      }
      delete entries[playerId];
      delete rewards[playerId];
      persist();
      sendJson(res, 200, { ok: true });
      return true;
    }

    sendJson(res, 405, { error: 'Méthode non autorisée.' });
    return true;
  }

  function close() {
    clearInterval(seasonTimer);
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify({
          version: 1,
          updatedAt: Date.now(),
          season,
          lastSeason,
          rewards,
          entries
        }, null, 2), 'utf8');
      } catch (error) { /* ignore */ }
    }
  }

  return { handle, close, entries: () => entries };
}

if (require.main === module) {
  const http = require('http');
  const port = Number(process.env.PORT) || 8787;
  const leaderboard = createLeaderboard();
  const server = http.createServer((req, res) => {
    let urlPath = '/';
    try {
      urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch (error) {
      sendJson(res, 400, { error: 'Requête invalide.' });
      return;
    }
    leaderboard.handle(req, res, urlPath).then(handled => {
      if (!handled) sendJson(res, 404, { error: 'Route inconnue.' });
    }).catch(error => sendJson(res, 500, { error: 'Erreur serveur.' }));
  });
  server.listen(port, () => {
    console.log(`Classement Euro Truck Manager : http://localhost:${port}/api/leaderboard`);
  });
  process.on('SIGINT', () => { leaderboard.close(); server.close(() => process.exit(0)); });
}

module.exports = { createLeaderboard, secretHash };
