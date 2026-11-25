/* ============================================================
   Progression hors ligne.
   Le joueur ferme le jeu : les camions continuent leur mission,
   les chauffeurs roulent, les livraisons se terminent et les
   systèmes quotidien / marché / paie avancent aussi.
   La simulation est faite par tranches de 15 minutes pour rester
   fidèle aux arrêts, aux pleins et aux arrivées.
   ============================================================ */

import { S } from './store.js';
import { MINUTES_PER_DAY } from './clock.js';
import { ensureRequests, tickMissions } from './missions.js';
import { advanceMarket } from './market.js';
import { tickLoan } from './bank.js';
import { tickIncomeTax } from './tax.js';
import {
  tickDriverCondition, tickDriverContracts, tickDriverPayroll, updateCandidates
} from './drivers.js';
import { tickDriverFuel, tickFleetMaintenance, tickTransfers } from './fleet.js';

const STEP_MINUTES = 15;

function computeReport(knownHistory, before) {
  const completed = (S.history || []).filter(record => !knownHistory.has(record.id));
  return {
    minutes: Math.max(0, S.gameMinutes - before.gameMinutes),
    deliveries: completed.length,
    net: completed.reduce((sum, record) => sum + (Number(record.net) || 0), 0),
    coins: (Number(S.coins) || 0) - before.coins,
    moneyDelta: (Number(S.money) || 0) - before.money,
    missionsBefore: before.missions,
    missionsAfter: (S.missions || []).length,
    movingTrucks: (S.fleet || []).filter(truck => truck.status === 'driving' || truck.status === 'loading').length
  };
}

/* Simule `minutes` de jeu. Renvoie un résumé ou null si rien à faire. */
export function simulateOffline(minutes) {
  if (!S.started) return null;
  const total = Math.min(
    7 * MINUTES_PER_DAY,
    Math.max(0, Number(minutes) || 0)
  );
  if (total < 1) return null;

  const knownHistory = new Set((S.history || []).map(record => record.id));
  const before = {
    gameMinutes: S.gameMinutes,
    coins: Number(S.coins) || 0,
    money: Number(S.money) || 0,
    missions: (S.missions || []).length
  };
  const target = S.gameMinutes + total;
  let steps = 0;

  while (S.gameMinutes < target - 0.001 && steps < 2000) {
    S.gameMinutes = Math.min(target, S.gameMinutes + STEP_MINUTES);
    tickMissions(true);
    tickLoan();
    tickIncomeTax();
    advanceMarket();
    tickDriverContracts();
    tickDriverPayroll();
    tickDriverCondition();
    tickFleetMaintenance();
    tickTransfers();
    tickDriverFuel();
    steps += 1;
  }

  /* Les offres ne servent à rien pendant l'absence : on les rafraîchit
     une seule fois au retour, quand le joueur peut enfin les consulter. */
  ensureRequests();
  updateCandidates();

  return { ...computeReport(knownHistory, before), steps };
}
