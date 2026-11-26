/* ============================================================
   Cœur du classement mondial : points de trajet, validation,
   saisons de 15 jours et récompenses.
   Aucune dépendance : utilisable par le serveur et par les tests.
   ============================================================ */

const MAX_ENTRIES_DEFAULT = 5000;
const SEASON_DAYS = 15;
const SEASON_MS = SEASON_DAYS * 24 * 60 * 60 * 1000;
const SEASON_ANCHOR = Date.UTC(2026, 0, 1, 0, 0, 0);

const SEASON_VEHICLES = {
  1: ['stetson-king'],
  2: ['stetson-titan'],
  3: ['stetson-ranger']
};

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function text(value, maxLength) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/* 3 points par livraison terminée. Le classement récompense donc
   l'accumulation de trajets, sans tenir compte des kilomètres. */
function computePoints(deliveries) {
  return Math.max(0, Math.round(number(deliveries) * 3));
}

function validateAndNormalize(input, now = Date.now()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, reason: 'Données invalides.' };
  }
  const playerId = text(input.playerId, 64);
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(playerId)) {
    return { ok: false, reason: 'Identifiant de joueur invalide.' };
  }
  const playerSecret = text(input.playerSecret, 128);
  if (playerSecret.length < 8) {
    return { ok: false, reason: 'Jeton de joueur invalide.' };
  }
  const name = text(input.name, 40) || 'Joueur';
  const company = text(input.company, 60) || 'Entreprise';
  const country = text(input.country, 40);

  const deliveries = Math.max(0, Math.floor(number(input.deliveries)));
  const km = Math.max(0, Math.round(number(input.km)));
  const gameMinutes = Math.max(0, Math.round(number(input.gameMinutes)));
  const reputation = Math.max(0, Math.min(100, number(input.reputation, 50)));
  const points = computePoints(deliveries);

  if (deliveries > 1_000_000 || km > 100_000_000 || gameMinutes > 200_000_000) {
    return { ok: false, reason: 'Progression hors limites.' };
  }
  if (km > Math.max(5000, gameMinutes * 4)) {
    return { ok: false, reason: 'Distance incohérente avec le temps de jeu.' };
  }
  if (deliveries > Math.max(25, gameMinutes / 3)) {
    return { ok: false, reason: 'Nombre de livraisons incohérent avec le temps de jeu.' };
  }
  if (Number.isFinite(Number(input.points)) && Math.abs(number(input.points) - points) > 1) {
    return { ok: false, reason: 'Points incohérents avec les trajets déclarés.' };
  }

  return {
    ok: true,
    entry: {
      playerId,
      name,
      company,
      country,
      points,
      deliveries,
      km,
      gameMinutes,
      reputation,
      updatedAt: now,
      version: 1
    },
    secret: playerSecret
  };
}

function publicEntry(entry) {
  if (!entry) return null;
  return {
    playerId: entry.playerId,
    name: entry.name,
    company: entry.company,
    country: entry.country,
    points: entry.points,
    careerPoints: entry.careerPoints,
    deliveries: entry.deliveries,
    km: entry.km,
    reputation: entry.reputation,
    updatedAt: entry.updatedAt
  };
}

function sortEntries(entries) {
  return Object.values(entries || {}).sort((a, b) =>
    number(b.points) - number(a.points)
    || number(b.deliveries) - number(a.deliveries)
    || number(a.updatedAt) - number(b.updatedAt)
  );
}

function upsertEntry(entries, validated, secretHash, now = Date.now(), seasonId = 1) {
  const store = entries && typeof entries === 'object' ? entries : {};
  const incoming = validated.entry;
  const existing = store[incoming.playerId];
  if (existing && existing.secretHash && existing.secretHash !== secretHash) {
    return { ok: false, reason: 'Identifiant déjà utilisé par un autre joueur.' };
  }
  const incomingTotal = Math.max(0, number(incoming.points));
  const previousTotal = existing
    ? Math.max(number(existing.careerPoints), number(existing.totalPoints), number(existing.points))
    : 0;
  const sameSeason = !!existing && Number(existing.seasonId) === Number(seasonId);
  const gained = existing ? Math.max(0, incomingTotal - previousTotal) : incomingTotal;
  const entry = {
    ...incoming,
    points: sameSeason ? Math.max(0, number(existing.points) + gained) : gained,
    careerPoints: Math.max(previousTotal, incomingTotal),
    seasonId: Number(seasonId) || 1,
    secretHash,
    firstSeenAt: existing ? existing.firstSeenAt : now,
    lastSubmittedAt: now,
    bestPoints: Math.max(number(existing && existing.bestPoints), sameSeason ? number(existing.points) + gained : gained)
  };
  store[incoming.playerId] = entry;
  return { ok: true, entry };
}

function rankEntries(entries, limit = 50, playerId = '') {
  const sorted = sortEntries(entries);
  const top = sorted.slice(0, Math.max(1, Math.min(100, Math.round(number(limit, 50)))));
  const meIndex = playerId ? sorted.findIndex(entry => entry.playerId === playerId) : -1;
  return {
    updatedAt: Date.now(),
    total: sorted.length,
    entries: top.map((entry, index) => ({ rank: index + 1, ...publicEntry(entry) })),
    me: meIndex >= 0 ? { rank: meIndex + 1, ...publicEntry(sorted[meIndex]) } : null
  };
}

function pruneEntries(entries, maxEntries = MAX_ENTRIES_DEFAULT) {
  const sorted = sortEntries(entries);
  const limit = Math.max(1, Math.min(50000, Math.round(number(maxEntries, MAX_ENTRIES_DEFAULT))));
  if (sorted.length <= limit) return entries;
  const kept = {};
  sorted.slice(0, limit).forEach(entry => { kept[entry.playerId] = entry; });
  return kept;
}

function seasonInfo(now = Date.now()) {
  const elapsed = Math.max(0, number(now) - SEASON_ANCHOR);
  const index = Math.floor(elapsed / SEASON_MS);
  const startedAt = SEASON_ANCHOR + index * SEASON_MS;
  return {
    id: index + 1,
    days: SEASON_DAYS,
    startedAt,
    endsAt: startedAt + SEASON_MS,
    endsInMs: Math.max(0, startedAt + SEASON_MS - number(now))
  };
}

function seasonRewardForRank(rank) {
  const position = Math.max(1, Math.round(number(rank)));
  if (position <= 3) {
    return {
      rank: position,
      coins: 0,
      cash: 0,
      vehicles: SEASON_VEHICLES[position] || [],
      label: position === 1 ? 'Champion · camion exclusif'
        : position === 2 ? 'Vice-champion · camion exclusif'
          : 'Podium · camion exclusif'
    };
  }
  if (position <= 10) {
    return {
      rank: position,
      coins: Math.max(10, 32 - (position - 4) * 3),
      cash: 0,
      vehicles: [],
      label: 'Top 10 · pièces'
    };
  }
  if (position <= 20) {
    const cashTable = [20000, 16000, 13000, 11000, 9000, 7500, 6000, 4500, 3000, 2000];
    return {
      rank: position,
      coins: 0,
      cash: cashTable[position - 11] || 2000,
      vehicles: [],
      label: 'Top 20 · argent'
    };
  }
  return { rank: position, coins: 0, cash: 0, vehicles: [], label: 'Aucune récompense' };
}

function finalizeSeason(entries, season, now = Date.now()) {
  const eligible = sortEntries(entries).filter(entry =>
    number(entry.lastSubmittedAt) >= number(season.startedAt)
  );
  const rewards = {};
  eligible.slice(0, 20).forEach((entry, index) => {
    const reward = seasonRewardForRank(index + 1);
    if (!reward.coins && !reward.cash && !reward.vehicles.length) return;
    rewards[entry.playerId] = {
      ...reward,
      seasonId: season.id,
      awardedAt: now
    };
  });
  const top = eligible.slice(0, 10).map((entry, index) => ({
    rank: index + 1,
    playerId: entry.playerId,
    name: entry.name,
    company: entry.company,
    country: entry.country,
    points: entry.points,
    deliveries: entry.deliveries,
    km: entry.km
  }));
  return {
    lastSeason: {
      id: season.id,
      days: season.days,
      startedAt: season.startedAt,
      endedAt: season.endsAt,
      participantCount: eligible.length,
      top,
      rewards
    },
    rewards
  };
}

module.exports = {
  MAX_ENTRIES_DEFAULT,
  SEASON_DAYS,
  SEASON_MS,
  SEASON_VEHICLES,
  computePoints,
  validateAndNormalize,
  publicEntry,
  sortEntries,
  upsertEntry,
  rankEntries,
  pruneEntries,
  seasonInfo,
  seasonRewardForRank,
  finalizeSeason
};
