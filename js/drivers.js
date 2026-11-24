/* ============================================================
   Chauffeurs : candidatures, embauche, affectation et salaires.
   Même principe qu'Euro Coach Manager :
   - des candidatures arrivent dans le Mail et expirent ;
   - on recrute ou on refuse depuis la fiche du candidat ;
   - les chauffeurs coûtent un salaire par jour de jeu ;
   - leur fatigue, leur moral et leur formation changent la conduite.
   ============================================================ */

import { S } from './store.js';
import { addTransaction } from './finance.js';
import { notify, toast } from './feedback.js';
import { MINUTES_PER_DAY, formatGameDateTime } from './clock.js';
import { generateOffersForTruck, missionForTruck } from './missions.js';
import { clamp } from './utils.js';

const FIRST = [
  'Lucas', 'Hugo', 'Nathan', 'Théo', 'Louis', 'Gabriel', 'Jules', 'Adam', 'Raphaël', 'Arthur',
  'Emma', 'Léa', 'Chloé', 'Manon', 'Camille', 'Sarah', 'Inès', 'Jade', 'Louise', 'Alice',
  'Marco', 'Diego', 'Pablo', 'Luca', 'Mateo', 'Tomas', 'Andrés', 'Milan', 'Jonas', 'Elias'
];
const LAST = [
  'Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau',
  'Simon', 'Laurent', 'Lefebvre', 'Michel', 'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier',
  'Rossi', 'Silva', 'Costa', 'Novak', 'Kowalski', 'Jansen', 'Meyer', 'Fischer', 'Andersen', 'Popescu'
];
const COLORS = ['#0f172a', '#1d4ed8', '#047857', '#b45309', '#7c3aed', '#be123c', '#0369a1', '#4d7c0f'];

const MAX_CANDIDATES = 10;
const MIN_CANDIDATES = 6;
const CANDIDATE_TTL_MS = 45 * 60 * 1000;
const NEW_CANDIDATE_MIN_MS = 4 * 60 * 1000;
const NEW_CANDIDATE_MAX_MS = 7 * 60 * 1000;
export const DRIVER_CONTRACT_DAYS = 15;
const DRIVER_CONTRACT_MINUTES = DRIVER_CONTRACT_DAYS * MINUTES_PER_DAY;

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function uniqueName() {
  const used = new Set([
    ...(S.candidates || []).map(item => item.name),
    ...(S.drivers || []).map(item => item.name)
  ]);
  let name = '';
  for (let attempt = 0; attempt < 30; attempt += 1) {
    name = `${pick(FIRST)} ${pick(LAST)}`;
    if (!used.has(name)) return name;
  }
  return `${name} ${(S.candidates || []).length + (S.drivers || []).length + 2}`;
}

function initialsOf(name) {
  const parts = String(name).split(' ');
  return `${(parts[0] || '')[0] || ''}${(parts[parts.length - 1] || '')[0] || ''}`.toUpperCase();
}

export function makeCandidate() {
  const name = uniqueName();
  const experience = 1 + Math.floor(Math.random() * 20);
  const skill = Math.round(clamp(38 + experience * 2 + Math.random() * 22, 35, 98));
  const rating = Math.round((3.2 + skill / 45 + Math.random() * 0.3) * 10) / 10;
  const salary = Math.round((70 + experience * 4 + skill * 0.9) / 5) * 5;
  const messages = [
    `Je conduis depuis ${experience} ans et je cherche une entreprise sérieuse.`,
    `${experience} ans de route, aucun accident. Disponible immédiatement.`,
    `J’ai travaillé ${experience} ans en longue distance, je souhaite me rapprocher.`,
    `Permis poids lourd, ${experience} ans d’expérience, ponctuel et soigneux.`
  ];
  return {
    id: `cand_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    initials: initialsOf(name),
    color: pick(COLORS),
    experience,
    skill,
    rating: Math.min(5, rating),
    permit: derivePermit(experience, rating),
    salary,
    message: pick(messages),
    arrivedAt: Date.now(),
    status: 'pending'
  };
}

export function ensureCandidateFlow(force = false) {
  if (!Array.isArray(S.candidates)) S.candidates = [];
  if (!Array.isArray(S.drivers)) S.drivers = [];
  /* Migration des anciens chauffeurs affectés à un simple camion. */
  S.drivers.forEach(driver => {
    if (driver.truckId) {
      if (!driver.tractorId) driver.tractorId = driver.truckId;
      delete driver.truckId;
    }
    if (driver.tractorId === undefined) driver.tractorId = null;
    if (driver.trailerId === undefined) driver.trailerId = null;
    if (!driver.tractorId || !driver.trailerId) driver.status = 'available';
  });
  if (force || S.candidates.length < MIN_CANDIDATES) {
    while (S.candidates.length < (force ? 8 : MIN_CANDIDATES)) {
      S.candidates.push(makeCandidate());
    }
    S.nextCandidateAt = Date.now() + NEW_CANDIDATE_MIN_MS;
  }
  if (!Number(S.nextCandidateAt)) S.nextCandidateAt = Date.now() + NEW_CANDIDATE_MIN_MS;
  if (!Number(S.driverPayrollAt)) S.driverPayrollAt = Number(S.gameMinutes) || 0;
}

/* Appelé par la boucle : fait expirer les vieilles candidatures et en fait arriver. */
export function updateCandidates() {
  if (!S.started) return;
  if (!Array.isArray(S.candidates)) { ensureCandidateFlow(); return; }
  const now = Date.now();
  const before = S.candidates.length;
  S.candidates = S.candidates.filter(candidate => now - (Number(candidate.arrivedAt) || now) < CANDIDATE_TTL_MS);

  /* Il doit toujours rester plusieurs profils à consulter. */
  let arrived = false;
  while (S.candidates.length < MIN_CANDIDATES) {
    S.candidates.push(makeCandidate());
    arrived = true;
  }
  if (now >= (Number(S.nextCandidateAt) || 0) && S.candidates.length < MAX_CANDIDATES) {
    S.candidates.push(makeCandidate());
    S.nextCandidateAt = now + NEW_CANDIDATE_MIN_MS + Math.random() * (NEW_CANDIDATE_MAX_MS - NEW_CANDIDATE_MIN_MS);
    arrived = true;
  }

  if (arrived || S.candidates.length !== before) {
    if (typeof S.onChange === 'function') S.onChange();
  }
}

export function hireCandidate(id) {
  const candidate = (S.candidates || []).find(item => item.id === id);
  if (!candidate) return false;
  S.candidates = S.candidates.filter(item => item.id !== id);
  S.drivers.push({
    id: `drv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: candidate.name,
    initials: candidate.initials,
    color: candidate.color,
    experience: candidate.experience,
    skill: candidate.skill,
    rating: candidate.rating,
    permit: candidate.permit || derivePermit(candidate.experience, candidate.rating),
    salary: candidate.salary,
    salaryHistory: [],
    salaryPaidTotal: 0,
    stats: { deliveries: 0, km: 0, net: 0, late: 0, incidents: 0 },
    hiredAt: S.gameMinutes,
    contractDays: DRIVER_CONTRACT_DAYS,
    contractStart: S.gameMinutes,
    contractEnd: S.gameMinutes + DRIVER_CONTRACT_MINUTES,
    contractExpiredNotified: false,
    tractorId: null,
    trailerId: null,
    fatigue: 0,
    mood: 70,
    incidents: 0,
    trainingLevel: 0,
    status: 'available'
  });
  ensureCandidateFlow();
  notify(
    'Nouveau chauffeur',
    `${candidate.name} rejoint votre entreprise pour ${DRIVER_CONTRACT_DAYS} jours (${candidate.experience} ans d’expérience, ${candidate.salary} €/jour).`,
    'fleet'
  );
  toast(`${candidate.name} est embauché.`, { icon: 'user-check', tone: 'green' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function refuseCandidate(id) {
  const candidate = (S.candidates || []).find(item => item.id === id);
  if (!candidate) return false;
  S.candidates = S.candidates.filter(item => item.id !== id);
  ensureCandidateFlow();
  toast(`Candidature de ${candidate.name} refusée.`, { icon: 'user-x', tone: 'amber' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function fireDriver(id) {
  const driver = (S.drivers || []).find(item => item.id === id);
  if (!driver) return false;
  if ((S.missions || []).some(mission => mission.driverId === id)) {
    toast('Ce chauffeur est en mission. Terminez-la avant de le licencier.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  const truck = (S.fleet || []).find(vehicle => vehicle.id === driver.tractorId);
  S.drivers = S.drivers.filter(item => item.id !== id);
  if (truck) generateOffersForTruck(truck);
  toast(`${driver.name} quitte l'entreprise.`, { icon: 'user-x', tone: 'red' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

/* Renouvelle le contrat pour une nouvelle période de 15 jours maximum. */
export function renewDriverContract(driverId) {
  const driver = (S.drivers || []).find(item => item.id === driverId);
  if (!driver) return false;
  driver.contractDays = DRIVER_CONTRACT_DAYS;
  driver.contractStart = S.gameMinutes;
  driver.contractEnd = S.gameMinutes + DRIVER_CONTRACT_MINUTES;
  driver.contractExpiredNotified = false;
  notify(
    'Contrat renouvelé',
    `${driver.name} reste dans l’entreprise jusqu’au ${formatGameDateTime(driver.contractEnd)} (${DRIVER_CONTRACT_DAYS} jours maximum).`,
    'fleet'
  );
  toast(`Contrat de ${driver.name} renouvelé pour ${DRIVER_CONTRACT_DAYS} jours.`, {
    icon: 'file-signature', tone: 'green'
  });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

/* Fin de contrat : le chauffeur termine sa mission en cours, puis quitte
   l'entreprise. Un contrat ne peut jamais dépasser 15 jours. */
export function tickDriverContracts() {
  let changed = false;
  for (const driver of [...(S.drivers || [])]) {
    const end = Number(driver.contractEnd) || 0;
    if (!end || end > S.gameMinutes) continue;
    const mission = (S.missions || []).some(item => item.driverId === driver.id);
    if (mission) {
      if (!driver.contractExpiredNotified) {
        driver.contractExpiredNotified = true;
        notify(
          'Fin de contrat',
          `${driver.name} termine sa mission en cours, puis son contrat de ${DRIVER_CONTRACT_DAYS} jours prendra fin.`,
          'fleet'
        );
      }
      continue;
    }
    const truck = (S.fleet || []).find(vehicle => vehicle.id === driver.tractorId);
    if (truck && (truck.transfer || ['maintenance', 'loading', 'driving'].includes(truck.status))) continue;
    S.drivers = S.drivers.filter(item => item.id !== driver.id);
    if (truck) {
      truck.status = truck.status === 'maintenance' ? truck.status : 'idle';
      generateOffersForTruck(truck);
    }
    notify(
      'Fin de contrat',
      `${driver.name} quitte l’entreprise après ${DRIVER_CONTRACT_DAYS} jours. Recrutez un nouveau chauffeur ou renouvelez avant l’échéance.`,
      'fleet'
    );
    toast(`Contrat de ${driver.name} terminé.`, { icon: 'user-x', tone: 'amber' });
    ensureCandidateFlow();
    changed = true;
  }
  if (changed && typeof S.onChange === 'function') S.onChange();
  return changed;
}

/* ─────────────── Permis et ensembles ─────────────── */

/* A est le permis le plus élevé. La formation fait monter d'un grade :
   D → C → B → A. */
const CLASS_LEVEL = { A: 4, B: 3, C: 2, D: 1 };
export const PERMIT_ORDER = ['D', 'C', 'B', 'A'];
export const PERMIT_LABELS = {
  A: 'Tracteurs et semi-remorques',
  B: 'Bennes et camions frigorifiques',
  C: 'Fourgons',
  D: 'Camionnettes'
};
const TRAINING_COSTS = { D: 2500, C: 4500, B: 7000, A: 2500 };
export const TRAINING_MINUTES = 120;
export const REST_MAX_MINUTES = 180;

export function classLevel(value) {
  return CLASS_LEVEL[normalizePermit(value)] || 1;
}

export function normalizePermit(value) {
  const permit = String(value || '').toUpperCase();
  return CLASS_LEVEL[permit] ? permit : 'D';
}

export function permitFromLevel(level) {
  return ['D', 'C', 'B', 'A'][Math.max(1, Math.min(4, level)) - 1];
}

export function nextPermit(value) {
  const permit = normalizePermit(value);
  const index = PERMIT_ORDER.indexOf(permit);
  return index >= 0 && index < PERMIT_ORDER.length - 1 ? PERMIT_ORDER[index + 1] : null;
}

export function allowedCategories(permit) {
  const level = classLevel(permit);
  return ['A', 'B', 'C', 'D'].filter(code => classLevel(code) <= level);
}

/* Permis déduit de l'expérience pour les anciennes sauvegardes. */
export function derivePermit(experience, rating = 3.5) {
  const years = Number(experience) || 0;
  const note = Number(rating) || 3.5;
  if (years >= 15 && note >= 4.2) return 'A';
  if (years >= 10) return 'B';
  if (years >= 5) return 'C';
  return 'D';
}

function explicitPermit(driver) {
  const value = String((driver && driver.permit) || '').toUpperCase();
  return CLASS_LEVEL[value] ? value : '';
}

export function driverPermit(driver) {
  return explicitPermit(driver) || derivePermit(driver && driver.experience, driver && driver.rating);
}

/* La remorque n'a pas de catégorie de permis : la famille du véhicule
   tracteur ou du véhicule rigide détermine le permis nécessaire. */
export function requiredPermit(vehicle, trailer = null) {
  if (!vehicle) return 'A';
  const family = vehicle.family || '';
  if (family === 'tracteur') return 'A';
  if (family === 'benne' || family === 'frigorifique') return 'B';
  if (family === 'fourgon') return 'C';
  if (family === 'camionnette') return 'D';
  return permitFromLevel(classLevel(vehicle.class));
}

export function ensembleCompatible(driver, vehicle, trailer) {
  if (!driver || !vehicle) return false;
  return classLevel(driverPermit(driver)) >= classLevel(requiredPermit(vehicle, trailer));
}

export function trainingQuote(driver) {
  const permit = driverPermit(driver);
  const next = nextPermit(permit);
  return {
    permit,
    next,
    max: !next,
    cost: TRAINING_COSTS[permit] || 2500,
    minutes: TRAINING_MINUTES,
    permitLabel: PERMIT_LABELS[permit],
    nextLabel: next ? PERMIT_LABELS[next] : ''
  };
}

export function restQuote(driver) {
  const fatigue = clamp(Number(driver && driver.fatigue) || 0, 0, 100);
  const minutes = Math.max(60, Math.min(REST_MAX_MINUTES, Math.round(60 + fatigue * 1.2)));
  return { minutes, fatigue };
}

/* Retourne le véhicule confié (tracteur ou véhicule rigide) et sa remorque. */
export function driverEnsemble(driver) {
  if (!driver) return { tractor: null, vehicle: null, trailer: null, complete: false, solo: false };
  const vehicle = (S.fleet || []).find(item => item.id === driver.tractorId) || null;
  const trailer = (S.trailers || []).find(item => item.id === driver.trailerId) || null;
  const solo = !!(vehicle && vehicle.family !== 'tracteur');
  return {
    tractor: vehicle,
    vehicle,
    trailer,
    solo,
    complete: !!(vehicle && (solo || trailer))
  };
}

export function tractorInUse(tractorId, exceptDriverId = null) {
  return (S.drivers || []).some(driver =>
    driver.id !== exceptDriverId && driver.tractorId === tractorId
  );
}

export function trailerInUse(trailerId, exceptDriverId = null) {
  return (S.drivers || []).some(driver =>
    driver.id !== exceptDriverId && driver.trailerId === trailerId
  );
}

/* Tous les véhicules libres : tracteurs et véhicules rigides.
   includeActive permet de les afficher dans les listes de choix (grisés). */
export function freeVehicles(driverId = null, includeActive = false) {
  return (S.fleet || []).filter(vehicle =>
    (includeActive || vehicle.id !== S.activeVehicleId)
    && !tractorInUse(vehicle.id, driverId)
  );
}

export function freeTractors(driverId = null) {
  return freeVehicles(driverId).filter(vehicle => vehicle.family === 'tracteur');
}

export function freeTrailers(driverId = null) {
  return (S.trailers || []).filter(trailer =>
    trailer.id !== S.activeTrailerId && !trailerInUse(trailer.id, driverId)
  );
}

/* Confie un véhicule (et sa remorque si c'est un tracteur) à un chauffeur. */
export function assignEnsemble(driverId, vehicleId, trailerId) {
  const driver = (S.drivers || []).find(item => item.id === driverId);
  if (!driver) return false;
  const vehicle = (S.fleet || []).find(item => item.id === vehicleId);
  if (!vehicle) {
    toast('Choisissez un véhicule.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  const isTractor = vehicle.family === 'tracteur';
  const trailer = isTractor
    ? (S.trailers || []).find(item => item.id === trailerId) || null
    : null;
  const assigningActive = vehicle.id === S.activeVehicleId;

  if (driverCondition(driver) !== 'ready') {
    toast(`Ce chauffeur est ${driverCondition(driver) === 'resting' ? 'en repos' : 'en formation'}.`, {
      icon: 'clock', tone: 'amber'
    });
    return false;
  }
  if (vehicle.transfer || vehicle.status === 'transfer') {
    toast('Ce véhicule est en convoyage vers un site.', { icon: 'route', tone: 'amber' });
    return false;
  }
  if (missionForTruck(vehicle.id)) {
    toast('Ce véhicule est en mission. Terminez-la avant de le confier.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  if (tractorInUse(vehicle.id, driverId)) {
    toast('Ce véhicule est déjà confié à un chauffeur.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  if (isTractor && !trailer) {
    toast('Choisissez une remorque pour ce tracteur.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  if (trailer) {
    if (trailer.id === S.activeTrailerId && vehicle.id !== S.activeVehicleId) {
      toast('Cette remorque est attelée au véhicule actif.', { icon: 'alert-triangle', tone: 'amber' });
      return false;
    }
    if (trailerInUse(trailer.id, driverId)) {
      toast('Cette remorque est déjà confiée à un chauffeur.', { icon: 'alert-triangle', tone: 'amber' });
      return false;
    }
    if ((vehicle.city || '') !== (trailer.city || '')) {
      toast('Le tracteur et la remorque doivent être dans la même ville.', {
        icon: 'alert-triangle', tone: 'amber'
      });
      return false;
    }
  }
  if (!ensembleCompatible(driver, vehicle, trailer)) {
    toast(`Permis ${requiredPermit(vehicle, trailer)} requis pour ce véhicule.`, {
      icon: 'alert-triangle', tone: 'red'
    });
    return false;
  }

  driver.tractorId = vehicle.id;
  driver.trailerId = trailer ? trailer.id : null;
  driver.status = 'assigned';
  vehicle.status = 'idle';
  if (trailer) trailer.status = 'idle';
  if (assigningActive && trailer && trailer.id === S.activeTrailerId) {
    S.activeTrailerId = null;
  }

  /* Le véhicule actif reste sélectionné : c'est un point de vue de gestion,
     pas un camion conduit par le joueur. */
  S.offers = (S.offers || []).filter(offer => offer.truckId !== vehicle.id);
  generateOffersForTruck(vehicle);

  const label = trailer
    ? `${vehicle.brand} ${vehicle.model} + ${trailer.brand} ${trailer.model}`
    : `${vehicle.brand} ${vehicle.model}`;
  notify(
    'Véhicule confié',
    `${driver.name} prend le ${label}.`,
    'fleet'
  );
  toast(`${driver.name} conduit ${trailer ? "l'ensemble" : 'le véhicule'}.`, { icon: 'check', tone: 'green' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function unassignEnsemble(driverId) {
  const driver = (S.drivers || []).find(item => item.id === driverId);
  if (!driver) return false;
  if ((S.missions || []).some(mission => mission.driverId === driverId)) {
    toast('Ce chauffeur est en mission. Terminez-la avant de retirer le véhicule.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  const truck = (S.fleet || []).find(vehicle => vehicle.id === driver.tractorId);
  driver.tractorId = null;
  driver.trailerId = null;
  driver.status = idleStatus(driver);
  if (truck) generateOffersForTruck(truck);
  toast(`${driver.name} rend son véhicule.`, { icon: 'check', tone: 'blue' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

/* Salaires versés chaque jour de jeu. Aucune tournée automatique :
   les chauffeurs ne conduisent que les contrats choisis par le joueur. */
export function tickDriverPayroll() {
  if (!S.started || !(S.drivers || []).length) return;
  let guard = 0;
  while (S.gameMinutes - (Number(S.driverPayrollAt) || 0) >= MINUTES_PER_DAY && guard < 30) {
    guard += 1;
    const total = S.drivers.reduce((sum, driver) => sum + (Number(driver.salary) || 0), 0);
    if (total > 0) addTransaction('Salaires chauffeurs', -total, { icon: 'users' });
    const day = Math.floor(S.gameMinutes / MINUTES_PER_DAY);
    S.drivers.forEach(driver => {
      const { vehicle } = driverEnsemble(driver);
      if (!vehicle) {
        driver.tractorId = null;
        driver.trailerId = null;
      }
      const busy = vehicle && missionForTruck(vehicle.id);
      if (!busy) {
        driver.fatigue = Math.max(0, (Number(driver.fatigue) || 0) - 10);
        driver.mood = Math.max(0, Math.min(100, (Number(driver.mood) || 70) + (driver.fatigue < 30 ? 3 : -2)));
      }
      if (!Array.isArray(driver.salaryHistory)) driver.salaryHistory = [];
      const paid = Number(driver.salary) || 0;
      driver.salaryHistory.push({ day, amount: paid, paidAt: Date.now() });
      driver.salaryPaidTotal = (Number(driver.salaryPaidTotal) || 0) + paid;
      if (driver.salaryHistory.length > 40) driver.salaryHistory.splice(0, driver.salaryHistory.length - 40);
    });
    S.driverPayrollAt = (Number(S.driverPayrollAt) || 0) + MINUTES_PER_DAY;
  }
}

/* État réel d'un chauffeur : repos, formation ou disponible. */
export function driverCondition(driver) {
  if (!driver) return 'none';
  if (Number(driver.restUntil) > S.gameMinutes) return 'resting';
  if (Number(driver.trainingUntil) > S.gameMinutes) return 'training';
  return 'ready';
}

/* Statut logique d'un chauffeur libre : repos, formation, assigné ou disponible. */
function idleStatus(driver) {
  if (Number(driver.restUntil) > S.gameMinutes) return 'resting';
  if (Number(driver.trainingUntil) > S.gameMinutes) return 'training';
  return driver.tractorId ? 'assigned' : 'available';
}

/* Repos volontaire : durée proportionnelle à la fatigue (1 h à 3 h). */
export function restDriver(driverId) {
  const driver = (S.drivers || []).find(item => item.id === driverId);
  if (!driver) return false;
  if ((S.missions || []).some(mission => mission.driverId === driverId)) {
    toast('Ce chauffeur est en mission.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  if (driverCondition(driver) !== 'ready') {
    toast('Ce chauffeur est déjà indisponible.', { icon: 'clock', tone: 'amber' });
    return false;
  }
  const quote = restQuote(driver);
  driver.restUntil = S.gameMinutes + quote.minutes;
  driver.restMinutes = quote.minutes;
  driver.status = 'resting';
  toast(`${driver.name} se repose ${formatRestMinutes(quote.minutes)}.`, { icon: 'bed-double', tone: 'blue' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

function formatRestMinutes(minutes) {
  const value = Math.max(1, Math.round(Number(minutes) || 0));
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  if (!hours) return `${value} min`;
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
}

/* Formation payante : +5 de conduite et un grade de permis en plus. */
export function trainDriver(driverId) {
  const driver = (S.drivers || []).find(item => item.id === driverId);
  if (!driver) return false;
  if ((S.missions || []).some(mission => mission.driverId === driverId)) {
    toast('Ce chauffeur est en mission.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  if (driverCondition(driver) !== 'ready') {
    toast('Ce chauffeur est déjà indisponible.', { icon: 'clock', tone: 'amber' });
    return false;
  }
  const quote = trainingQuote(driver);
  if (S.money < quote.cost) {
    toast(`Il manque ${(quote.cost - S.money).toLocaleString('fr-FR')} € pour la formation.`, {
      icon: 'alert-triangle', tone: 'red'
    });
    return false;
  }
  addTransaction(`Formation · ${driver.name}`, -quote.cost, { icon: 'graduation-cap' });
  driver.trainingUntil = S.gameMinutes + quote.minutes;
  driver.trainingMinutes = quote.minutes;
  driver.trainingTarget = quote.next;
  driver.trainingCost = quote.cost;
  driver.status = 'training';
  toast(`${driver.name} part en formation ${formatRestMinutes(quote.minutes)}${quote.next ? ` · permis ${quote.permit} → ${quote.next}` : ''}.`, {
    icon: 'graduation-cap', tone: 'blue'
  });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

/* Applique la fin des repos et formations. */
export function tickDriverCondition() {
  let changed = false;
  for (const driver of S.drivers || []) {
    if (Number(driver.restUntil) && S.gameMinutes >= Number(driver.restUntil)) {
      driver.restUntil = 0;
      driver.restMinutes = 0;
      driver.fatigue = 0;
      driver.mood = Math.min(100, (Number(driver.mood) || 70) + 15);
      driver.status = idleStatus(driver);
      notify('Chauffeur reposé', `${driver.name} reprend le service.`, 'fleet');
      changed = true;
    }
    if (Number(driver.trainingUntil) && S.gameMinutes >= Number(driver.trainingUntil)) {
      const previousPermit = driverPermit(driver);
      const next = nextPermit(previousPermit);
      driver.trainingUntil = 0;
      driver.skill = Math.min(100, (Number(driver.skill) || 50) + 5);
      driver.trainingLevel = (Number(driver.trainingLevel) || 0) + 1;
      driver.mood = Math.min(100, (Number(driver.mood) || 70) + 6);
      if (next) driver.permit = next;
      driver.trainingTarget = 0;
      driver.trainingCost = 0;
      driver.trainingMinutes = 0;
      driver.status = idleStatus(driver);
      notify(
        'Formation terminée',
        next
          ? `${driver.name} gagne 5 points de conduite et passe du permis ${previousPermit} au permis ${next} (${PERMIT_LABELS[next]}).`
          : `${driver.name} gagne 5 points de conduite. Permis ${previousPermit} déjà au maximum.`,
        'fleet'
      );
      changed = true;
    }
  }
  return changed;
}
