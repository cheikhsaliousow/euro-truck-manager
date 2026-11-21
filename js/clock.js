/* ============================================================
   Horloge de jeu.
   Date de départ fixe : 1er janvier 2026, 06:00 (UTC).
   Une minute de jeu dure S.gameMsPerMinute millisecondes réelles,
   divisées par le facteur de vitesse choisi dans « Plus ».
   ============================================================ */

import { S } from './store.js';
import { clamp } from './utils.js';

/* Une journée de jeu = 1440 minutes. */
export const MINUTES_PER_DAY = 1440;

/* 1er janvier 2026 06:00 UTC — jamais la date du téléphone. */
export const START_EPOCH = Date.UTC(2026, 0, 1, 6, 0, 0);

const DATE_LONG = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
});
const DATE_SHORT = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC'
});
const DATE_COMPACT = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'
});
const TIME = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC'
});

export function gameDate(minutes = S.gameMinutes) {
  return new Date(START_EPOCH + Math.floor(minutes) * 60000);
}

export function formatGameDate(minutes) {
  return DATE_LONG.format(gameDate(minutes));
}
export function formatGameDateShort(minutes) {
  return DATE_SHORT.format(gameDate(minutes));
}
export function formatGameDateCompact(minutes) {
  return DATE_COMPACT.format(gameDate(minutes));
}
export function formatGameTime(minutes) {
  return TIME.format(gameDate(minutes));
}
export function formatGameDateTime(minutes) {
  return `${formatGameDateCompact(minutes)} · ${formatGameTime(minutes)}`;
}

export function dayIndex(minutes = S.gameMinutes) {
  return Math.floor(minutes / MINUTES_PER_DAY);
}

export function minutesUntil(target) {
  return Math.max(0, target - S.gameMinutes);
}

/* Avance l'horloge du temps réel écoulé. Renvoie les minutes ajoutées. */
export function advanceRealTime(realDeltaMs) {
  const perMinute = S.gameMsPerMinute / Math.max(1, S.speedFactor || 1);
  const raw = realDeltaMs / perMinute;
  /* Sécurité : un onglet resté ouvert très longtemps ne saute pas des mois. */
  const added = clamp(raw, 0, 7 * MINUTES_PER_DAY);
  S.gameMinutes += added;
  return added;
}

/* Rattrapage hors ligne, plafonné à 7 jours de jeu. */
export function catchUpOffline(realDeltaMs) {
  return advanceRealTime(realDeltaMs);
}

export function updateClockUI() {
  const dateLong = document.getElementById('gameDate');
  const dateShort = document.getElementById('gameDateNumeric');
  const time = document.getElementById('gameClock');
  const pageDate = document.getElementById('pageDate');
  if (dateLong) dateLong.textContent = formatGameDate();
  if (dateShort) dateShort.textContent = formatGameDateShort();
  if (time) time.textContent = formatGameTime();
  if (pageDate) pageDate.textContent = `${formatGameDate()} · ${formatGameTime()}`;
}

export function speedLabel(msPerMinute) {
  if (msPerMinute <= 1200) return 'Express';
  if (msPerMinute <= 10000) return 'Rapide';
  return 'Réaliste';
}
