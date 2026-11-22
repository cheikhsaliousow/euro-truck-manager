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
import { MINUTES_PER_DAY } from './clock.js';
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
    salary: candidate.salary,
    hiredAt: S.gameMinutes,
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
    `${candidate.name} rejoint votre entreprise (${candidate.experience} ans d’expérience, ${candidate.salary} €/jour).`,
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

/* ─────────────── Permis et ensembles ─────────────── */

const CLASS_LEVEL = { A: 4, B: 3, C: 2, D: 1 };

export function classLevel(value) {
  return CLASS_LEVEL[String(value || 'D').toUpperCase()] || 1;
}

export function permitFromLevel(level) {
  return ['D', 'C', 'B', 'A'][Math.max(1, Math.min(4, level)) - 1];
}

/* Permis déduit de l'expérience, comme dans Euro Coach. */
export function driverPermit(driver) {
  const years = Number(driver && driver.experience) || 0;
  if (years >= 15) return 'A';
  if (years >= 10) return 'B';
  if (years >= 5) return 'C';
  return 'D';
}

/* La remorque n'a pas de catégorie de permis : seul le véhicule tracteur
   (ou le véhicule rigide) détermine la classe requise. */
export function requiredPermit(vehicle, trailer) {
  if (!vehicle) return 'A';
  return permitFromLevel(classLevel(vehicle.class));
}

export function ensembleCompatible(driver, vehicle, trailer) {
  if (!driver || !vehicle) return false;
  return classLevel(driverPermit(driver)) >= classLevel(requiredPermit(vehicle, trailer));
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

/* Repos volontaire : 8 h d'indisponibilité, puis fatigue remise à zéro. */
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
  driver.restUntil = S.gameMinutes + 480;
  driver.status = 'resting';
  toast(`${driver.name} part se reposer 8 heures.`, { icon: 'bed-double', tone: 'blue' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

/* Formation payante : +5 de conduite, mais 4 heures d’indisponibilité. */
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
  const cost = 2500;
  if (S.money < cost) {
    toast(`Il manque ${(cost - S.money).toLocaleString('fr-FR')} € pour la formation.`, {
      icon: 'alert-triangle', tone: 'red'
    });
    return false;
  }
  addTransaction(`Formation · ${driver.name}`, -cost, { icon: 'graduation-cap' });
  driver.trainingUntil = S.gameMinutes + 240;
  driver.status = 'training';
  toast(`${driver.name} part en formation 4 heures.`, { icon: 'graduation-cap', tone: 'blue' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

/* Applique la fin des repos et formations. */
export function tickDriverCondition() {
  let changed = false;
  for (const driver of S.drivers || []) {
    if (Number(driver.restUntil) && S.gameMinutes >= Number(driver.restUntil)) {
      driver.restUntil = 0;
      driver.fatigue = 0;
      driver.mood = Math.min(100, (Number(driver.mood) || 70) + 15);
      driver.status = idleStatus(driver);
      notify('Chauffeur reposé', `${driver.name} reprend le service.`, 'fleet');
      changed = true;
    }
    if (Number(driver.trainingUntil) && S.gameMinutes >= Number(driver.trainingUntil)) {
      driver.trainingUntil = 0;
      driver.skill = Math.min(100, (Number(driver.skill) || 50) + 5);
      driver.trainingLevel = (Number(driver.trainingLevel) || 0) + 1;
      driver.mood = Math.min(100, (Number(driver.mood) || 70) + 6);
      driver.status = idleStatus(driver);
      notify('Formation terminée', `${driver.name} gagne 5 points de conduite.`, 'fleet');
      changed = true;
    }
  }
  return changed;
}
