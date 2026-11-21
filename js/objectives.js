/* ============================================================
   Objectifs : défis calculés à partir de la progression réelle.
   Aucun état à sauvegarder : tout se déduit de la partie.
   ============================================================ */

import { S } from './store.js';
import { formatKm, formatMoney, clamp } from './utils.js';

function deliveredCities() {
  const names = new Set();
  (S.history || []).forEach(entry => { if (entry.toName) names.add(entry.toName); });
  if (S.truck && S.truck.city) names.add(S.truck.city);
  return names.size;
}

function profit() {
  return (S.totals.revenue || 0) - (S.totals.cost || 0);
}

function shown(value, unit) {
  if (unit === 'money') return formatMoney(value);
  if (unit === 'km') return formatKm(value);
  return `${Math.round(value)}`;
}

export function objectives() {
  const totals = S.totals || {};
  const fleetSize = Array.isArray(S.fleet) ? S.fleet.length : 0;
  const list = [
    { id: 'first', section: 'Transport', icon: 'package', tone: 'emerald', label: 'Première livraison', desc: 'Livrez votre premier chargement.', goal: 1, value: totals.missions || 0, unit: 'count' },
    { id: 'deliveries10', section: 'Transport', icon: 'truck', tone: 'emerald', label: 'Routier confirmé', desc: 'Effectuez 10 livraisons.', goal: 10, value: totals.missions || 0, unit: 'count' },
    { id: 'deliveries50', section: 'Transport', icon: 'badge-check', tone: 'emerald', label: 'Transporteur établi', desc: 'Effectuez 50 livraisons.', goal: 50, value: totals.missions || 0, unit: 'count' },
    { id: 'km500', section: 'Transport', icon: 'route', tone: 'sky', label: 'Premiers kilomètres', desc: 'Parcourez 500 km.', goal: 500, value: totals.km || 0, unit: 'km' },
    { id: 'km5000', section: 'Transport', icon: 'milestone', tone: 'sky', label: 'Grande route', desc: 'Parcourez 5 000 km.', goal: 5000, value: totals.km || 0, unit: 'km' },
    { id: 'cities5', section: 'Transport', icon: 'map-pin', tone: 'sky', label: 'Tour du continent', desc: 'Livrez dans 5 villes différentes.', goal: 5, value: deliveredCities(), unit: 'count' },
    { id: 'cities15', section: 'Transport', icon: 'globe-2', tone: 'sky', label: 'Réseau national', desc: 'Livrez dans 15 villes différentes.', goal: 15, value: deliveredCities(), unit: 'count' },
    { id: 'revenue25k', section: 'Finance', icon: 'banknote', tone: 'amber', label: 'Chiffre d’affaires', desc: 'Encaissez 25 000 € de fret.', goal: 25000, value: totals.revenue || 0, unit: 'money' },
    { id: 'revenue150k', section: 'Finance', icon: 'wallet', tone: 'amber', label: 'Entreprise rentable', desc: 'Encaissez 150 000 € de fret.', goal: 150000, value: totals.revenue || 0, unit: 'money' },
    { id: 'profit10k', section: 'Finance', icon: 'trending-up', tone: 'amber', label: 'Premier bénéfice', desc: 'Dégagez 10 000 € de bénéfice net.', goal: 10000, value: Math.max(0, profit()), unit: 'money' },
    { id: 'fleet2', section: 'Flotte', icon: 'truck', tone: 'indigo', label: 'Deux véhicules', desc: 'Possédez 2 véhicules.', goal: 2, value: fleetSize, unit: 'count' },
    { id: 'fleet5', section: 'Flotte', icon: 'warehouse', tone: 'indigo', label: 'Petite flotte', desc: 'Possédez 5 véhicules.', goal: 5, value: fleetSize, unit: 'count' }
  ];
  return list.map(item => {
    const ratio = item.goal > 0 ? clamp((Number(item.value) || 0) / item.goal, 0, 1) : 0;
    return {
      ...item,
      percent: Math.round(ratio * 100),
      done: (Number(item.value) || 0) >= item.goal,
      valueLabel: shown(item.value, item.unit),
      goalLabel: shown(item.goal, item.unit)
    };
  });
}

export function objectivesSummary() {
  const list = objectives();
  const done = list.filter(item => item.done).length;
  const next = list.find(item => !item.done) || null;
  return {
    done,
    total: list.length,
    percent: list.length ? Math.round((done / list.length) * 100) : 0,
    next
  };
}
