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

export function requiredPermit(tractor, trailer) {
  if (!tractor || !trailer) return 'A';
  return permitFromLevel(Math.max(classLevel(tractor.class), classLevel(trailer.class)));
}

export function ensembleCompatible(driver, tractor, trailer) {
  if (!driver || !tractor || !trailer) return false;
  return classLevel(driverPermit(driver)) >= classLevel(requiredPermit(tractor, trailer));
}

export function driverEnsemble(driver) {
  if (!driver) return { tractor: null, trailer: null, complete: false };
  const tractor = (S.fleet || []).find(vehicle => vehicle.id === driver.tractorId) || null;
  const trailer = (S.trailers || []).find(item => item.id === driver.trailerId) || null;
  return { tractor, trailer, complete: !!(tractor && trailer) };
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

export function freeTractors(driverId = null) {
  return (S.fleet || []).filter(vehicle =>
    vehicle.family === 'tracteur'
    && vehicle.id !== S.activeVehicleId
    && !tractorInUse(vehicle.id, driverId)
  );
}

export function freeTrailers(driverId = null) {
  return (S.trailers || []).filter(trailer =>
    trailer.id !== S.activeTrailerId && !trailerInUse(trailer.id, driverId)
  );
}

/* Confie un ensemble complet (tracteur + remorque) à un chauffeur. */
export function assignEnsemble(driverId, tractorId, trailerId) {
  const driver = (S.drivers || []).find(item => item.id === driverId);
  if (!driver) return false;
  const tractor = (S.fleet || []).find(vehicle => vehicle.id === tractorId);
  const trailer = (S.trailers || []).find(item => item.id === trailerId);
  if (!tractor || tractor.family !== 'tracteur') {
    toast('Choisissez un tracteur routier.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  if (!trailer) {
    toast('Choisissez une remorque.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  if (tractor.id === S.activeVehicleId) {
    toast('Ce tracteur est conduit par vous.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  if (trailer.id === S.activeTrailerId) {
    toast('Cette remorque est attelée à votre véhicule.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  if (tractorInUse(tractor.id, driverId) || trailerInUse(trailer.id, driverId)) {
    toast('Ce tracteur ou cette remorque est déjà confié à un chauffeur.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  if ((tractor.city || '') !== (trailer.city || '')) {
    toast('Le tracteur et la remorque doivent être dans la même ville.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  if (!ensembleCompatible(driver, tractor, trailer)) {
    toast(`Permis ${requiredPermit(tractor, trailer)} requis pour cet ensemble.`, {
      icon: 'alert-triangle', tone: 'red'
    });
    return false;
  }

  driver.tractorId = tractor.id;
  driver.trailerId = trailer.id;
  driver.status = 'assigned';
  tractor.status = 'idle';
  trailer.status = 'idle';
  notify(
    'Ensemble confié',
    `${driver.name} prend le ${tractor.brand} ${tractor.model} avec la remorque ${trailer.brand} ${trailer.model}.`,
    'fleet'
  );
  toast(`${driver.name} conduit l'ensemble.`, { icon: 'check', tone: 'green' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function unassignEnsemble(driverId) {
  const driver = (S.drivers || []).find(item => item.id === driverId);
  if (!driver) return false;
  driver.tractorId = null;
  driver.trailerId = null;
  driver.status = 'available';
  toast(`${driver.name} rend son ensemble.`, { icon: 'check', tone: 'blue' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function ensembleTourNet(tractor, trailer, distance) {
  if (!tractor || !trailer) return 0;
  const tonnes = (Number(trailer.payloadKg) || 0) / 1000;
  return Math.max(0, Math.round(distance * (0.55 + tonnes * 0.085)));
}

/* Estimation affichée dans la fiche chauffeur (tournée moyenne). */
export function tourEstimate(driver) {
  const { tractor, trailer, complete } = driverEnsemble(driver);
  if (!complete) return null;
  const distance = 220;
  return {
    distance,
    net: ensembleTourNet(tractor, trailer, distance)
  };
}

/* Salaires versés chaque jour de jeu. Seuls les ensembles complets
   (tracteur + remorque) effectuent une tournée et rapportent du fret. */
export function tickDriverPayroll() {
  if (!S.started || !(S.drivers || []).length) return;
  let guard = 0;
  while (S.gameMinutes - (Number(S.driverPayrollAt) || 0) >= MINUTES_PER_DAY && guard < 30) {
    guard += 1;
    const total = S.drivers.reduce((sum, driver) => sum + (Number(driver.salary) || 0), 0);
    if (total > 0) addTransaction('Salaires chauffeurs', -total, { icon: 'users' });

    S.drivers.forEach(driver => {
      const { tractor, trailer, complete } = driverEnsemble(driver);
      if (!complete) {
        if (driver.tractorId && !tractor) driver.tractorId = null;
        if (driver.trailerId && !trailer) driver.trailerId = null;
        return;
      }
      const distance = Math.round(150 + Math.random() * 280);
      const net = ensembleTourNet(tractor, trailer, distance);
      if (net > 0) addTransaction(`Tournée · ${driver.name}`, net, { icon: 'package' });
      const wear = (distance / 1000) * (ECONOMY.wearPer1000Km || 0.02);
      tractor.odoKm = (Number(tractor.odoKm) || 0) + distance;
      tractor.wear = Math.min(100, (Number(tractor.wear) || 0) + wear);
      trailer.odoKm = (Number(trailer.odoKm) || 0) + distance;
      trailer.wear = Math.min(100, (Number(trailer.wear) || 0) + wear);
    });

    S.driverPayrollAt = (Number(S.driverPayrollAt) || 0) + MINUTES_PER_DAY;
  }
}
