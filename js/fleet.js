/* ============================================================
   Flotte : achat, vente, sélection et atelier.
   Plusieurs camions peuvent rouler en même temps ; un camion
   ne peut avoir qu'une mission à la fois.
   ============================================================ */

import { S } from './store.js';
import { ECONOMY, vehicleById } from './data.js';
import { uid, clamp } from './utils.js';
import { addTransaction, maintenanceCost } from './finance.js';
export { maintenanceCost } from './finance.js';
import { toast, notify } from './feedback.js';
import { generateOffersForTruck, generateAllOffers, missionForTruck } from './missions.js';
import { tractorInUse, trailerInUse } from './drivers.js';
import { refreshTruckMarker, drawMissionRoute } from './map.js';
import { citiesOf } from './continents.js';
import { haversine } from './routing.js';
import { fuelIndex } from './market.js';
import { coinPriceOf, coinSaleValue } from './coin-prices.js';
import { recordCoinDelta } from './anti-cheat.js';
import { ensureSites, hasGarageIn, siteById, stationFuelPrice } from './sites.js';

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
  const coinPrice = coinPriceOf(spec);
  if (coinPrice) {
    const coins = Number(S.coins) || 0;
    if (coins < coinPrice) {
      toast(`Il manque ${coinPrice - coins} pièce${coinPrice - coins > 1 ? 's' : ''} pour ce véhicule premium.`, {
        icon: 'coins', tone: 'red'
      });
      return null;
    }
  } else if (S.money < spec.price) {
    toast(`Il manque ${(spec.price - S.money).toLocaleString('fr-FR')} € pour ce véhicule.`, {
      icon: 'alert-triangle', tone: 'red'
    });
    return null;
  }

  const city = (S.truck && S.truck.city) || (S.company && S.company.homeCity) || 'Paris';
  const vehicle = createVehicle(spec, city);
  if (coinPrice) {
    S.coins = (Number(S.coins) || 0) - coinPrice;
    recordCoinDelta(-coinPrice, `Achat ${spec.brand} ${spec.model}`);
    vehicle.paidWith = 'coins';
    vehicle.coinPrice = coinPrice;
  } else {
    addTransaction(`Achat · ${spec.brand} ${spec.model}`, -spec.price, { icon: 'truck' });
  }
  const priceLabel = coinPrice
    ? `${coinPrice} pièce${coinPrice > 1 ? 's' : ''}`
    : `${spec.price.toLocaleString('fr-FR')} €`;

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
    toast(`${spec.brand} ${spec.model} achetée · ${priceLabel}`, {
      icon: coinPrice ? 'coins' : 'check', tone: 'green'
    });
    refreshTruckMarker();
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
  toast(`${spec.brand} ${spec.model} acheté · ${priceLabel}`, {
    icon: coinPrice ? 'coins' : 'check', tone: 'green'
  });
  refreshTruckMarker();
  if (typeof S.onChange === 'function') S.onChange();
  return vehicle;
}

export function grantVehicles(modelIds, city, options = {}) {
  const place = city
    || (S.company && S.company.homeCity)
    || (S.truck && S.truck.city)
    || 'Paris';
  const created = [];
  for (const modelId of modelIds || []) {
    const spec = vehicleById(modelId);
    if (!spec) continue;
    const vehicle = createVehicle(spec, place);
    if (spec.kind === 'trailer') {
      if (!Array.isArray(S.trailers)) S.trailers = [];
      S.trailers.push(vehicle);
      if (!S.activeTrailerId) S.activeTrailerId = vehicle.id;
    } else {
      S.fleet.push(vehicle);
      if (!S.truck) {
        S.truck = vehicle;
        S.activeVehicleId = vehicle.id;
      }
      generateOffersForTruck(vehicle);
    }
    created.push(vehicle);
  }
  if (created.length) {
    refreshTruckMarker();
    if (!options.silent) {
      notify(
        'Pack Flotte Premium',
        `${created.length} véhicules ajoutés à votre flotte à ${place}.`,
        'fleet'
      );
    }
    if (typeof S.onChange === 'function') S.onChange();
  }
  return created;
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
  if (vehicle.transfer) {
    toast('Ce véhicule est en convoyage vers un site.', { icon: 'route', tone: 'amber' });
    return false;
  }
  if (missionForTruck(id) || (S.missions || []).some(mission => mission.trailerId === id)) {
    toast('Terminez la mission en cours avant de réviser ce véhicule.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }
  const hubs = (S.company && S.company.hubs) || [];
  if (!hubs.includes(vehicle.city) && !hasGarageIn(vehicle.city)) {
    toast('Atelier disponible dans un dépôt, une agence ou un garage de la ville.', {
      icon: 'wrench', tone: 'amber'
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

/* ─────────────── Stations-service et garages ─────────────── */

function refuelAtStation(truck, site, silent = false) {
  const missing = (Number(truck.tankL) || 0) - (Number(truck.fuelL) || 0);
  if (missing < 0.5) {
    if (!silent) toast('Le réservoir est déjà plein.', { icon: 'fuel', tone: 'amber' });
    return false;
  }
  const electric = truck.energy === 'electric';
  const price = electric ? (Number(truck.energyPrice) || 0.28) : stationFuelPrice(site);
  const unit = electric ? 'kWh' : 'L';
  const fullCost = Math.max(1, Math.round(missing * price));
  const available = Math.max(0, Number(S.money) || 0);
  const liters = available >= fullCost ? missing : Math.floor((available / price) * 10) / 10;
  if (liters < 1) {
    toast(`Il manque de la trésorerie pour le carburant à ${site.name}.`, {
      icon: 'fuel', tone: 'red'
    });
    return false;
  }
  const cost = Math.max(1, Math.round(liters * price));
  addTransaction(`${electric ? 'Recharge' : 'Plein'} · ${site.name}`, -cost, { icon: electric ? 'battery-charging' : 'fuel' });
  truck.fuelL = clamp((Number(truck.fuelL) || 0) + liters, 0, truck.tankL);
  toast(`${electric ? 'Recharge' : 'Plein'} chez ${site.name} · ${cost.toLocaleString('fr-FR')} € · ${price.toFixed(2).replace('.', ',')} €/${unit}`, {
    icon: electric ? 'battery-charging' : 'fuel', tone: 'green'
  });
  return true;
}

function performGarageService(truck, site) {
  const cost = maintenanceCost(truck);
  if ((Number(S.money) || 0) < cost) {
    notify('Garage', `${truck.brand} ${truck.model} est arrivé mais la révision (${cost.toLocaleString('fr-FR')} €) n’est pas financée.`, 'fleet');
    toast(`Révision non financée : ${cost.toLocaleString('fr-FR')} € manquants.`, {
      icon: 'wrench', tone: 'red'
    });
    return false;
  }
  addTransaction(`Entretien · ${truck.brand} ${truck.model}`, -cost, { icon: 'wrench' });
  truck.wear = 0;
  truck.lastServiceKm = truck.odoKm;
  notify('Garage', `${truck.brand} ${truck.model} révisé chez ${site.name} · ${cost.toLocaleString('fr-FR')} €.`, 'fleet');
  toast(`${truck.brand} ${truck.model} révisé · ${cost.toLocaleString('fr-FR')} €`, {
    icon: 'wrench', tone: 'green'
  });
  return true;
}

/* Envoie un camion libre vers une station ou un garage de la carte. */
export function sendTruckToSite(truckId, siteId) {
  ensureSites();
  const truck = (S.fleet || []).find(item => item.id === truckId);
  const site = siteById(siteId);
  if (!truck || !site) return false;
  if (site.kind === 'station') {
    toast('Le ravitaillement est automatique : les chauffeurs gèrent seuls leurs pleins.', {
      icon: 'fuel', tone: 'amber'
    });
    return false;
  }
  if (truck.city === site.city) return useSite(truckId, siteId);

  if (truck.transfer) {
    toast('Ce camion est déjà en déplacement.', { icon: 'route', tone: 'amber' });
    return false;
  }
  if (truck.status === 'maintenance') {
    toast('Ce camion est à l’atelier.', { icon: 'wrench', tone: 'amber' });
    return false;
  }
  if (missionForTruck(truck.id) || truck.status === 'loading' || truck.status === 'driving') {
    toast('Terminez la mission de ce camion avant de l’envoyer.', {
      icon: 'alert-triangle', tone: 'amber'
    });
    return false;
  }

  const continent = (S.company && S.company.continent) || 'europe';
  const cities = citiesOf(continent);
  const from = cities.find(city => city.name === truck.city);
  const to = cities.find(city => city.name === site.city);
  if (!from || !to) {
    toast('Itinéraire introuvable vers ce site.', { icon: 'map', tone: 'amber' });
    return false;
  }

  const distanceKm = Math.max(1, haversine(from.coords, to.coords) * 1.18);
  const speed = Math.max(45, Number(truck.speedKmh) || 80);
  const travelMin = Math.max(15, (distanceKm / speed) * 60 + 10);
  const fuelLiters = (distanceKm * (Number(truck.lPer100) || 25)) / 100;
  const energyPrice = (Number(truck.energyPrice) || ECONOMY.fuelPrice)
    * (truck.energy === 'electric' ? 1 : fuelIndex());
  const travelCost = Math.max(1, Math.round(fuelLiters * energyPrice));
  if ((Number(S.money) || 0) < travelCost) {
    toast(`Il manque ${(travelCost - S.money).toLocaleString('fr-FR')} € pour le convoyage.`, {
      icon: 'wallet', tone: 'red'
    });
    return false;
  }

  addTransaction(`Convoyage · ${truck.plate || `${truck.brand} ${truck.model}`}`, -travelCost, { icon: 'route' });
  truck.transfer = {
    siteId: site.id,
    kind: site.kind,
    fromCity: truck.city,
    toCity: site.city,
    departAt: S.gameMinutes,
    arriveAt: S.gameMinutes + travelMin,
    distanceKm,
    fuelLiters
  };
  truck.status = 'transfer';
  S.offers = (S.offers || []).filter(offer => offer.truckId !== truck.id);
  if (S.selectedOfferId && !S.offers.some(offer => offer.id === S.selectedOfferId)) S.selectedOfferId = null;
  refreshTruckMarker();
  notify(
    'Convoyage',
    `${truck.brand} ${truck.model} part vers ${site.name} à ${site.city}. Arrivée estimée dans ${Math.round(travelMin)} min.`,
    'fleet'
  );
  toast(`${truck.plate || truck.model} en route vers ${site.city} · ${travelCost} €`, {
    icon: site.kind === 'garage' ? 'wrench' : 'fuel', tone: 'blue'
  });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

/* Liste les garages les plus proches d'un camion, avec le coût et la durée
   du convoyage. Sert au sélecteur « Envoyer au garage » du marqueur. */
export function garageChoicesForTruck(truckId, limit = 6) {
  ensureSites();
  const truck = (S.fleet || []).find(item => item.id === truckId);
  if (!truck) return [];
  const continent = (S.company && S.company.continent) || 'europe';
  const cities = citiesOf(continent);
  const from = cities.find(city => city.name === truck.city);
  if (!from) return [];
  const speed = Math.max(45, Number(truck.speedKmh) || 80);
  const energyPrice = (Number(truck.energyPrice) || ECONOMY.fuelPrice)
    * (truck.energy === 'electric' ? 1 : fuelIndex());
  const revisionCost = maintenanceCost(truck);
  const stationByCity = new Map(
    (S.sites || [])
      .filter(site => site.kind === 'station')
      .map(site => [site.city, site])
  );

  return (S.sites || [])
    .filter(site => site.kind === 'garage')
    .map(site => {
      const station = stationByCity.get(site.city) || null;
      const local = site.city === truck.city;
      if (local) {
        return { site, station, local: true, distanceKm: 0, travelMin: 0, travelCost: 0, revisionCost };
      }
      const to = cities.find(city => city.name === site.city);
      if (!to) return null;
      const distanceKm = Math.max(1, haversine(from.coords, to.coords) * 1.18);
      const travelMin = Math.max(15, (distanceKm / speed) * 60 + 10);
      const fuelLiters = (distanceKm * (Number(truck.lPer100) || 25)) / 100;
      const travelCost = Math.max(1, Math.round(fuelLiters * energyPrice));
      return { site, station, local: false, distanceKm, travelMin, travelCost, revisionCost };
    })
    .filter(Boolean)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

/* Utilise un site quand le camion est déjà sur place. */
export function useSite(truckId, siteId) {
  ensureSites();
  const truck = (S.fleet || []).find(item => item.id === truckId);
  const site = siteById(siteId);
  if (!truck || !site) return false;
  if (site.kind === 'station') {
    toast('Le ravitaillement est automatique : les chauffeurs gèrent seuls leurs pleins.', {
      icon: 'fuel', tone: 'amber'
    });
    return false;
  }
  if (truck.city !== site.city) return sendTruckToSite(truckId, siteId);
  if (truck.transfer || truck.status === 'maintenance') {
    toast('Ce camion est déjà occupé.', { icon: 'truck', tone: 'amber' });
    return false;
  }
  if (missionForTruck(truck.id)) {
    toast('Terminez la mission avant de passer au site.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  const done = serviceVehicle(truck.id);
  if (done && typeof S.onChange === 'function') S.onChange();
  return done;
}

/* Les chauffeurs font le plein tout seuls dès que le réservoir passe
   sous 35 %, dans la station de leur ville. Aucune action manuelle. */
export function tickDriverFuel() {
  let changed = false;
  for (const truck of S.fleet || []) {
    if (!truck || truck.transfer) continue;
    if (['maintenance', 'loading', 'driving'].includes(truck.status)) continue;
    if (missionForTruck(truck.id)) continue;
    const driver = (S.drivers || []).find(item => item.tractorId === truck.id);
    if (!driver || ['resting', 'training'].includes(driver.status)) continue;
    const tank = Number(truck.tankL) || 0;
    if (tank <= 0) continue;
    const fuel = Number(truck.fuelL) || 0;
    if (fuel >= tank * 0.35) continue;
    ensureSites();
    const station = (S.sites || []).find(site =>
      site.kind === 'station' && site.city === truck.city
    );
    if (!station) continue;
    const electric = truck.energy === 'electric';
    const price = electric ? (Number(truck.energyPrice) || 0.28) : stationFuelPrice(station);
    /* Évite les micro-pleins à répétition quand la trésorerie est vide. */
    if ((Number(S.money) || 0) < price * 5) continue;
    if (refuelAtStation(truck, station, true)) {
      notify(
        'Plein automatique',
        `${driver.name} a ravitaillé ${truck.brand} ${truck.model} à ${station.name} (${station.city}).`,
        'fleet'
      );
      changed = true;
    }
  }
  return changed;
}

/* Fait avancer les camions envoyés vers une station ou un garage. */
export function tickTransfers() {
  let changed = false;
  for (const truck of S.fleet || []) {
    const transfer = truck.transfer;
    if (!transfer || S.gameMinutes < Number(transfer.arriveAt)) continue;
    ensureSites();
    const site = siteById(transfer.siteId);
    truck.transfer = null;
    truck.city = transfer.toCity || truck.city;
    truck.odoKm = (Number(truck.odoKm) || 0) + (Number(transfer.distanceKm) || 0);
    truck.fuelL = clamp((Number(truck.fuelL) || 0) - (Number(transfer.fuelLiters) || 0), 0, truck.tankL);
    truck.status = 'idle';

    if (site && site.kind === 'garage') performGarageService(truck, site);
    else if (site) refuelAtStation(truck, site, true);

    generateOffersForTruck(truck);
    notify('Site atteint', `${truck.brand} ${truck.model} est à ${truck.city}${site ? ` · ${site.name}` : ''}.`, 'fleet');
    changed = true;
  }
  if (changed) {
    refreshTruckMarker();
    if (typeof S.onChange === 'function') S.onChange();
  }
  return changed;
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
  if ((S.fleet || []).find(vehicle => vehicle.id === id)?.transfer) {
    toast('Attendez l’arrivée du camion avant de le vendre.', { icon: 'route', tone: 'amber' });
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
  const paidInCoins = coinPriceOf(vehicle) > 0;
  const value = paidInCoins ? coinSaleValue(vehicle) : saleValue(vehicle);
  const wasActive = S.activeVehicleId === id;
  if (paidInCoins) {
    S.coins = (Number(S.coins) || 0) + value;
    recordCoinDelta(value, `Vente ${vehicle.brand} ${vehicle.model}`);
  } else {
    addTransaction(`Vente · ${vehicle.brand} ${vehicle.model}`, value, { icon: 'banknote' });
  }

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
  refreshTruckMarker();

  toast(paidInCoins
    ? `${vehicle.brand} ${vehicle.model} vendu · ${value} pièces`
    : `${vehicle.brand} ${vehicle.model} vendu · ${value.toLocaleString('fr-FR')} €`, {
    icon: paidInCoins ? 'coins' : 'banknote', tone: 'green'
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
  const paidInCoins = coinPriceOf(trailer) > 0;
  const value = paidInCoins ? coinSaleValue(trailer) : saleValue(trailer);
  const wasActive = S.activeTrailerId === id;
  if (paidInCoins) {
    S.coins = (Number(S.coins) || 0) + value;
    recordCoinDelta(value, `Vente ${trailer.brand} ${trailer.model}`);
  } else {
    addTransaction(`Vente · ${trailer.brand} ${trailer.model}`, value, { icon: 'banknote' });
  }
  S.trailers.splice(index, 1);
  S.trailerIndex = Math.max(0, Math.min(S.trailerIndex, S.trailers.length - 1));

  if (wasActive) {
    S.activeTrailerId = null;
    if (S.truck) generateOffersForTruck(S.truck);
  }
  refreshTruckMarker();
  toast(paidInCoins
    ? `${trailer.brand} ${trailer.model} vendue · ${value} pièces`
    : `${trailer.brand} ${trailer.model} vendue · ${value.toLocaleString('fr-FR')} €`, {
    icon: paidInCoins ? 'coins' : 'banknote', tone: 'green'
  });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}
