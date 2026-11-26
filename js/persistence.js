/* ============================================================
   Sauvegarde locale : trois emplacements, comme Euro Coach Manager.
   Le rattrapage hors ligne est plafonné à 7 jours de jeu.
   ============================================================ */

import { S } from './store.js';
import { settings } from './settings.js';
import { citiesOf, continentById } from './continents.js';
import { PERMIT_CLASS_BY_FAMILY } from './data.js';
import { offlineMinutes, formatGameTime } from './clock.js';
import { ensureRequests } from './missions.js';
import { simulateOffline } from './offline.js';
import { toast, notify } from './feedback.js';
import { signSnapshot, verifySnapshot } from './save-integrity.js';
import { initEconomyWatch, sanitizeEconomy, watchEconomy } from './anti-cheat.js';
import {
  classLevel, derivePermit, driverPermit, ensureCandidateFlow, requiredPermit, DRIVER_CONTRACT_DAYS
} from './drivers.js';
import { normalizeCompanyNetwork } from './network.js';
import { normalizeMarket } from './market.js';
import { normalizeClients } from './clients.js';
import { applyShipperRoster, migrateShipperNames } from './shippers.js';
import { ensureSites } from './sites.js';
import { formatCoins, formatDuration, formatMoney, formatSignedMoney } from './utils.js';

const SAVE_PREFIX = 'etm.save.v1.slot';
const LEGACY_SAVE_KEY = 'etm.save.v1';
const SECURITY_KEY = 'etm.security.v1';
const SAVE_VERSION = 1;
export const SAVE_SLOTS = 3;

function securityEnabled() {
  try {
    return localStorage.getItem(SECURITY_KEY) === '1';
  } catch (error) {
    return false;
  }
}

function enableSecurity() {
  try { localStorage.setItem(SECURITY_KEY, '1'); } catch (error) { /* ignore */ }
}

function verifyProtected(data) {
  const check = verifySnapshot(data);
  if (check.legacy && securityEnabled()) {
    return { ok: false, legacy: false, reason: 'Signature de sauvegarde absente.' };
  }
  return check;
}

/* Active la protection et signe une seule fois les anciennes parties.
   Une sauvegarde non signée après cette migration est considérée comme
   modifiée. */
function ensureSaveProtection() {
  let enabled = securityEnabled();
  if (enabled) return true;
  let anySecure = false;
  const existing = [];
  for (let slot = 1; slot <= SAVE_SLOTS; slot += 1) {
    let data = null;
    try {
      const raw = localStorage.getItem(saveSlotKey(slot));
      data = raw ? JSON.parse(raw) : null;
    } catch (error) {
      data = null;
    }
    if (data && data.secure) anySecure = true;
    if (data) existing.push({ slot, data });
  }
  if (anySecure && !enabled) {
    enabled = true;
    enableSecurity();
  }
  if (!enabled && !anySecure) {
    existing.forEach(({ slot, data }) => {
      const check = verifySnapshot(data);
      if (!check.ok) return;
      try {
        localStorage.setItem(saveSlotKey(slot), JSON.stringify(signSnapshot(data)));
      } catch (error) { /* stockage plein */ }
    });
    enabled = true;
    enableSecurity();
  }
  return enabled;
}

export function normalizeSaveSlot(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= 1 && n <= SAVE_SLOTS ? n : 1;
}

export function saveSlotKey(slot) {
  return `${SAVE_PREFIX}${normalizeSaveSlot(slot)}`;
}

function backupSlotKey(slot) {
  return `${saveSlotKey(slot)}.bak`;
}

function readBackupGame(slot) {
  try {
    const raw = localStorage.getItem(backupSlotKey(slot));
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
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
  ensureSaveProtection();
  return Array.from({ length: SAVE_SLOTS }, (_, index) => {
    const slot = index + 1;
    const data = readSavedGame(slot);
    const valid = !!(data && data.company);
    const check = data ? verifyProtected(data) : { ok: false };
    return { slot, data: valid ? data : null, empty: !valid, tampered: valid && check.ok === false };
  });
}

export function deleteSavedGame(slot) {
  try {
    localStorage.removeItem(saveSlotKey(slot));
    localStorage.removeItem(backupSlotKey(slot));
  } catch (error) { /* ignore */ }
}

export function hasSave() {
  return listSaveSlots().some(item => !item.empty);
}

function snapshot() {
  return {
    version: SAVE_VERSION,
    company: S.company,
    gameMinutes: S.gameMinutes,
    money: S.money,
    coins: S.coins,
    coinsEarned: S.coinsEarned,
    adDay: S.adDay,
    adsWatched: S.adsWatched,
    adCoinsEarned: S.adCoinsEarned,
    adChestDay: S.adChestDay,
    adStreak: S.adStreak,
    adStreakLastDay: S.adStreakLastDay,
    repairAdDay: S.repairAdDay,
    repairAdsWatched: S.repairAdsWatched,
    adLoyaltyProgress: S.adLoyaltyProgress,
    adLoyaltyReady: S.adLoyaltyReady,
    adLoyaltyLastDay: S.adLoyaltyLastDay,
    transactions: S.transactions,
    totals: S.totals,
    tax: S.tax,
    fleet: S.fleet,
    activeVehicleId: S.activeVehicleId,
    trailers: S.trailers,
    activeTrailerId: S.activeTrailerId,
    truck: S.truck,
    missions: S.missions,
    offers: S.offers,
    history: S.history,
    deliveredCities: S.deliveredCities,
    objectivesClaimed: S.objectivesClaimed,
    career: S.career,
    coinLedger: S.coinLedger,
    security: S.security,
    playerId: S.playerId,
    playerSecret: S.playerSecret,
    rankingClaimedSeasons: S.rankingClaimedSeasons,
    notifications: S.notifications,
    unread: S.unread,
    missionTab: S.missionTab,
    selectedOfferId: S.selectedOfferId,
    loan: S.loan || null,
    market: S.market,
    sites: S.sites,
    sitesContinent: S.sitesContinent,
    sitesVersion: S.sitesVersion,
    candidates: S.candidates,
    drivers: S.drivers,
    nextCandidateAt: S.nextCandidateAt,
    driverPayrollAt: S.driverPayrollAt,
    savedAt: Date.now(),
    lastRealMs: Date.now()
  };
}

export function saveGame(slot = S.activeSaveSlot) {
  if (!S.started) return false;
  if (S.stressMode) return false;
  /* Annule une éventuelle modification directe de la trésorerie ou des
     pièces avant de signer la sauvegarde. */
  watchEconomy({ silent: true });
  ensureSaveProtection();
  const target = normalizeSaveSlot(slot);
  try {
    const key = saveSlotKey(target);
    const previousRaw = localStorage.getItem(key);
    if (previousRaw) {
      try {
        const previous = JSON.parse(previousRaw);
        if (verifyProtected(previous).ok) {
          localStorage.setItem(backupSlotKey(target), previousRaw);
        }
      } catch (error) { /* ancienne sauvegarde illisible : on ne l'écrase pas */ }
    }
    localStorage.setItem(key, JSON.stringify(signSnapshot(snapshot())));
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
  let saved = readSavedGame(target);
  if (!saved) return false;
  let recoveredFromBackup = false;
  const integrity = verifyProtected(saved);
  if (!integrity.ok) {
    const backup = readBackupGame(target);
    const backupIntegrity = backup ? verifyProtected(backup) : { ok: false };
    if (backupIntegrity.ok) {
      saved = backup;
      recoveredFromBackup = true;
    } else {
      toast('Sauvegarde modifiée détectée : chargement bloqué.', {
        icon: 'shield-alert', tone: 'red', ms: 6000
      });
      return false;
    }
  }
  if (saved.version !== SAVE_VERSION || !saved.company) return false;
  S.activeSaveSlot = target;

  S.company = saved.company;
  S.company.continent = S.company.continent || 'europe';
  if (!S.company.country) {
    const home = citiesOf(S.company.continent).find(city => city.name === S.company.homeCity);
    S.company.country = (home && home.country) || 'FR';
  }
  normalizeCompanyNetwork(S.company);
  normalizeClients(S.company);
  applyShipperRoster(S.company);
  S.gameMinutes = Number(saved.gameMinutes) || 0;
  S.money = Number(saved.money) || 0;
  S.coins = Number(saved.coins) || 0;
  S.coinsEarned = Number(saved.coinsEarned) || 0;
  S.adDay = Number.isFinite(Number(saved.adDay)) ? Number(saved.adDay) : Math.floor(S.gameMinutes / 1440);
  S.adsWatched = Number(saved.adsWatched) || 0;
  S.adCoinsEarned = Number(saved.adCoinsEarned) || 0;
  S.adChestDay = Number.isFinite(Number(saved.adChestDay)) ? Number(saved.adChestDay) : -1;
  S.adStreak = Math.max(0, Number(saved.adStreak) || 0);
  S.adStreakLastDay = Number.isFinite(Number(saved.adStreakLastDay)) ? Number(saved.adStreakLastDay) : -1;
  S.repairAdDay = Number.isFinite(Number(saved.repairAdDay)) ? Number(saved.repairAdDay) : -1;
  S.repairAdsWatched = Math.max(0, Number(saved.repairAdsWatched) || 0);
  S.adLoyaltyProgress = Math.max(0, Math.min(30, Number(saved.adLoyaltyProgress) || 0));
  S.adLoyaltyReady = saved.adLoyaltyReady === true;
  S.adLoyaltyLastDay = Number.isFinite(Number(saved.adLoyaltyLastDay)) ? Number(saved.adLoyaltyLastDay) : -1;
  S.transactions = Array.isArray(saved.transactions) ? saved.transactions : [];
  S.totals = saved.totals || { revenue: 0, cost: 0, missions: 0, km: 0 };
  S.tax = saved.tax && typeof saved.tax === 'object'
    ? { ...saved.tax }
    : {
      periodStart: S.gameMinutes,
      revenueStart: (S.totals && S.totals.revenue) || 0,
      costStart: (S.totals && S.totals.cost) || 0,
      paidTotal: 0,
      lastBillAt: 0,
      lastBillAmount: 0,
      lastProfit: 0
    };
  S.tax.periodStart = Number.isFinite(Number(S.tax.periodStart)) ? Number(S.tax.periodStart) : S.gameMinutes;
  S.tax.periodStart = Math.min(S.tax.periodStart, S.gameMinutes);
  S.tax.revenueStart = Number.isFinite(Number(S.tax.revenueStart))
    ? Number(S.tax.revenueStart)
    : ((S.totals && S.totals.revenue) || 0);
  S.tax.costStart = Number.isFinite(Number(S.tax.costStart))
    ? Number(S.tax.costStart)
    : ((S.totals && S.totals.cost) || 0);
  S.tax.paidTotal = Math.max(0, Number(S.tax.paidTotal) || 0);
  S.tax.lastBillAt = Math.max(0, Number(S.tax.lastBillAt) || 0);
  S.tax.lastBillAmount = Math.max(0, Number(S.tax.lastBillAmount) || 0);
  S.tax.lastProfit = Math.max(0, Number(S.tax.lastProfit) || 0);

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
    vehicle.class = PERMIT_CLASS_BY_FAMILY[vehicle.family] || vehicle.class || 'D';
    vehicle.type = String(vehicle.type || '').replace(/\s+classe\s+[A-D]\b/gi, '').trim();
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
    trailer.class = PERMIT_CLASS_BY_FAMILY[trailer.family] || trailer.class || 'A';
    trailer.type = String(trailer.type || '').replace(/\s+classe\s+[A-D]\b/gi, '').trim();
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
  S.missions = Array.isArray(saved.missions)
    ? saved.missions.filter(Boolean)
    : (saved.mission ? [{
      ...saved.mission,
      truckId: saved.mission.truckId || (S.truck && S.truck.id),
      driverId: saved.mission.driverId || null
    }] : []);
  S.missionSelectedId = S.missions[0] ? S.missions[0].id : null;
  S.offers = Array.isArray(saved.offers) ? saved.offers : [];
  migrateShipperNames(S.company, S.offers);
  S.history = Array.isArray(saved.history) ? saved.history : [];
  S.deliveredCities = Array.isArray(saved.deliveredCities)
    ? [...new Set(saved.deliveredCities.filter(Boolean))]
    : [...new Set(S.history.map(entry => entry && entry.toName).filter(Boolean))];
  S.objectivesClaimed = saved.objectivesClaimed && typeof saved.objectivesClaimed === 'object'
    && !Array.isArray(saved.objectivesClaimed)
    ? { ...saved.objectivesClaimed }
    : {};
  S.career = saved.career && typeof saved.career === 'object' && !Array.isArray(saved.career)
    ? { ...saved.career }
    : {};
  S.coinLedger = Array.isArray(saved.coinLedger) ? saved.coinLedger : [];
  S.security = saved.security && typeof saved.security === 'object' && !Array.isArray(saved.security)
    ? { ...saved.security }
    : { anomalies: 0, lastAt: 0, lastReason: '', recoveredFromBackup: false };
  S.playerId = typeof saved.playerId === 'string' && saved.playerId ? saved.playerId : null;
  S.playerSecret = typeof saved.playerSecret === 'string' && saved.playerSecret ? saved.playerSecret : null;
  S.rankingClaimedSeasons = Array.isArray(saved.rankingClaimedSeasons)
    ? saved.rankingClaimedSeasons.map(Number).filter(Number.isFinite)
    : [];
  S.notifications = Array.isArray(saved.notifications) ? saved.notifications : [];
  S.unread = Number(saved.unread) || 0;
  S.missionTab = saved.missionTab === 'history' ? 'history' : 'active';
  S.selectedOfferId = saved.selectedOfferId || null;
  S.candidates = Array.isArray(saved.candidates) ? saved.candidates : [];
  S.drivers = Array.isArray(saved.drivers) ? saved.drivers : [];
  S.drivers.forEach(driver => {
    driver.fatigue = Math.max(0, Math.min(100, Number(driver.fatigue) || 0));
    driver.mood = Math.max(0, Math.min(100, Number.isFinite(Number(driver.mood)) ? Number(driver.mood) : 70));
    driver.incidents = Math.max(0, Number(driver.incidents) || 0);
    driver.trainingLevel = Math.max(0, Number(driver.trainingLevel) || 0);
    driver.permit = String(driver.permit || '').toUpperCase();
    if (!['A', 'B', 'C', 'D'].includes(driver.permit)) {
      driver.permit = derivePermit(driver.experience, driver.rating);
    }
    driver.salaryHistory = Array.isArray(driver.salaryHistory) ? driver.salaryHistory : [];
    driver.salaryPaidTotal = Math.max(0, Number(driver.salaryPaidTotal) || 0);
    driver.contractDays = Math.min(
      DRIVER_CONTRACT_DAYS,
      Math.max(1, Number(driver.contractDays) || DRIVER_CONTRACT_DAYS)
    );
    driver.contractStart = Number.isFinite(Number(driver.contractStart))
      ? Number(driver.contractStart)
      : (Number(driver.hiredAt) || S.gameMinutes);
    driver.contractEnd = Number(driver.contractEnd);
    if (!Number.isFinite(driver.contractEnd) || driver.contractEnd <= 0) {
      driver.contractEnd = driver.contractStart + DRIVER_CONTRACT_DAYS * 1440;
    }
    const contractLimit = driver.contractStart + DRIVER_CONTRACT_DAYS * 1440;
    if (driver.contractEnd > contractLimit) driver.contractEnd = contractLimit;
    /* Migration : un ancien chauffeur ne doit pas disparaître au chargement. */
    if (driver.contractEnd <= S.gameMinutes) {
      driver.contractStart = S.gameMinutes;
      driver.contractEnd = S.gameMinutes + DRIVER_CONTRACT_DAYS * 1440;
    }
    driver.stats = driver.stats && typeof driver.stats === 'object'
      ? {
        deliveries: Math.max(0, Number(driver.stats.deliveries) || 0),
        km: Math.max(0, Number(driver.stats.km) || 0),
        net: Number(driver.stats.net) || 0,
        late: Math.max(0, Number(driver.stats.late) || 0),
        incidents: Math.max(0, Number(driver.stats.incidents) || 0)
      }
      : { deliveries: 0, km: 0, net: 0, late: 0, incidents: 0 };
    driver.restUntil = Math.max(0, Number(driver.restUntil) || 0);
    driver.trainingUntil = Math.max(0, Number(driver.trainingUntil) || 0);
    driver.restMinutes = Math.max(0, Number(driver.restMinutes) || 0);
    driver.trainingMinutes = Math.max(0, Number(driver.trainingMinutes) || 0);
    if (driver.restUntil && driver.restUntil <= S.gameMinutes) driver.restUntil = 0;
    if (driver.trainingUntil && driver.trainingUntil <= S.gameMinutes) driver.trainingUntil = 0;
    /* Une ancienne affectation reste valide : le permis est aligné sur le véhicule. */
    const assignedVehicle = S.fleet.find(vehicle => vehicle.id === driver.tractorId);
    if (assignedVehicle) {
      const assignedTrailer = S.trailers.find(trailer => trailer.id === driver.trailerId) || null;
      const required = requiredPermit(assignedVehicle, assignedTrailer);
      if (classLevel(driverPermit(driver)) < classLevel(required)) driver.permit = required;
    }
    if (Number(driver.restUntil) > S.gameMinutes) driver.status = 'resting';
    else if (Number(driver.trainingUntil) > S.gameMinutes) driver.status = 'training';
    else if (driver.tractorId) driver.status = 'assigned';
    else driver.status = 'available';
  });
  S.nextCandidateAt = Number(saved.nextCandidateAt) || 0;
  S.driverPayrollAt = Number(saved.driverPayrollAt) || 0;
  ensureCandidateFlow();
  S.loan = saved.loan || null;
  S.market = normalizeMarket(saved.market);
  S.sites = Array.isArray(saved.sites) ? saved.sites : [];
  S.sitesContinent = saved.sitesContinent || null;
  S.sitesVersion = Number(saved.sitesVersion) || 0;
  ensureSites();
  S.mailFolder = 'demandes';
  S.mailCountry = null;
  S.mailCategory = 'all';
  S.mailTruckChoice = null;
  S.mailSearch = '';
  S.mailSelectedId = null;
  S.started = true;
  if (!S.missions.length) S.missionTab = 'active';

  /* Retire les villes supprimées du réseau (îles) des offres et missions. */
  const continent = continentById(S.company.continent);
  const validNames = new Set(citiesOf(S.company.continent).map(city => city.name));
  if (!validNames.has(S.company.homeCity)) S.company.homeCity = continent.defaultCity;
  const truckIds = new Set(S.fleet.map(vehicle => vehicle.id));
  S.offers = S.offers
    .filter(offer => validNames.has(offer.fromName) && validNames.has(offer.toName))
    .map(offer => offer.publicMarket
      ? offer
      : { ...offer, truckId: offer.truckId || (S.truck && S.truck.id) })
    .filter(offer => offer.publicMarket || truckIds.has(offer.truckId));
  S.missions = S.missions.filter(mission =>
    mission && mission.offer && mission.truckId && truckIds.has(mission.truckId)
    && validNames.has(mission.offer.fromName) && validNames.has(mission.offer.toName)
  );
  const busyTrucks = new Set(S.missions.map(mission => mission.truckId));
  for (const vehicle of S.fleet) {
    if (!validNames.has(vehicle.city)) vehicle.city = continent.defaultCity;
    if (busyTrucks.has(vehicle.id)) {
      vehicle.status = S.gameMinutes >= (S.missions.find(m => m.truckId === vehicle.id)?.departAt || 0) ? 'driving' : 'loading';
    } else if (vehicle.status === 'maintenance' && Number(vehicle.serviceUntil) > S.gameMinutes) {
      /* Révision en cours : on la conserve. */
    } else if (vehicle.status === 'maintenance') {
      vehicle.status = 'idle';
      vehicle.wear = 0;
      vehicle.lastServiceKm = vehicle.odoKm;
      vehicle.serviceUntil = 0;
    } else if (vehicle.transfer && validNames.has(vehicle.transfer.toCity)) {
      vehicle.transfer.siteId = vehicle.transfer.siteId || '';
      vehicle.transfer.arriveAt = Number(vehicle.transfer.arriveAt) || S.gameMinutes;
      vehicle.status = 'transfer';
    } else {
      vehicle.transfer = null;
      if (vehicle.status !== 'idle') vehicle.status = 'idle';
    }
  }
  for (const trailer of S.trailers) {
    if (!validNames.has(trailer.city)) trailer.city = continent.defaultCity;
    if (trailer.status === 'maintenance' && Number(trailer.serviceUntil) <= S.gameMinutes) {
      trailer.status = 'idle';
      trailer.wear = 0;
      trailer.lastServiceKm = trailer.odoKm;
      trailer.serviceUntil = 0;
    }
  }

  /* Rattrapage du temps écoulé depuis la dernière sauvegarde. */
  sanitizeEconomy();
  const last = Number(saved.lastRealMs) || Date.now();
  const delta = Math.max(0, Date.now() - last);
  if (delta > 15000) {
    const added = offlineMinutes(delta);
    if (added >= 1) {
      const report = simulateOffline(added);
      if (report) {
        const parts = [`${formatDuration(report.minutes)} hors ligne`];
        if (report.deliveries > 0) {
          parts.push(`${report.deliveries} livraison${report.deliveries > 1 ? 's' : ''}`);
          parts.push(`trésorerie ${formatSignedMoney(report.moneyDelta)}`);
        } else if (report.movingTrucks > 0) {
          parts.push(`${report.movingTrucks} camion${report.movingTrucks > 1 ? 's' : ''} encore en route`);
          if (report.moneyDelta) parts.push(`trésorerie ${formatSignedMoney(report.moneyDelta)}`);
        } else {
          parts.push('aucune livraison terminée');
          if (report.moneyDelta) parts.push(`trésorerie ${formatSignedMoney(report.moneyDelta)}`);
        }
        if (report.coins > 0) parts.push(`+${formatCoins(report.coins)}`);
        S.notifications.unshift({
          id: `offline_${Date.now()}`,
          title: 'Progression hors ligne',
          body: `${parts.join(' · ')}.`,
          type: 'mission',
          at: S.gameMinutes,
          read: false
        });
        S.unread = (Number(S.unread) || 0) + 1;
      }
    }
  }
  S.lastRealMs = Date.now();
  S.lastSaveMs = Date.now();

  ensureRequests();
  initEconomyWatch();
  if (recoveredFromBackup) {
    S.security = {
      ...(S.security || {}),
      recoveredFromBackup: true,
      lastReason: 'Sauvegarde restaurée depuis la copie de secours.'
    };
    notify(
      'Sauvegarde restaurée',
      'La sauvegarde principale avait été modifiée. La dernière copie saine a été chargée.',
      'finance'
    );
    toast('Sauvegarde restaurée depuis la copie de secours.', {
      icon: 'shield-check', tone: 'green', ms: 5000
    });
  }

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
