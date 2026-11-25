/* ============================================================
   Finances : trésorerie, opérations, coûts d'une mission.
   Seul ce module modifie S.money.
   ============================================================ */

import { S } from './store.js';
import { ECONOMY, TRUCK_MODEL } from './data.js';
import { fuelIndex } from './market.js';
import { uid } from './utils.js';

export function addTransaction(label, amount, options = {}) {
  const value = Math.round(Number(amount) || 0);
  if (value === 0) return null;

  S.money += value;
  if (value > 0) S.totals.revenue += value;
  else S.totals.cost += -value;

  const tx = {
    id: uid('tx'),
    label,
    amount: value,
    at: S.gameMinutes,
    icon: options.icon || (value > 0 ? 'arrow-down-left' : 'arrow-up-right'),
    kind: value > 0 ? 'revenue' : 'cost'
  };
  S.transactions.unshift(tx);
  if (S.transactions.length > 80) S.transactions.length = 80;
  return tx;
}

/* Crédit issu d'un achat boutique en argent réel. Il augmente la
   trésorerie mais pas les revenus d'exploitation : l'impôt sur le revenu
   ne doit pas taxer un achat boutique. */
export function grantShopCash(amount, label = 'Achat boutique') {
  const value = Math.round(Number(amount) || 0);
  if (value <= 0) return 0;
  S.money += value;
  const tx = {
    id: uid('tx'),
    label,
    amount: value,
    at: S.gameMinutes,
    icon: 'wallet',
    kind: 'shop'
  };
  S.transactions.unshift(tx);
  if (S.transactions.length > 80) S.transactions.length = 80;
  if (typeof S.onChange === 'function') S.onChange();
  return value;
}

/* Argent reçu hors exploitation (objectifs, bonus) : il augmente la
   trésorerie sans gonfler le chiffre d'affaires ni l'impôt. */
export function grantBonusCash(amount, label = 'Bonus') {
  const value = Math.round(Number(amount) || 0);
  if (value <= 0) return 0;
  S.money += value;
  const tx = {
    id: uid('tx'),
    label,
    amount: value,
    at: S.gameMinutes,
    icon: 'award',
    kind: 'bonus'
  };
  S.transactions.unshift(tx);
  if (S.transactions.length > 80) S.transactions.length = 80;
  if (typeof S.onChange === 'function') S.onChange();
  return value;
}

export function estimateMissionCost(offer, selectedVehicle = null, includeDriver = true) {
  const distance = Number(offer.distanceKm) || 0;
  const vehicle = selectedVehicle || S.truck || TRUCK_MODEL;
  const lPer100 = vehicle.lPer100 || TRUCK_MODEL.lPer100;
  const baseEnergyPrice = vehicle.energyPrice || ECONOMY.fuelPrice;
  const energyPrice = vehicle.energy === 'electric' ? baseEnergyPrice : baseEnergyPrice * fuelIndex();
  const liters = (distance * lPer100) / 100;
  return {
    fuel: liters * energyPrice,
    tolls: distance * ECONOMY.tollPerKm,
    ferry: Number(offer && offer.ferry && offer.ferry.cost) || 0,
    driver: includeDriver ? distance * ECONOMY.driverPerKm : 0,
    liters
  };
}

export function maintenanceCost(vehicle) {
  const base = 180 + (Number(vehicle && vehicle.price) || 0) * 0.008;
  const wearPart = (Number(vehicle && vehicle.wear) || 0) * 6;
  return Math.max(120, Math.round((base + wearPart) / 10) * 10);
}

export function missionNet(offer, vehicle = null, includeDriver = null) {
  const withDriver = includeDriver == null ? !!offer.driverId : !!includeDriver;
  const costs = estimateMissionCost(offer, vehicle, withDriver);
  return {
    ...costs,
    revenue: offer.price,
    net: offer.price - costs.fuel - costs.tolls - costs.ferry - costs.driver
  };
}

export function totalBalance() {
  return S.totals.revenue - S.totals.cost;
}
