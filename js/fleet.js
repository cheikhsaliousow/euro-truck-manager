/* ============================================================
   Flotte : achat, vente, sélection et atelier.
   Plusieurs camions peuvent rouler en même temps ; un camion
   ne peut avoir qu'une mission à la fois.
   ============================================================ */

import { S } from './store.js';
import { vehicleById } from './data.js';
import { uid } from './utils.js';
import { addTransaction } from './finance.js';
import { toast, notify } from './feedback.js';
import { generateOffersForTruck, generateAllOffers, missionForTruck } from './missions.js';
import { tractorInUse, trailerInUse } from './drivers.js';
import { refreshTruckMarker, drawMissionRoute } from './map.js';

export function nextPlate() {
  let highest = 0;
  for (const vehicle of S.fleet || []) {
    const match = /ETM\s*0*(\d+)/i.exec(vehicle.plate || '');
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `ETM ${String(highest + 1).padStart(3, '0')}`;
}

export function nextTrailerPlate() {
  let highest = 0;
  for (const trailer of S.trailers || []) {
    const match = /RMQ\s*0*(\d+)/i.exec(trailer.plate || '');
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `RMQ ${String(highest + 1).padStart(3, '0')}`;
}

export function createVehicle(spec, city) {
  const trailer = spec.kind === 'trailer';
  return {
    ...spec,
    id: uid(trailer ? 'trq' : 'veh'),
    modelId: spec.id,
    plate: trailer ? nextTrailerPlate() : nextPlate(),
    city,
    status: 'idle',
    fuelL: spec.tankL,
    odoKm: 0,
    wear: 0,
    lastServiceKm: 0,
    boughtAt: S.gameMinutes
  };
}

export function buyVehicle(modelId) {
  const spec = vehicleById(modelId);
  if (!spec) return null;
  if (S.money < spec.price) {
    toast(`Il manque ${(spec.price - S.money).toLocaleString('fr-FR')} € pour ce véhicule.`, {
      icon: 'alert-triangle', tone: 'red'
    });
    return null;
  }

  const city = (S.truck && S.truck.city) || (S.company && S.company.homeCity) || 'Paris';
  const vehicle = createVehicle(spec, city);
  addTransaction(`Achat · ${spec.brand} ${spec.model}`, -spec.price, { icon: 'truck' });

  if (spec.kind === 'trailer') {
    if (!Array.isArray(S.trailers)) S.trailers = [];
    S.trailers.push(vehicle);
    if (!S.activeTrailerId && S.truck && S.truck.family === 'tracteur') {
      S.activeTrailerId = vehicle.id;
      S.selectedOfferId = null;
      generateOffersForTruck(S.truck);
    }
    S.trailerIndex = S.trailers.length - 1;
    notify(
      'Nouvelle remorque',
      `${spec.brand} ${spec.model} rejoint votre parc à ${city}.`,
      'truck'
    );
    toast(`${spec.brand} ${spec.model} achetée · ${spec.price.toLocaleString('fr-FR')} €`, {
      icon: 'check', tone: 'green'
    });
    if (typeof S.onChange === 'function') S.onChange();
    return vehicle;
  }

  S.fleet.push(vehicle);
  S.fleetIndex = S.fleet.length - 1;

  /* Premier achat : le véhicule devient actif et la bourse de fret s'ouvre. */
  if (!S.truck) {
    S.truck = vehicle;
    S.activeVehicleId = vehicle.id;
    generateOffersForTruck(vehicle);
    refreshTruckMarker();
  } else {
    generateOffersForTruck(vehicle);
  }

  notify(
    'Nouveau véhicule',
    `${spec.brand} ${spec.model} rejoint votre flotte à ${city}.`,
    'truck'
  );
  toast(`${spec.brand} ${spec.model} acheté · ${spec.price.toLocaleString('fr-FR')} €`, {
    icon: 'check', tone: 'green'
  });
  if (typeof S.onChange === 'function') S.onChange();
  return vehicle;
}

export function attachTrailer(id) {
  const trailer = (S.trailers || []).find(item => item.id === id);
  if (!trailer) return false;
  if (!S.truck || S.truck.family !== 'tracteur') {
    toast('Une remorque doit être attelée à un tracteur routier.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  if (missionForTruck(S.truck.id)) {
    toast('Terminez la mission en cours avant de changer de remorque.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  if (trailerInUse(id)) {
    toast('Cette remorque est confiée à un chauffeur.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  if (S.truck.city && trailer.city && S.truck.city !== trailer.city) {
    toast('La remorque doit se trouver dans la même ville que le tracteur.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  S.activeTrailerId = id;
  S.selectedOfferId = null;
  generateOffersForTruck(S.truck);
  toast(`${trailer.brand} ${trailer.model} attelée au ${S.truck.brand} ${S.truck.model}.`, {
    icon: 'check', tone: 'green'
  });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function detachTrailer() {
  if (S.truck && missionForTruck(S.truck.id)) {
    toast('Terminez la mission en cours avant de dételer.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  S.activeTrailerId = null;
  if (S.truck) {
    S.selectedOfferId = null;
    generateOffersForTruck(S.truck);
  }
  toast('Remorque détélée.', { icon: 'check', tone: 'blue' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function selectVehicle(id) {
  const target = (S.fleet || []).find(vehicle => vehicle.id === id);
  if (!target) return false;
  if (S.truck && S.truck.id === target.id) return true;

  S.truck = target;
  S.activeVehicleId = target.id;
  /* Changer de tracteur impose de réatteler une remorque. */
  S.activeTrailerId = null;
  S.selectedOfferId = null;
  S.missionTab = 'active';
  refreshTruckMarker();
  drawMissionRoute();

  toast(`${target.brand} ${target.model} est maintenant le véhicule actif.`, {
    icon: 'truck', tone: 'green'
  });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function saleValue(vehicle) {
  const ratio = 0.55 * (1 - Math.min(0.4, (Number(vehicle.wear) || 0) / 250));
  return Math.max(500, Math.round((vehicle.price * ratio) / 100) * 100);
}

export function maintenanceCost(vehicle) {
  const base = 180 + (Number(vehicle.price) || 0) * 0.008;
  const wearPart = (Number(vehicle.wear) || 0) * 6;
  return Math.max(120, Math.round((base + wearPart) / 10) * 10);
}

export function maintenanceDueKm(vehicle) {
  const last = Number(vehicle.lastServiceKm) || 0;
  const interval = Number(vehicle.maintenanceKm) || 30000;
  return Math.max(0, last + interval - (Number(vehicle.odoKm) || 0));
}

export function serviceVehicle(id) {
  const vehicle = [...(S.fleet || []), ...(S.trailers || [])].find(item => item.id === id);
  if (!vehicle) return false;
  if (vehicle.status === 'maintenance') {
    toast('Ce véhicule est déjà à l’atelier.', { icon: 'wrench', tone: 'amber' });
    return false;
  }
  if (missionForTruck(id) || (S.missions || []).some(mission => mission.trailerId === id)) {
    toast('Terminez la mission en cours avant de réviser ce véhicule.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  const hubs = (S.company && S.company.hubs) || [];
  if (!hubs.includes(vehicle.city)) {
    toast('Atelier disponible uniquement dans un dépôt ou une agence de la ville.', {
      icon: 'building-2', tone: 'amber'
    });
    return false;
  }
  const cost = maintenanceCost(vehicle);
  if (S.money < cost) {
    toast(`Il manque ${(cost - S.money).toLocaleString('fr-FR')} € pour cette révision.`, {
      icon: 'alert-triangle', tone: 'red'
    });
    return false;
  }
  addTransaction(`Entretien · ${vehicle.brand} ${vehicle.model}`, -cost, { icon: 'wrench' });
  vehicle.status = 'maintenance';
  vehicle.serviceUntil = S.gameMinutes + (vehicle.family === 'remorque' ? 90 : 120);
  S.offers = (S.offers || []).filter(offer => offer.truckId !== id);
  toast(`${vehicle.brand} ${vehicle.model} entre à l’atelier · ${cost.toLocaleString('fr-FR')} €`, {
    icon: 'wrench', tone: 'green'
  });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function tickFleetMaintenance() {
  const all = [...(S.fleet || []), ...(S.trailers || [])];
  let changed = false;
  for (const vehicle of all) {
    if (vehicle.status !== 'maintenance') continue;
    if (S.gameMinutes < (Number(vehicle.serviceUntil) || 0)) continue;
    vehicle.status = 'idle';
    vehicle.wear = 0;
    vehicle.lastServiceKm = vehicle.odoKm;
    vehicle.serviceUntil = 0;
    if ((S.fleet || []).some(item => item.id === vehicle.id)) generateOffersForTruck(vehicle);
    notify('Atelier', `${vehicle.brand} ${vehicle.model} est prêt.`, 'fleet');
    changed = true;
  }
  if (changed && typeof S.onChange === 'function') S.onChange();
}

export function sellVehicle(id) {
  const index = (S.fleet || []).findIndex(vehicle => vehicle.id === id);
  if (index < 0) return false;
  if (S.fleet.length <= 1) {
    toast('Vous devez conserver au moins un véhicule.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  if (missionForTruck(id)) {
    toast('Terminez la mission en cours avant de vendre ce véhicule.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  if (tractorInUse(id)) {
    toast('Ce tracteur est confié à un chauffeur : retirez l’ensemble d’abord.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }

  const vehicle = S.fleet[index];
  const value = saleValue(vehicle);
  const wasActive = S.activeVehicleId === id;
  addTransaction(`Vente · ${vehicle.brand} ${vehicle.model}`, value, { icon: 'banknote' });

  S.fleet.splice(index, 1);
  S.offers = (S.offers || []).filter(offer => offer.truckId !== id);
  S.fleetIndex = Math.max(0, Math.min(S.fleetIndex, S.fleet.length - 1));

  if (wasActive) {
    S.activeVehicleId = null;
    S.truck = null;
    selectVehicle(S.fleet[0].id);
  } else {
    if (typeof S.onChange === 'function') S.onChange();
  }

  toast(`${vehicle.brand} ${vehicle.model} vendu · ${value.toLocaleString('fr-FR')} €`, {
    icon: 'banknote', tone: 'green'
  });
  return true;
}

export function sellTrailer(id) {
  const index = (S.trailers || []).findIndex(trailer => trailer.id === id);
  if (index < 0) return false;
  if ((S.missions || []).some(mission => mission.trailerId === id)) {
    toast('Terminez la mission en cours avant de vendre cette remorque.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  if (S.activeTrailerId === id) {
    toast('Détachez la remorque avant de la vendre.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  if (trailerInUse(id)) {
    toast('Cette remorque est confiée à un chauffeur : retirez l’ensemble d’abord.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }

  const trailer = S.trailers[index];
  const value = saleValue(trailer);
  const wasActive = S.activeTrailerId === id;
  addTransaction(`Vente · ${trailer.brand} ${trailer.model}`, value, { icon: 'banknote' });
  S.trailers.splice(index, 1);
  S.trailerIndex = Math.max(0, Math.min(S.trailerIndex, S.trailers.length - 1));

  if (wasActive) {
    S.activeTrailerId = null;
    if (S.truck) generateOffersForTruck(S.truck);
  }
  toast(`${trailer.brand} ${trailer.model} vendue · ${value.toLocaleString('fr-FR')} €`, {
    icon: 'banknote', tone: 'green'
  });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}
