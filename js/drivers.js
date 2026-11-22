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
    truckId: null,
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

export function assignDriver(id, truckId) {
  const driver = (S.drivers || []).find(item => item.id === id);
  if (!driver) return false;
  if (!truckId) {
    driver.truckId = null;
    if (typeof S.onChange === 'function') S.onChange();
    return true;
  }
  if (S.activeVehicleId === truckId) {
    toast('Ce véhicule est conduit par vous.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  /* Un camion ne peut avoir qu'un chauffeur. */
  (S.drivers || []).forEach(other => { if (other.id !== id && other.truckId === truckId) other.truckId = null; });
  driver.truckId = truckId;
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

/* Salaires versés chaque jour de jeu. Les chauffeurs affectés à un camion
   effectuent une tournée simulée qui rapporte du fret. */
export function tickDriverPayroll() {
  if (!S.started || !(S.drivers || []).length) return;
  let guard = 0;
  while (S.gameMinutes - (Number(S.driverPayrollAt) || 0) >= MINUTES_PER_DAY && guard < 30) {
    guard += 1;
    const total = S.drivers.reduce((sum, driver) => sum + (Number(driver.salary) || 0), 0);
    if (total > 0) addTransaction('Salaires chauffeurs', -total, { icon: 'users' });
    S.drivers.forEach(driver => {
      if (!driver.truckId) return;
      const truck = (S.fleet || []).find(vehicle => vehicle.id === driver.truckId);
      if (!truck) { driver.truckId = null; return; }
      const tonnes = (Number(truck.payloadKg) || 0) / 1000;
      const gross = Math.round(220 + tonnes * 48 + Math.random() * 140);
      const net = Math.round(gross * 0.55);
      addTransaction(`Tournée · ${driver.name}`, net, { icon: 'package' });
    });
    S.driverPayrollAt = (Number(S.driverPayrollAt) || 0) + MINUTES_PER_DAY;
  }
}
