/* ============================================================
   Chauffeurs : candidatures, embauche, affectation et salaires.
   Même principe qu'Euro Coach Manager :
   - des candidatures arrivent dans le Mail et expirent ;
   - on recrute ou on refuse depuis la fiche du candidat ;
   - les chauffeurs coûtent un salaire par jour de jeu.
   ============================================================ */

import { S } from './store.js';
import { addTransaction } from './finance.js';
import { notify, toast } from './feedback.js';
import { MINUTES_PER_DAY } from './clock.js';
import { ECONOMY } from './data.js';
import { generateOffers } from './missions.js';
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
  if (force || !S.candidates.length) {
    S.candidates = Array.from({ length: force ? 8 : 5 }, () => makeCandidate());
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

  let arrived = false;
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
    status: 'available'
  });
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
  toast(`Candidature de ${candidate.name} refusée.`, { icon: 'user-x', tone: 'amber' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function fireDriver(id) {
  const driver = (S.drivers || []).find(item => item.id === id);
  if (!driver) return false;
  S.drivers = S.drivers.filter(item => item.id !== id);
  toast(`${driver.name} quitte l’entreprise.`, { icon: 'user-x', tone: 'red' });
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

  if (assigningActive && S.mission) {
    toast('Terminez la mission en cours avant de confier votre véhicule actif.', {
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
    if (trailer.id === S.activeTrailerId) {
      toast('Cette remorque est attelée à votre véhicule.', { icon: 'alert-triangle', tone: 'amber' });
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

  /* Si le joueur confie son véhicule actif, il bascule sur un autre véhicule. */
  let replacement = null;
  if (assigningActive) {
    replacement = (S.fleet || []).find(item =>
      item.id !== vehicle.id && !tractorInUse(item.id, driverId)
    ) || null;
    S.activeVehicleId = replacement ? replacement.id : null;
    S.truck = replacement || null;
    S.activeTrailerId = null;
    S.offers = [];
    if (replacement) generateOffers(replacement.city);
  }

  const label = trailer
    ? `${vehicle.brand} ${vehicle.model} + ${trailer.brand} ${trailer.model}`
    : `${vehicle.brand} ${vehicle.model}`;
  notify(
    'Véhicule confié',
    `${driver.name} prend le ${label}.`,
    'fleet'
  );
  toast(
    `${driver.name} conduit ${trailer ? "l'ensemble" : 'le véhicule'}.${assigningActive
      ? (replacement ? ` Votre véhicule actif devient ${replacement.brand} ${replacement.model}.` : ' Vous n’avez plus de véhicule actif.')
      : ''}`,
    { icon: 'check', tone: 'green' }
  );
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function unassignEnsemble(driverId) {
  const driver = (S.drivers || []).find(item => item.id === driverId);
  if (!driver) return false;
  driver.tractorId = null;
  driver.trailerId = null;
  driver.status = 'available';
  toast(`${driver.name} rend son véhicule.`, { icon: 'check', tone: 'blue' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

/* Capacité utilisée : remorque si présente, sinon le véhicule rigide. */
export function ensembleTourNet(vehicle, trailer, distance) {
  if (!vehicle) return 0;
  const capacity = trailer ? trailer.payloadKg : vehicle.payloadKg;
  const tonnes = (Number(capacity) || 0) / 1000;
  return Math.max(0, Math.round(distance * (0.55 + tonnes * 0.085)));
}

/* Estimation affichée dans la fiche chauffeur (tournée moyenne). */
export function tourEstimate(driver) {
  const { vehicle, trailer, complete } = driverEnsemble(driver);
  if (!complete) return null;
  const distance = 220;
  return {
    distance,
    net: ensembleTourNet(vehicle, trailer, distance)
  };
}

/* Salaires versés chaque jour de jeu. Seuls les chauffeurs avec un véhicule
   (rigide seul, ou tracteur + remorque) effectuent une tournée. */
export function tickDriverPayroll() {
  if (!S.started || !(S.drivers || []).length) return;
  let guard = 0;
  while (S.gameMinutes - (Number(S.driverPayrollAt) || 0) >= MINUTES_PER_DAY && guard < 30) {
    guard += 1;
    const total = S.drivers.reduce((sum, driver) => sum + (Number(driver.salary) || 0), 0);
    if (total > 0) addTransaction('Salaires chauffeurs', -total, { icon: 'users' });

    S.drivers.forEach(driver => {
      const { vehicle, trailer, complete } = driverEnsemble(driver);
      if (!vehicle) {
        driver.tractorId = null;
        driver.trailerId = null;
        return;
      }
      if (!complete) {
        if (trailer === null && vehicle.family === 'tracteur') driver.trailerId = null;
        return;
      }
      const distance = Math.round(150 + Math.random() * 280);
      const net = ensembleTourNet(vehicle, trailer, distance);
      if (net > 0) addTransaction(`Tournée · ${driver.name}`, net, { icon: 'package' });
      const wear = (distance / 1000) * (ECONOMY.wearPer1000Km || 0.02);
      vehicle.odoKm = (Number(vehicle.odoKm) || 0) + distance;
      vehicle.wear = Math.min(100, (Number(vehicle.wear) || 0) + wear);
      if (trailer) {
        trailer.odoKm = (Number(trailer.odoKm) || 0) + distance;
        trailer.wear = Math.min(100, (Number(trailer.wear) || 0) + wear);
      }
    });

    S.driverPayrollAt = (Number(S.driverPayrollAt) || 0) + MINUTES_PER_DAY;
  }
}
