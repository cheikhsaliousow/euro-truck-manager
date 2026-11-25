/* ============================================================
   Protection de l'économie locale.
   - Sanity checks au chargement (valeurs finies, bornes, cohérence).
   - Journal des pièces pour vérifier chaque variation.
   - Chien de garde : toute modification de trésorerie ou de pièces
     qui ne correspond pas à une opération connue est annulée.
   La sauvegarde signée reste la première barrière ; ce module protège
   aussi la partie en cours d'exécution.
   ============================================================ */

import { S } from './store.js';
import { notify, toast } from './feedback.js';
import { formatSignedMoney, uid } from './utils.js';

const MAX_MONEY = 2_000_000_000;
const MAX_COINS = 2_000_000;
const SEEN_LIMIT = 600;

let expectedMoney = null;
let expectedCoins = null;
let seenTransactions = new Set();
let seenCoinEvents = new Set();
let lastAlertAt = -Infinity;

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function securityState() {
  if (!S.security || typeof S.security !== 'object' || Array.isArray(S.security)) {
    S.security = { anomalies: 0, lastAt: 0, lastReason: '', recoveredFromBackup: false };
  }
  S.security.anomalies = Math.max(0, Math.floor(finite(S.security.anomalies)));
  S.security.lastAt = Math.max(0, finite(S.security.lastAt));
  S.security.lastReason = String(S.security.lastReason || '');
  S.security.recoveredFromBackup = S.security.recoveredFromBackup === true;
  return S.security;
}

function flagAnomaly(reason, silent = false) {
  const security = securityState();
  security.anomalies += 1;
  security.lastAt = finite(S.gameMinutes);
  security.lastReason = reason;
  if (silent) return;
  if (finite(S.gameMinutes) - lastAlertAt < 5) return;
  lastAlertAt = finite(S.gameMinutes);
  notify('Protection de la partie', reason, 'finance');
  toast(reason, { icon: 'shield-alert', tone: 'red', ms: 5000 });
}

/* Journal des pièces : chaque variation légitime passe par ici. */
export function recordCoinDelta(delta, label = '') {
  const value = Math.round(finite(delta));
  if (!value) return 0;
  if (!Array.isArray(S.coinLedger)) S.coinLedger = [];
  S.coinLedger.unshift({
    id: uid('coin'),
    delta: value,
    label: String(label || ''),
    at: finite(S.gameMinutes)
  });
  if (S.coinLedger.length > 160) S.coinLedger.length = 160;
  return value;
}

/* Vérifie et répare les valeurs chargées avant de démarrer la partie. */
export function sanitizeEconomy(options = {}) {
  const silent = options.silent === true;
  const security = securityState();

  S.money = Math.round(finite(S.money));
  S.coins = Math.max(0, Math.floor(finite(S.coins)));
  S.coinsEarned = Math.max(0, Math.floor(finite(S.coinsEarned)));

  if (!S.totals || typeof S.totals !== 'object') {
    S.totals = { revenue: 0, cost: 0, missions: 0, km: 0 };
  }
  S.totals.revenue = Math.max(0, finite(S.totals.revenue));
  S.totals.cost = Math.max(0, finite(S.totals.cost));
  S.totals.missions = Math.max(0, Math.floor(finite(S.totals.missions)));
  S.totals.km = Math.max(0, finite(S.totals.km));

  const transactions = Array.isArray(S.transactions) ? S.transactions : [];
  S.transactions = transactions;
  if (!Array.isArray(S.coinLedger)) S.coinLedger = [];

  /* Bornes extrêmes : elles n'écrasent jamais une partie normale, mais
     bloquent les valeurs absurdes injectées à la main. */
  if (S.money > MAX_MONEY) {
    S.money = MAX_MONEY;
    flagAnomaly('Trésorerie anormalement élevée : montant plafonné.', silent);
  }
  if (S.money < -MAX_MONEY) S.money = -MAX_MONEY;

  if (S.coins > MAX_COINS) {
    S.coins = MAX_COINS;
    flagAnomaly('Solde de pièces anormalement élevé : montant plafonné.', silent);
  }
  return { money: S.money, coins: S.coins, anomalies: security.anomalies };
}

/* Initialise le chien de garde après un chargement ou une nouvelle partie. */
export function initEconomyWatch() {
  expectedMoney = Math.round(finite(S.money));
  expectedCoins = Math.max(0, Math.floor(finite(S.coins)));
  seenTransactions = new Set((S.transactions || []).map(tx => tx && tx.id).filter(Boolean));
  seenCoinEvents = new Set((S.coinLedger || []).map(event => event && event.id).filter(Boolean));
  lastAlertAt = -Infinity;
}

function collectNewDeltas() {
  let moneyDelta = 0;
  const transactions = Array.isArray(S.transactions) ? S.transactions : [];
  for (const tx of transactions) {
    if (!tx || !tx.id || seenTransactions.has(tx.id)) continue;
    seenTransactions.add(tx.id);
    moneyDelta += Math.round(finite(tx.amount));
  }
  let coinDelta = 0;
  const coinEvents = Array.isArray(S.coinLedger) ? S.coinLedger : [];
  for (const event of coinEvents) {
    if (!event || !event.id || seenCoinEvents.has(event.id)) continue;
    seenCoinEvents.add(event.id);
    coinDelta += Math.round(finite(event.delta));
  }
  if (seenTransactions.size > SEEN_LIMIT) {
    seenTransactions = new Set(transactions.map(tx => tx && tx.id).filter(Boolean));
  }
  if (seenCoinEvents.size > SEEN_LIMIT) {
    seenCoinEvents = new Set(coinEvents.map(event => event && event.id).filter(Boolean));
  }
  return { moneyDelta, coinDelta };
}

/* Appelé régulièrement : annule toute variation non justifiée. */
export function watchEconomy(options = {}) {
  const silent = options.silent === true;
  if (!S.started) {
    initEconomyWatch();
    return { ok: true };
  }
  if (expectedMoney == null || expectedCoins == null) initEconomyWatch();

  const { moneyDelta, coinDelta } = collectNewDeltas();
  expectedMoney += moneyDelta;
  expectedCoins = Math.max(0, expectedCoins + coinDelta);

  const actualMoney = Math.round(finite(S.money));
  const actualCoins = Math.max(0, Math.floor(finite(S.coins)));
  let corrected = false;

  if (Math.abs(actualMoney - expectedMoney) > 1) {
    const difference = actualMoney - expectedMoney;
    S.money = expectedMoney;
    corrected = true;
    flagAnomaly(
      `Trésorerie incohérente (${formatSignedMoney(difference)}) : opération annulée.`,
      silent
    );
  }
  if (actualCoins !== expectedCoins) {
    const difference = actualCoins - expectedCoins;
    S.coins = expectedCoins;
    corrected = true;
    flagAnomaly(
      `Solde de pièces incohérent (${difference > 0 ? '+' : ''}${difference}) : opération annulée.`,
      silent
    );
  }

  if (corrected && !silent && typeof S.onChange === 'function') S.onChange();
  return { ok: !corrected, money: S.money, coins: S.coins };
}
