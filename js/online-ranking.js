/* ============================================================
   Classement mondial en ligne : envoi des points de livraison et
   récupération du classement depuis un serveur compatible.
   Le jeu reste 100 % jouable hors ligne ; ce module ne fait rien
   si aucun serveur n'est configuré ou si le joueur n'a pas accepté.
   ============================================================ */

import { S } from './store.js';
import { settings, setSetting } from './settings.js';
import { grantVehicles } from './fleet.js';
import { VEHICLES } from './data.js';
import { grantBonusCash } from './finance.js';
import { recordCoinDelta } from './anti-cheat.js';
import { notify, toast } from './feedback.js';
import { formatMoney, formatCoins } from './utils.js';

const URL_KEY = 'etm.leaderboard.url';
let lastAutoSubmitAt = 0;
let lastSyncAt = 0;
let pendingSubmit = null;

function randomToken() {
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      return globalThis.crypto.randomUUID().replace(/-/g, '');
    }
  } catch (error) { /* ignore */ }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

export function ensurePlayerIdentity() {
  if (!S.playerId) S.playerId = `p_${randomToken().slice(0, 24)}`;
  if (!S.playerSecret) S.playerSecret = randomToken();
  return { playerId: S.playerId, playerSecret: S.playerSecret };
}

export function defaultServerUrl() {
  try {
    if (typeof window === 'undefined' || !window.location) return '';
    const { protocol, hostname, origin } = window.location;
    if (!/^https?:$/.test(protocol)) return '';
    if (/appassets\.androidplatform\.net$/i.test(hostname || '')) return '';
    return `${origin}/api/leaderboard`;
  } catch (error) {
    return '';
  }
}

export function serverUrl() {
  try {
    const stored = localStorage.getItem(URL_KEY);
    if (stored) return stored;
  } catch (error) { /* ignore */ }
  return defaultServerUrl();
}

export function setServerUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) {
    try { localStorage.removeItem(URL_KEY); } catch (error) { /* ignore */ }
    return '';
  }
  let normalized = raw.replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(normalized) && !normalized.startsWith('/')) {
    normalized = `https://${normalized}`;
  }
  if (/^https?:\/\//i.test(normalized) && !/\/api\/leaderboard$/i.test(normalized)) {
    normalized = `${normalized}/api/leaderboard`;
  }
  if (normalized.startsWith('/') && !normalized.endsWith('/api/leaderboard')) {
    normalized = `${normalized.replace(/\/+$/, '')}/api/leaderboard`;
  }
  try { localStorage.setItem(URL_KEY, normalized); } catch (error) { /* ignore */ }
  return normalized;
}

export function onlineEnabled() {
  return settings.onlineRanking === true;
}

export function setOnlineEnabled(value) {
  setSetting('onlineRanking', !!value);
  S.rankingOnlineData = null;
  S.rankingOnlineError = '';
  S.rankingOnlineFetchedAt = 0;
  if (value) ensurePlayerIdentity();
}

export function rankingReady() {
  return !!serverUrl() && onlineEnabled();
}

export function rankingPoints(state = S) {
  const totals = state.totals || {};
  return Math.max(0, Math.round((Number(totals.missions) || 0) * 3));
}

function payloadForServer() {
  const identity = ensurePlayerIdentity();
  const info = S.company || {};
  const totals = S.totals || {};
  const deliveries = Math.max(0, Number(totals.missions) || 0);
  const km = Math.max(0, Number(totals.km) || 0);
  return {
    version: 1,
    playerId: identity.playerId,
    playerSecret: identity.playerSecret,
    name: String(info.owner || 'Joueur').slice(0, 40),
    company: String(info.name || 'Entreprise').slice(0, 60),
    country: String(info.country || '').slice(0, 40),
    points: rankingPoints(S),
    deliveries,
    km,
    gameMinutes: Math.max(0, Number(S.gameMinutes) || 0),
    reputation: Math.max(0, Math.min(100, Number(info.reputation) || 50))
  };
}

async function request(url, options = {}, timeoutMs = 8000) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller ? controller.signal : undefined,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      }
    });
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (error) { data = null; }
    if (!response.ok) {
      return { ok: false, reason: (data && data.error) || `Serveur indisponible (${response.status}).` };
    }
    return { ok: true, data };
  } catch (error) {
    return { ok: false, reason: 'Classement en ligne injoignable.' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function claimedSeasons() {
  return new Set((Array.isArray(S.rankingClaimedSeasons) ? S.rankingClaimedSeasons : []).map(Number));
}

async function claimServerReward(seasonId) {
  const identity = ensurePlayerIdentity();
  const base = serverUrl().replace(/\/api\/leaderboard$/i, '');
  return request(`${base}/api/leaderboard/claim`, {
    method: 'POST',
    body: JSON.stringify({ playerId: identity.playerId, playerSecret: identity.playerSecret, seasonId })
  });
}

/* Applique une récompense de saison une seule fois, puis prévient le serveur. */
function applySeasonReward(data) {
  const reward = data && data.reward;
  if (!reward || !Number(reward.seasonId)) return null;
  const seasonId = Number(reward.seasonId);
  if (claimedSeasons().has(seasonId)) {
    /* Réessai silencieux si le serveur n'a pas encore validé la réclamation. */
    claimServerReward(seasonId).catch(() => {});
    return null;
  }
  const cash = Math.max(0, Number(reward.cash) || 0);
  const coins = Math.max(0, Number(reward.coins) || 0);
  const vehicles = Array.isArray(reward.vehicles) ? reward.vehicles.filter(Boolean) : [];
  if (cash > 0) grantBonusCash(cash, `Classement · saison ${seasonId}`);
  if (coins > 0) {
    S.coins = (Number(S.coins) || 0) + coins;
    S.coinsEarned = (Number(S.coinsEarned) || 0) + coins;
    recordCoinDelta(coins, `Classement · saison ${seasonId}`);
  }
  if (vehicles.length) grantVehicles(vehicles, undefined, { silent: true });
  S.rankingClaimedSeasons = [...claimedSeasons(), seasonId];
  const parts = [];
  if (cash > 0) parts.push(formatMoney(cash));
  if (coins > 0) parts.push(formatCoins(coins));
  vehicles.forEach(id => {
    const model = VEHICLES.find(vehicle => vehicle.id === id);
    if (model) parts.push(`${model.brand} ${model.model}`);
  });
  notify(
    'Récompense de saison',
    `Saison ${seasonId} · ${reward.label || 'Classement mondial'} · ${parts.join(' + ')}`,
    'finance'
  );
  toast(`Récompense de saison · ${parts.join(' + ')}`, { icon: 'trophy', tone: 'green', ms: 6000 });
  claimServerReward(seasonId).catch(() => {});
  return reward;
}

export async function submitRanking(force = false) {
  if (!rankingReady()) return { ok: false, reason: 'Classement en ligne non activé.' };
  if (!S.started) return { ok: false, reason: 'Partie non démarrée.' };
  const now = Date.now();
  if (!force && now - lastAutoSubmitAt < 60000) {
    return { ok: true, throttled: true };
  }
  if (pendingSubmit) return pendingSubmit;
  lastAutoSubmitAt = now;
  pendingSubmit = request(serverUrl(), {
    method: 'POST',
    body: JSON.stringify(payloadForServer())
  }).then(result => {
    pendingSubmit = null;
    if (result.ok) {
      S.onlineRank = result.data && result.data.me ? result.data.me : null;
      applySeasonReward(result.data);
    }
    return result;
  });
  return pendingSubmit;
}

export async function fetchRanking(limit = 50) {
  if (!serverUrl()) return { ok: false, reason: 'Aucun serveur de classement configuré.' };
  const identity = ensurePlayerIdentity();
  const separator = serverUrl().includes('?') ? '&' : '?';
  const url = `${serverUrl()}${separator}limit=${Math.max(1, Math.min(100, limit))}&playerId=${encodeURIComponent(identity.playerId)}`;
  const result = await request(url, { method: 'GET' });
  if (result.ok && result.data) applySeasonReward(result.data);
  return result;
}

export async function refreshOnlineRanking(force = false) {
  const submitted = await submitRanking(force);
  if (!submitted.ok) return submitted;
  return fetchRanking(50);
}

/* Quitte le classement et supprime l'entrée côté serveur. */
export async function leaveOnlineRanking() {
  const url = serverUrl();
  setOnlineEnabled(false);
  if (!url) return { ok: true };
  const identity = ensurePlayerIdentity();
  const base = url.replace(/\/api\/leaderboard$/i, '');
  return request(`${base}/api/leaderboard/leave`, {
    method: 'POST',
    body: JSON.stringify({ playerId: identity.playerId, playerSecret: identity.playerSecret })
  });
}

/* Synchronisation de fond : récupère aussi les récompenses de saison. */
export function syncOnlineRanking() {
  if (!S.started || !rankingReady()) return null;
  const now = Date.now();
  if (now - lastSyncAt < 5 * 60 * 1000) return null;
  lastSyncAt = now;
  return refreshOnlineRanking().catch(() => null);
}
