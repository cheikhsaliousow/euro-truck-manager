/* ============================================================
   Sauvegarde locale : trois emplacements, comme Euro Coach Manager.
   Le rattrapage hors ligne est plafonné à 7 jours de jeu.
   ============================================================ */

import { S } from './store.js';
import { settings } from './settings.js';
import { citiesOf, continentById } from './continents.js';
import { catchUpOffline, formatGameTime } from './clock.js';
import { completeMission, ensureRequests, tickMissions } from './missions.js';
import { toast } from './feedback.js';
import { ensureCandidateFlow } from './drivers.js';
import { formatMoney } from './utils.js';

const SAVE_PREFIX = 'etm.save.v1.slot';
const LEGACY_SAVE_KEY = 'etm.save.v1';
const SAVE_VERSION = 1;
export const SAVE_SLOTS = 3;

export function normalizeSaveSlot(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= 1 && n <= SAVE_SLOTS ? n : 1;
}

export function saveSlotKey(slot) {
  return `${SAVE_PREFIX}${normalizeSaveSlot(slot)}`;
}

export function readSavedGame(slot) {
  try {
    const raw = localStorage.getItem(saveSlotKey(slot));
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function migrateLegacySave() {
  try {
    const legacy = localStorage.getItem(LEGACY_SAVE_KEY);
    if (!legacy) return;
    if (!localStorage.getItem(saveSlotKey(1))) {
      localStorage.setItem(saveSlotKey(1), legacy);
    }
    localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch (error) { /* stockage indisponible */ }
}

export function listSaveSlots() {
  migrateLegacySave();
  return Array.from({ length: SAVE_SLOTS }, (_, index) => {
    const slot = index + 1;
    const data = readSavedGame(slot);
    const valid = !!(data && data.company);
    return { slot, data: valid ? data : null, empty: !valid };
  });
}

export function deleteSavedGame(slot) {
  try { localStorage.removeItem(saveSlotKey(slot)); } catch (error) { /* ignore */ }
}

export function hasSave() {
  return listSaveSlots().some(item => !item.empty);
}

function snapshot() {
  return {
    version: SAVE_VERSION,
    company: S.company,
    gameMinutes: S.gameMinutes,
    gameMsPerMinute: S.gameMsPerMinute,
    speedFactor: S.speedFactor,
    money: S.money,
    coins: S.coins,
    coinsEarned: S.coinsEarned,
    transactions: S.transactions,
    totals: S.totals,
    fleet: S.fleet,
    activeVehicleId: S.activeVehicleId,
    trailers: S.trailers,
    activeTrailerId: S.activeTrailerId,
    truck: S.truck,
    mission: S.mission,
    offers: S.offers,
    history: S.history,
    notifications: S.notifications,
    unread: S.unread,
    missionTab: S.missionTab,
    selectedOfferId: S.selectedOfferId,
    loan: S.loan || null,
    candidates: S.candidates,
    drivers: S.drivers,
    nextCandidateAt: S.nextCandidateAt,
    driverPayrollAt: S.driverPayrollAt,
    onboardingDismissed: !!S.onboardingDismissed,
    savedAt: Date.now(),
    lastRealMs: Date.now()
  };
}

export function saveGame(slot = S.activeSaveSlot) {
  if (!S.started) return false;
  const target = normalizeSaveSlot(slot);
  try {
    localStorage.setItem(saveSlotKey(target), JSON.stringify(snapshot()));
    S.activeSaveSlot = target;
    S.lastSaveMs = Date.now();
    S.lastRealMs = Date.now();
    return true;
  } catch (error) {
    console.warn('Sauvegarde impossible', error);
    return false;
  }
}

export function saveNow() {
  const ok = saveGame();
  toast(ok ? 'Partie enregistrée.' : 'Sauvegarde impossible (stockage plein ?).', {
    icon: ok ? 'save' : 'alert-triangle',
    tone: ok ? 'green' : 'red'
  });
}

export function loadGame(slot = S.activeSaveSlot) {
  const target = normalizeSaveSlot(slot);
  const saved = readSavedGame(target);
  if (!saved || saved.version !== SAVE_VERSION || !saved.company) return false;
  S.activeSaveSlot = target;

  S.company = saved.company;
  S.company.continent = S.company.continent || 'europe';
  if (!S.company.country) {
    const home = citiesOf(S.company.continent).find(city => city.name === S.company.homeCity);
    S.company.country = (home && home.country) || 'FR';
  }
  S.gameMinutes = Number(saved.gameMinutes) || 0;
  S.gameMsPerMinute = Number(saved.gameMsPerMinute) || 8571;
  S.speedFactor = Number(saved.speedFactor) || 1;
  S.money = Number(saved.money) || 0;
  S.coins = Number(saved.coins) || 0;
  S.coinsEarned = Number(saved.coinsEarned) || 0;
  S.transactions = Array.isArray(saved.transactions) ? saved.transactions : [];
  S.totals = saved.totals || { revenue: 0, cost: 0, missions: 0, km: 0 };

  /* Flotte : migration des sauvegardes à un seul véhicule. */
  S.fleet = Array.isArray(saved.fleet)
    ? saved.fleet.filter(Boolean)
    : (saved.truck ? [saved.truck] : []);
  S.fleet.forEach((vehicle, index) => {
    if (!vehicle.id) vehicle.id = `legacy_${index}`;
    if (!vehicle.modelId) vehicle.modelId = vehicle.id;
    if (!Array.isArray(vehicle.cargoCategories)) vehicle.cargoCategories = ['general', 'fragile', 'express'];
    if (!vehicle.energy) vehicle.energy = 'diesel';
    if (!vehicle.energyUnit) vehicle.energyUnit = 'L';
    if (!vehicle.energyPrice) vehicle.energyPrice = 1.78;
    if (!vehicle.brandId) vehicle.brandId = 'auvray';
    if (!vehicle.family) vehicle.family = 'camionnette';
    if (!vehicle.country) vehicle.country = '—';
    if (!vehicle.class) vehicle.class = 'B';
    if (!vehicle.years) vehicle.years = '—';
    if (!vehicle.lengthM) vehicle.lengthM = 6;
    if (!vehicle.rangeKm) vehicle.rangeKm = Math.round((vehicle.tankL / Math.max(1, vehicle.lPer100)) * 100);
    if (!vehicle.powerCh) vehicle.powerCh = 140;
    if (!vehicle.maintenanceKm) vehicle.maintenanceKm = 30000;
    if (vehicle.lastServiceKm === undefined) vehicle.lastServiceKm = 0;
    if (vehicle.rechargeMin === undefined) vehicle.rechargeMin = null;
  });
  S.activeVehicleId = saved.activeVehicleId
    || (saved.truck && saved.truck.id)
    || (S.fleet[0] && S.fleet[0].id)
    || null;
  S.truck = S.fleet.find(vehicle => vehicle.id === S.activeVehicleId) || S.fleet[0] || null;
  S.activeVehicleId = S.truck ? S.truck.id : null;
  S.fleetIndex = Math.max(0, S.fleet.findIndex(vehicle => vehicle.id === S.activeVehicleId));

  /* Remorques */
  S.trailers = Array.isArray(saved.trailers) ? saved.trailers : [];
  S.trailers.forEach((trailer, index) => {
    if (!trailer.id) trailer.id = `trailer_${index}`;
    if (!trailer.modelId) trailer.modelId = trailer.id;
    if (!trailer.family) trailer.family = 'remorque';
    if (!trailer.brandId) trailer.brandId = 'aerotrail';
    if (!trailer.country) trailer.country = '—';
    if (!trailer.class) trailer.class = 'B';
    if (!trailer.years) trailer.years = '—';
    if (!trailer.lengthM) trailer.lengthM = 10;
    if (!trailer.energy) trailer.energy = 'diesel-frigo';
    if (!trailer.energyUnit) trailer.energyUnit = 'L';
    if (trailer.lPer100 === undefined) trailer.lPer100 = 0;
    if (trailer.rangeKm === undefined) trailer.rangeKm = 0;
    if (!trailer.maintenanceKm) trailer.maintenanceKm = 30000;
    if (trailer.lastServiceKm === undefined) trailer.lastServiceKm = 0;
    if (trailer.rechargeMin === undefined) trailer.rechargeMin = null;
  });
  S.activeTrailerId = saved.activeTrailerId || null;
  if (!S.trailers.some(trailer => trailer.id === S.activeTrailerId)) S.activeTrailerId = null;
  if (!S.truck || S.truck.family !== 'tracteur') S.activeTrailerId = null;
  S.trailerIndex = Math.max(0, S.trailers.findIndex(trailer => trailer.id === S.activeTrailerId));
  S.mission = saved.mission || null;
  S.offers = Array.isArray(saved.offers) ? saved.offers : [];
  S.history = Array.isArray(saved.history) ? saved.history : [];
  S.notifications = Array.isArray(saved.notifications) ? saved.notifications : [];
  S.unread = Number(saved.unread) || 0;
  S.missionTab = saved.missionTab === 'history' ? 'history' : 'active';
  S.selectedOfferId = saved.selectedOfferId || null;
  S.candidates = Array.isArray(saved.candidates) ? saved.candidates : [];
  S.drivers = Array.isArray(saved.drivers) ? saved.drivers : [];
  S.nextCandidateAt = Number(saved.nextCandidateAt) || 0;
  S.driverPayrollAt = Number(saved.driverPayrollAt) || 0;
  S.onboardingDismissed = !!saved.onboardingDismissed;
  ensureCandidateFlow();
  S.loan = saved.loan || null;
  S.mailFolder = 'all';
  S.mailSearch = '';
  S.mailSelectedId = null;
  S.started = true;
  if (!S.mission) S.missionTab = 'active';

  /* Retire les villes supprimées du réseau (îles) des offres et missions. */
  const continent = continentById(S.company.continent);
  const validNames = new Set(citiesOf(S.company.continent).map(city => city.name));
  if (!validNames.has(S.company.homeCity)) S.company.homeCity = continent.defaultCity;
  S.offers = S.offers.filter(offer => validNames.has(offer.fromName) && validNames.has(offer.toName));
  if (S.mission && (!validNames.has(S.mission.offer.fromName) || !validNames.has(S.mission.offer.toName))) {
    S.mission = null;
    S.truck.status = 'idle';
  }
  for (const vehicle of [...S.fleet, ...S.trailers]) {
    if (!validNames.has(vehicle.city)) vehicle.city = continent.defaultCity;
  }

  /* Rattrapage du temps écoulé depuis la dernière sauvegarde. */
  const last = Number(saved.lastRealMs) || Date.now();
  const delta = Math.max(0, Date.now() - last);
  if (delta > 15000) {
    const added = catchUpOffline(delta);
    if (added >= 1) {
      const hours = Math.round((added / 60) * 10) / 10;
      S.notifications.unshift({
        id: `offline_${Date.now()}`,
        title: 'Temps écoulé',
        body: `${hours} heure(s) de jeu se sont écoulées pendant votre absence.`,
        type: 'info',
        at: S.gameMinutes,
        read: true
      });
    }
  }
  S.lastRealMs = Date.now();
  S.lastSaveMs = Date.now();

  if (S.mission) {
    if (S.gameMinutes >= S.mission.arriveAt) {
      completeMission();
    } else {
      tickMissions();
    }
  }
  if (!S.mission) ensureRequests();

  return true;
}

export function resetGame() {
  /* Empêche la sauvegarde automatique de réécrire la partie pendant
     le rechargement (beforeunload appelle saveGame). */
  S.started = false;
  deleteSavedGame(S.activeSaveSlot);
  window.location.reload();
}

export function autosave() {
  if (!S.started) return;
  if (!settings.autosave) return;
  if (Date.now() - S.lastSaveMs < 10000) return;
  saveGame();
  const state = document.getElementById('save-state');
  if (state) state.textContent = `Dernière sauvegarde à ${formatGameTime(S.gameMinutes)} · ${formatMoney(S.money)}`;
}

export function speedFactorChanged(value) {
  S.speedFactor = Math.max(1, Number(value) || 1);
  saveGame();
  toast(`Vitesse du temps ×${S.speedFactor}`, { icon: 'fast-forward', tone: 'blue' });
  if (typeof S.onChange === 'function') S.onChange();
}
