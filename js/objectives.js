/* ============================================================
   Objectifs : défis calculés à partir de la progression réelle.
   Les récompenses sont réclamées une seule fois depuis la page
   Objectifs. L'argent bonus ne gonfle ni le chiffre d'affaires ni
   l'impôt : il s'ajoute directement à la trésorerie.
   ============================================================ */

import { S } from './store.js';
import { VEHICLES } from './data.js';
import { formatKm, formatMoney, formatCoins, clamp } from './utils.js';
import { grantBonusCash } from './finance.js';
import { notify, toast } from './feedback.js';
import { careerState } from './career.js';
import { recordCoinDelta } from './anti-cheat.js';

function deliveredCities() {
  const names = new Set(Array.isArray(S.deliveredCities) ? S.deliveredCities : []);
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

function claimedMap() {
  const value = S.objectivesClaimed;
  if (Array.isArray(value)) return Object.fromEntries(value.map(id => [id, true]));
  return value && typeof value === 'object' ? value : {};
}

function careerValue(key) {
  return Math.max(0, Number(careerState()[key]) || 0);
}

function categoryCount(id) {
  const categories = careerState().categories || {};
  return Math.max(0, Number(categories[id]) || 0);
}

function classCount(id) {
  const classes = careerState().classes || {};
  return Math.max(0, Number(classes[id]) || 0);
}

function fleetFamilies() {
  const families = new Set();
  for (const vehicle of S.fleet || []) {
    if (vehicle.family && vehicle.family !== 'tracteur' && vehicle.family !== 'remorque') {
      families.add(vehicle.family);
    }
  }
  for (const trailer of S.trailers || []) {
    const type = String(trailer.type || '').toLowerCase();
    if (type.includes('frigor')) families.add('frigorifique');
    else if (type.includes('citerne')) families.add('citerne');
    else if (type.includes('bétaill') || type.includes('betail')) families.add('betaillere');
    else if (type.includes('benne')) families.add('benne');
  }
  return families;
}

function hasSpecialist(kind) {
  const fleet = S.fleet || [];
  const trailers = S.trailers || [];
  const hasTrailer = pattern => trailers.some(trailer => pattern.test(String(trailer.type || '').toLowerCase()));
  if (kind === 'frigorifique') {
    return fleet.some(vehicle => vehicle.family === 'frigorifique') || hasTrailer(/frigor/);
  }
  if (kind === 'benne') return fleet.some(vehicle => vehicle.family === 'benne') || hasTrailer(/benne/);
  if (kind === 'citerne') {
    return fleet.some(vehicle => vehicle.family === 'citerne') || hasTrailer(/citerne/);
  }
  if (kind === 'betaillere') {
    return fleet.some(vehicle => vehicle.family === 'betaillere') || hasTrailer(/bétaill|betail/);
  }
  return false;
}

function specialistFamilies() {
  return ['frigorifique', 'benne', 'citerne', 'betaillere'].filter(hasSpecialist).length;
}

function electricVehicles() {
  return [...(S.fleet || []), ...(S.trailers || [])]
    .filter(vehicle => vehicle && vehicle.energy === 'electric').length;
}

function loyalClients() {
  const clients = (S.company && S.company.clients) || {};
  return Object.values(clients).filter(client => Number(client && client.deliveries) >= 5).length;
}

function rewardVehicles(ids) {
  return (Array.isArray(ids) ? ids : [])
    .map(id => VEHICLES.find(vehicle => vehicle.id === id))
    .filter(Boolean)
    .map(vehicle => ({
      id: vehicle.id,
      label: `${vehicle.brand} ${vehicle.model}`,
      kind: vehicle.kind,
      family: vehicle.family
    }));
}

/* Récompenses calibrées sur l'économie réelle :
   - début : 400 à 2 500 €, moins qu'une journée de camionnette ;
   - milieu : 3 000 à 12 000 €, pour financer un fourgon, une remorque
     ou les premières agences ;
   - fin : 15 000 à 30 000 € et de vraies réserves de pièces, pour les
     paliers qui exigent plusieurs centaines de livraisons.
   Le parcours complet vaut environ 375 000 € et 329 pièces. */
export function objectives() {
  const totals = S.totals || {};
  const fleetSize = Array.isArray(S.fleet) ? S.fleet.length : 0;
  const driverCount = Array.isArray(S.drivers) ? S.drivers.length : 0;
  const zones = Array.isArray(S.company && S.company.zones) ? S.company.zones.length : 1;
  const hubs = Array.isArray(S.company && S.company.hubs) ? S.company.hubs.length : 1;
  const reputation = Number(S.company && S.company.reputation) || 50;
  const list = [
    /* ── Transport ── */
    { id: 'first', section: 'Transport', icon: 'package', tone: 'emerald', label: 'Première livraison', desc: 'Livrez votre premier chargement.', goal: 1, value: totals.missions || 0, unit: 'count', reward: { money: 750, coins: 1 } },
    { id: 'deliveries10', section: 'Transport', icon: 'truck', tone: 'emerald', label: 'Routier confirmé', desc: 'Effectuez 10 livraisons.', goal: 10, value: totals.missions || 0, unit: 'count', reward: { money: 1500, coins: 2 } },
    { id: 'deliveries25', section: 'Transport', icon: 'truck', tone: 'emerald', label: 'Tournées régulières', desc: 'Effectuez 25 livraisons.', goal: 25, value: totals.missions || 0, unit: 'count', reward: { money: 2500, coins: 3 } },
    { id: 'deliveries50', section: 'Transport', icon: 'badge-check', tone: 'emerald', label: 'Transporteur établi', desc: 'Effectuez 50 livraisons.', goal: 50, value: totals.missions || 0, unit: 'count', reward: { money: 5000, coins: 4 } },
    { id: 'deliveries100', section: 'Transport', icon: 'badge-check', tone: 'emerald', label: 'Centurion du fret', desc: 'Effectuez 100 livraisons.', goal: 100, value: totals.missions || 0, unit: 'count', reward: { money: 10000, coins: 7 } },
    { id: 'deliveries250', section: 'Transport', icon: 'truck', tone: 'emerald', label: 'Flotte en mouvement', desc: 'Effectuez 250 livraisons.', goal: 250, value: totals.missions || 0, unit: 'count', reward: { money: 20000, coins: 12 } },
    { id: 'km500', section: 'Transport', icon: 'route', tone: 'sky', label: 'Premiers kilomètres', desc: 'Parcourez 500 km.', goal: 500, value: totals.km || 0, unit: 'km', reward: { money: 400, coins: 1 } },
    { id: 'km5000', section: 'Transport', icon: 'milestone', tone: 'sky', label: 'Grande route', desc: 'Parcourez 5 000 km.', goal: 5000, value: totals.km || 0, unit: 'km', reward: { money: 1800, coins: 3 } },
    { id: 'km25000', section: 'Transport', icon: 'milestone', tone: 'sky', label: 'Route européenne', desc: 'Parcourez 25 000 km.', goal: 25000, value: totals.km || 0, unit: 'km', reward: { money: 6000, coins: 7 } },
    { id: 'km100000', section: 'Transport', icon: 'milestone', tone: 'sky', label: 'Route sans fin', desc: 'Parcourez 100 000 km.', goal: 100000, value: totals.km || 0, unit: 'km', reward: { money: 18000, coins: 15 } },
    { id: 'cities5', section: 'Transport', icon: 'map-pin', tone: 'sky', label: 'Tour du continent', desc: 'Livrez dans 5 villes différentes.', goal: 5, value: deliveredCities(), unit: 'count', reward: { money: 600, coins: 1 } },
    { id: 'cities15', section: 'Transport', icon: 'globe-2', tone: 'sky', label: 'Réseau national', desc: 'Livrez dans 15 villes différentes.', goal: 15, value: deliveredCities(), unit: 'count', reward: { money: 2500, coins: 3 } },
    { id: 'cities30', section: 'Transport', icon: 'map', tone: 'sky', label: 'Cartographie complète', desc: 'Livrez dans 30 villes différentes.', goal: 30, value: deliveredCities(), unit: 'count', reward: { money: 6000, coins: 6 } },
    { id: 'cities50', section: 'Transport', icon: 'map', tone: 'sky', label: 'Grand tour d’Europe', desc: 'Livrez dans 50 villes différentes.', goal: 50, value: deliveredCities(), unit: 'count', reward: { money: 12000, coins: 10 } },

    /* ── Spécialités ── */
    { id: 'fresh5', section: 'Spécialités', icon: 'snowflake', tone: 'sky', label: 'Chaîne du froid', desc: 'Livrez 5 chargements de produits frais.', goal: 5, value: categoryCount('frais'), unit: 'count', reward: { money: 1000, coins: 2 } },
    { id: 'fresh25', section: 'Spécialités', icon: 'snowflake', tone: 'sky', label: 'Spécialiste du froid', desc: 'Livrez 25 chargements de produits frais.', goal: 25, value: categoryCount('frais'), unit: 'count', reward: { money: 4000, coins: 5 } },
    { id: 'fragile25', section: 'Spécialités', icon: 'package', tone: 'amber', label: 'Main de velours', desc: 'Livrez 25 chargements fragiles.', goal: 25, value: categoryCount('fragile'), unit: 'count', reward: { money: 3500, coins: 4 } },
    { id: 'adr10', section: 'Spécialités', icon: 'shield-alert', tone: 'amber', label: 'Matières dangereuses', desc: 'Livrez 10 chargements ADR.', goal: 10, value: categoryCount('adr'), unit: 'count', reward: { money: 4000, coins: 5 } },
    { id: 'animals10', section: 'Spécialités', icon: 'paw-print', tone: 'emerald', label: 'Transport animalier', desc: 'Livrez 10 chargements d’animaux.', goal: 10, value: categoryCount('animaux'), unit: 'count', reward: { money: 4000, coins: 5 } },
    { id: 'bulk10', section: 'Spécialités', icon: 'truck', tone: 'indigo', label: 'Chantiers et vrac', desc: 'Livrez 10 chargements en benne.', goal: 10, value: classCount('bulk'), unit: 'count', reward: { money: 3500, coins: 4 } },
    { id: 'express25', section: 'Spécialités', icon: 'zap', tone: 'amber', label: 'Colis express', desc: 'Livrez 25 chargements express.', goal: 25, value: classCount('express'), unit: 'count', reward: { money: 3500, coins: 4 } },
    { id: 'oversize10', section: 'Spécialités', icon: 'move-3d', tone: 'indigo', label: 'Hors gabarit', desc: 'Livrez 10 chargements hors gabarit.', goal: 10, value: categoryCount('hors_gabarit'), unit: 'count', reward: { money: 5000, coins: 6 } },

    /* ── International et réseau ── */
    { id: 'international5', section: 'International', icon: 'globe-2', tone: 'sky', label: 'Premières frontières', desc: 'Effectuez 5 livraisons internationales.', goal: 5, value: careerValue('international'), unit: 'count', reward: { money: 2000, coins: 3 } },
    { id: 'international25', section: 'International', icon: 'globe-2', tone: 'sky', label: 'Européen convaincu', desc: 'Effectuez 25 livraisons internationales.', goal: 25, value: careerValue('international'), unit: 'count', reward: { money: 6000, coins: 6 } },
    { id: 'ferry10', section: 'International', icon: 'ship', tone: 'sky', label: 'Traversées régulières', desc: 'Effectuez 10 traversées en ferry.', goal: 10, value: careerValue('ferry'), unit: 'count', reward: { money: 3500, coins: 4 } },
    { id: 'zones3', section: 'International', icon: 'network', tone: 'indigo', label: 'Expansion européenne', desc: 'Débloquez 3 zones du réseau.', goal: 3, value: zones, unit: 'count', reward: { money: 4000, coins: 4 } },
    { id: 'zones5', section: 'International', icon: 'network', tone: 'indigo', label: 'Réseau continental', desc: 'Débloquez 5 zones du réseau.', goal: 5, value: zones, unit: 'count', reward: { money: 8000, coins: 8 } },
    { id: 'hubs3', section: 'International', icon: 'building-2', tone: 'sky', label: 'Trois dépôts', desc: 'Disposez de 3 dépôts ou agences.', goal: 3, value: hubs, unit: 'count', reward: { money: 4500, coins: 4 } },
    { id: 'hubs5', section: 'International', icon: 'building-2', tone: 'sky', label: 'Réseau d’agences', desc: 'Disposez de 5 dépôts ou agences.', goal: 5, value: hubs, unit: 'count', reward: { money: 10000, coins: 8 } },

    /* ── Flotte et équipe ── */
    { id: 'fleet2', section: 'Flotte', icon: 'truck', tone: 'indigo', label: 'Deux véhicules', desc: 'Possédez 2 véhicules.', goal: 2, value: fleetSize, unit: 'count', reward: { money: 2000, coins: 2 } },
    { id: 'fleet5', section: 'Flotte', icon: 'warehouse', tone: 'indigo', label: 'Petite flotte', desc: 'Possédez 5 véhicules.', goal: 5, value: fleetSize, unit: 'count', reward: { money: 6000, coins: 5 } },
    { id: 'fleet10', section: 'Flotte', icon: 'warehouse', tone: 'indigo', label: 'Grande flotte', desc: 'Possédez 10 véhicules.', goal: 10, value: fleetSize, unit: 'count', reward: { money: 15000, coins: 10 } },
    { id: 'fleet20', section: 'Flotte', icon: 'warehouse', tone: 'indigo', label: 'Empire logistique', desc: 'Possédez 20 véhicules.', goal: 20, value: fleetSize, unit: 'count', reward: { money: 30000, coins: 20 } },
    { id: 'firstSemi', section: 'Flotte', icon: 'truck', tone: 'sky', label: 'Passage au semi', desc: 'Possédez votre premier tracteur.', goal: 1, value: (S.fleet || []).some(vehicle => vehicle.family === 'tracteur') ? 1 : 0, unit: 'count', reward: { money: 3000, coins: 3 } },
    { id: 'specialistFleet', section: 'Flotte', icon: 'layers', tone: 'sky', label: 'Flotte spécialisée', desc: 'Possédez un frigo, une benne, une citerne et une bétaillère.', goal: 4, value: specialistFamilies(), unit: 'count', reward: { money: 8000, coins: 8 } },
    { id: 'electric1', section: 'Flotte', icon: 'zap', tone: 'emerald', label: 'Électrification', desc: 'Possédez un véhicule électrique.', goal: 1, value: electricVehicles(), unit: 'count', reward: { money: 5000, coins: 5 } },
    { id: 'fleetDiversity', section: 'Flotte', icon: 'layers', tone: 'indigo', label: 'Flotte polyvalente', desc: 'Possédez 5 familles de véhicules différentes.', goal: 5, value: fleetFamilies().size, unit: 'count', reward: { money: 12000, coins: 10 } },
    { id: 'drivers3', section: 'Équipe', icon: 'users', tone: 'emerald', label: 'Première équipe', desc: 'Employez 3 chauffeurs.', goal: 3, value: driverCount, unit: 'count', reward: { money: 2000, coins: 2 } },
    { id: 'drivers8', section: 'Équipe', icon: 'users', tone: 'emerald', label: 'Équipe complète', desc: 'Employez 8 chauffeurs.', goal: 8, value: driverCount, unit: 'count', reward: { money: 6000, coins: 5 } },
    { id: 'drivers15', section: 'Équipe', icon: 'users', tone: 'emerald', label: 'Grande équipe', desc: 'Employez 15 chauffeurs.', goal: 15, value: driverCount, unit: 'count', reward: { money: 12000, coins: 10 } },

    /* ── Finance et excellence ── */
    { id: 'revenue25k', section: 'Finance', icon: 'banknote', tone: 'amber', label: 'Chiffre d’affaires', desc: 'Encaissez 25 000 € de fret.', goal: 25000, value: totals.revenue || 0, unit: 'money', reward: { money: 1200, coins: 2 } },
    { id: 'revenue150k', section: 'Finance', icon: 'wallet', tone: 'amber', label: 'Entreprise rentable', desc: 'Encaissez 150 000 € de fret.', goal: 150000, value: totals.revenue || 0, unit: 'money', reward: { money: 4500, coins: 4 } },
    { id: 'revenue500k', section: 'Finance', icon: 'wallet', tone: 'amber', label: 'Grand transporteur', desc: 'Encaissez 500 000 € de fret.', goal: 500000, value: totals.revenue || 0, unit: 'money', reward: { money: 12000, coins: 10 } },
    { id: 'revenue1m', section: 'Finance', icon: 'award', tone: 'amber', label: 'Le convoi d’exception', desc: 'Encaissez 1 000 000 € de fret pour recevoir le Stetson King et l’Aerotrail A-EV.', goal: 1000000, value: totals.revenue || 0, unit: 'money', reward: { money: 10000, coins: 10, vehicles: ['stetson-king', 'aerotrail-aev'] } },
    { id: 'profit10k', section: 'Finance', icon: 'trending-up', tone: 'amber', label: 'Premier bénéfice', desc: 'Dégagez 10 000 € de bénéfice net.', goal: 10000, value: Math.max(0, profit()), unit: 'money', reward: { money: 1500, coins: 1 } },
    { id: 'profit50k', section: 'Finance', icon: 'trending-up', tone: 'amber', label: 'Marge solide', desc: 'Dégagez 50 000 € de bénéfice net.', goal: 50000, value: Math.max(0, profit()), unit: 'money', reward: { money: 5000, coins: 4 } },
    { id: 'profit150k', section: 'Finance', icon: 'badge-check', tone: 'amber', label: 'Empire financier', desc: 'Dégagez 150 000 € de bénéfice net.', goal: 150000, value: Math.max(0, profit()), unit: 'money', reward: { money: 12000, coins: 10 } },
    { id: 'profit500k', section: 'Finance', icon: 'badge-check', tone: 'amber', label: 'Légende du fret', desc: 'Dégagez 500 000 € de bénéfice net.', goal: 500000, value: Math.max(0, profit()), unit: 'money', reward: { money: 25000, coins: 18 } },
    { id: 'ontime25', section: 'Excellence', icon: 'clock', tone: 'sky', label: 'Ponctualité', desc: 'Livrez 25 chargements à l’heure.', goal: 25, value: careerValue('onTime'), unit: 'count', reward: { money: 2500, coins: 3 } },
    { id: 'ontime100', section: 'Excellence', icon: 'clock', tone: 'sky', label: 'Horloger du fret', desc: 'Livrez 100 chargements à l’heure.', goal: 100, value: careerValue('onTime'), unit: 'count', reward: { money: 8000, coins: 7 } },
    { id: 'streak10', section: 'Excellence', icon: 'flame', tone: 'amber', label: 'Série parfaite', desc: 'Enchaînez 10 livraisons à l’heure.', goal: 10, value: careerValue('bestOnTimeStreak'), unit: 'count', reward: { money: 3500, coins: 4 } },
    { id: 'negotiation10', section: 'Excellence', icon: 'handshake', tone: 'emerald', label: 'Négociateur', desc: 'Réussissez 10 négociations de prix.', goal: 10, value: careerValue('negotiatedDeals'), unit: 'count', reward: { money: 2000, coins: 2 } },
    { id: 'negotiation50', section: 'Excellence', icon: 'handshake', tone: 'emerald', label: 'Maître négociateur', desc: 'Réussissez 50 négociations de prix.', goal: 50, value: careerValue('negotiatedDeals'), unit: 'count', reward: { money: 6000, coins: 6 } },
    { id: 'reputation80', section: 'Excellence', icon: 'star', tone: 'amber', label: 'Réputation solide', desc: 'Atteignez 80 de réputation.', goal: 80, value: reputation, unit: 'count', reward: { money: 4000, coins: 4 } },
    { id: 'loyal5', section: 'Excellence', icon: 'heart-handshake', tone: 'emerald', label: 'Clients fidèles', desc: 'Fidélisez 5 clients avec au moins 5 livraisons.', goal: 5, value: loyalClients(), unit: 'count', reward: { money: 5000, coins: 5 } },
    { id: 'repayLoan', section: 'Excellence', icon: 'landmark', tone: 'indigo', label: 'Dette soldée', desc: 'Remboursez un prêt bancaire.', goal: 1, value: careerValue('loansRepaid'), unit: 'count', reward: { money: 2500, coins: 2 } },
    { id: 'tax10k', section: 'Excellence', icon: 'receipt', tone: 'amber', label: 'Contribuable exemplaire', desc: 'Payez 10 000 € d’impôts.', goal: 10000, value: Number(S.tax && S.tax.paidTotal) || 0, unit: 'money', reward: { money: 4000, coins: 4 } }
  ];
  const claimed = claimedMap();
  return list.map(item => {
    const ratio = item.goal > 0 ? clamp((Number(item.value) || 0) / item.goal, 0, 1) : 0;
    const isClaimed = !!claimed[item.id];
    const done = (Number(item.value) || 0) >= item.goal;
    const vehicles = rewardVehicles(item.reward.vehicles);
    const rewardParts = [
      item.reward.money > 0 ? formatMoney(item.reward.money) : '',
      item.reward.coins > 0 ? formatCoins(item.reward.coins) : '',
      ...vehicles.map(vehicle => vehicle.label)
    ].filter(Boolean);
    return {
      ...item,
      percent: Math.round(ratio * 100),
      done,
      claimed: isClaimed,
      claimable: done && !isClaimed,
      valueLabel: shown(item.value, item.unit),
      goalLabel: shown(item.goal, item.unit),
      rewardVehicles: vehicles,
      rewardLabel: rewardParts.length ? rewardParts.join(' + ') : 'Aucune récompense'
    };
  });
}

export function objectivesSummary() {
  const list = objectives();
  const done = list.filter(item => item.done).length;
  const claimable = list.filter(item => item.claimable);
  const next = list.find(item => !item.done) || null;
  return {
    done,
    total: list.length,
    percent: list.length ? Math.round((done / list.length) * 100) : 0,
    next,
    claimable: claimable.length,
    claimableItems: claimable,
    moneyAvailable: claimable.reduce((sum, item) => sum + (Number(item.reward.money) || 0), 0),
    coinsAvailable: claimable.reduce((sum, item) => sum + (Number(item.reward.coins) || 0), 0)
  };
}

/* Réclame une récompense déjà atteinte. */
export function claimObjective(id) {
  const item = objectives().find(entry => entry.id === id);
  if (!item) return { ok: false, reason: 'Objectif introuvable.' };
  if (!item.done) return { ok: false, reason: 'Cet objectif n’est pas encore atteint.' };
  if (item.claimed) return { ok: false, reason: 'Récompense déjà réclamée.' };
  const money = Math.max(0, Number(item.reward.money) || 0);
  const coins = Math.max(0, Number(item.reward.coins) || 0);
  const vehicles = Array.isArray(item.reward.vehicles) ? [...new Set(item.reward.vehicles)] : [];
  S.objectivesClaimed = { ...claimedMap(), [id]: true };
  if (money > 0) grantBonusCash(money, `Objectif · ${item.label}`);
  if (coins > 0) {
    S.coins = (Number(S.coins) || 0) + coins;
    S.coinsEarned = (Number(S.coinsEarned) || 0) + coins;
    recordCoinDelta(coins, `Objectif · ${item.label}`);
  }
  const parts = [];
  if (money > 0) parts.push(formatMoney(money));
  if (coins > 0) parts.push(formatCoins(coins));
  if (vehicles.length) parts.push(item.rewardVehicles.map(vehicle => vehicle.label).join(' + '));
  notify('Récompense d’objectif', `${item.label} · ${parts.join(' + ')}`, 'finance');
  toast(`Objectif récompensé · ${parts.join(' + ')}`, { icon: coins > 0 ? 'coins' : vehicles.length ? 'truck' : 'check', tone: 'green' });
  if (typeof S.onChange === 'function') S.onChange();
  return { ok: true, item, money, coins, vehicles };
}

/* Réclame d'un coup toutes les récompenses déjà atteintes. */
export function claimAllObjectives() {
  const items = objectives().filter(entry => entry.claimable);
  if (!items.length) return { ok: false, reason: 'Aucune récompense à réclamer.' };
  const money = items.reduce((sum, item) => sum + (Number(item.reward.money) || 0), 0);
  const coins = items.reduce((sum, item) => sum + (Number(item.reward.coins) || 0), 0);
  const vehicles = [...new Set(items.flatMap(item => Array.isArray(item.reward.vehicles) ? item.reward.vehicles : []))];
  const map = { ...claimedMap() };
  items.forEach(item => { map[item.id] = true; });
  S.objectivesClaimed = map;
  if (money > 0) grantBonusCash(money, `Objectifs · ${items.length} récompenses`);
  if (coins > 0) {
    S.coins = (Number(S.coins) || 0) + coins;
    S.coinsEarned = (Number(S.coinsEarned) || 0) + coins;
    recordCoinDelta(coins, `Objectifs · ${items.length} récompenses`);
  }
  const parts = [];
  if (money > 0) parts.push(formatMoney(money));
  if (coins > 0) parts.push(formatCoins(coins));
  if (vehicles.length) parts.push(`${vehicles.length} véhicule${vehicles.length > 1 ? 's' : ''}`);
  notify(
    'Récompenses d’objectifs',
    `${items.length} palier${items.length > 1 ? 's' : ''} · ${parts.join(' + ')}`,
    'finance'
  );
  toast(`+${parts.join(' + ')}`, { icon: coins > 0 ? 'coins' : vehicles.length ? 'truck' : 'check', tone: 'green' });
  if (typeof S.onChange === 'function') S.onChange();
  return { ok: true, count: items.length, money, coins, vehicles };
}
