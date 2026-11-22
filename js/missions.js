/* ============================================================
   Marché du fret : offres, acceptation, trajet, livraison.
   Une seule mission à la fois (un seul camion).
   ============================================================ */

import { S } from './store.js';
import { citiesOf } from './continents.js';
import { CARGO_TYPES, PRODUCTS, ECONOMY, VAN_DISTANCE_BANDS, FOURGON_DISTANCE_BANDS, TRACTOR_DISTANCE_BANDS, BENNE_DISTANCE_BANDS, FRIGO_DISTANCE_BANDS, BETAILLERE_DISTANCE_BANDS, CITERNE_DISTANCE_BANDS, TRUCK_MODEL } from './data.js';
import { pickShipperFor, sectorOf } from './shippers.js';
import {
  NATIONAL_ZONE, addReputation, availableCountries, countryOfCity, deliveryReputationDelta,
  hubBonus, reputationOf, reputationRateMultiplier, zoneBorderMinutes, zoneOfCountry,
  zoneRateBonus
} from './network.js';
import { haversine, loadRoute } from './routing.js';
import { addTransaction, estimateMissionCost, missionNet } from './finance.js';
import { notify, toast, openModal } from './feedback.js';
import { clamp, formatDuration, formatMoney, formatSignedMoney, pick, uid, weightedPick } from './utils.js';
import { formatGameDateTime } from './clock.js';
import { productImage } from './product-images.js';
import { drawMissionRoute, refreshTruckMarker, updateTruckPosition } from './map.js';

/* Demandes de fret reçues par mail. */
export const REQUEST_CAP = 24;
const REQUEST_TTL_MIN = 8;
const REQUEST_TTL_JITTER = 6;
const REQUEST_INTERVAL_MIN = 0.3;
const REQUEST_INTERVAL_JITTER = 0.5;

function requestCity() {
  return (S.truck && S.truck.city) || (S.company && S.company.homeCity) || null;
}

function requestsChanged() {
  if (typeof S.onRequests === 'function') S.onRequests();
}

/* Un mail doit être lisible : pas de caractère de remplacement ni de contrôle. */
function cleanMailText(offer) {
  const subject = String(offer.subject || '');
  const message = String(offer.message || '');
  return !/[\u0000-\u001f\u007f\ufffd]/.test(subject)
    && !message.includes('\ufffd')
    && !/\u00c3|\u00e2\u20ac/.test(subject + message);
}

export function cityByName(name) {
  if (!S.company) return null;
  return citiesOf(S.company.continent).find(city => city.name === name) || null;
}

function continentPool() {
  return citiesOf(S.company ? S.company.continent : 'europe');
}

/* Caractéristiques du véhicule actif, remorque comprise. */
export function activeTrailer() {
  if (!Array.isArray(S.trailers) || !S.activeTrailerId) return null;
  return S.trailers.find(trailer => trailer.id === S.activeTrailerId) || null;
}

function vehicle() {
  const base = S.truck || TRUCK_MODEL;
  if (base.family !== 'tracteur') return base;
  const trailer = activeTrailer();
  if (!trailer) return base;
  return {
    ...base,
    payloadKg: trailer.payloadKg,
    volumeM3: trailer.volumeM3,
    cargoCategories: trailer.cargoCategories,
    speedKmh: Math.min(base.speedKmh || 90, trailer.speedKmh || 90),
    trailerType: trailer.type,
    trailerFamily: trailer.family,
    combo: true
  };
}

function allowedCategories() {
  const list = vehicle().cargoCategories;
  return list && list.length ? new Set(list) : null;
}

function chooseDestination(from, used = new Set()) {
  const spec = vehicle();
  const family = spec.family || 'camionnette';
  let bands = family === 'tracteur'
    ? TRACTOR_DISTANCE_BANDS
    : family === 'benne'
      ? BENNE_DISTANCE_BANDS
      : family === 'frigorifique'
        ? FRIGO_DISTANCE_BANDS
        : family === 'betaillere'
          ? BETAILLERE_DISTANCE_BANDS
          : family === 'citerne'
            ? CITERNE_DISTANCE_BANDS
            : family === 'fourgon' ? FOURGON_DISTANCE_BANDS : VAN_DISTANCE_BANDS;

  if (spec.energy === 'electric') {
    const cap = Math.max(60, Math.round((spec.rangeKm || 300) * 0.85));
    bands = bands
      .map(band => ({ ...band, min: Math.min(band.min, cap), max: Math.min(band.max, cap) }))
      .filter(band => band.max > 20 && band.max > band.min);
    if (!bands.length) bands = [{ min: 20, max: cap, weight: 1 }];
  }

  /* Le réseau limite les pays de destination. La réputation donne un peu
     plus de poids aux longues distances sans jamais débloquer un pays. */
  const allowed = availableCountries(S.company);
  const continent = (S.company && S.company.continent) || 'europe';
  const pool = continentPool().filter(city => allowed.has(countryOfCity(city.name, continent)));
  if (!pool.length) return null;

  const reputation = reputationOf(S.company);
  const repFactor = (reputation - 50) / 100;
  const weightedBands = bands.map(band => ({
    value: band,
    weight: Math.max(0.15, band.weight * (1 + repFactor * (band.min >= 900 ? 1.2 : 0.35)))
  }));
  const band = weightedPick(weightedBands);
  for (let attempt = 0; attempt < 160; attempt += 1) {
    const candidate = pick(pool);
    if (!candidate || candidate.name === from.name || used.has(candidate.name)) continue;
    const distance = haversine(from.coords, candidate.coords) * 1.18;
    if (distance >= band.min * 0.85 && distance <= band.max * 1.15) {
      return { city: candidate, distanceKm: distance };
    }
  }

  /* Repli : les villes inutilisées les plus proches, pour que les continents
     peu denses (Afrique, Océanie) aient toujours plusieurs destinations. */
  const maxFallback = spec.energy === 'electric'
    ? Math.max(80, (spec.rangeKm || 300) * 0.9)
    : 2400;
  const candidates = pool
    .filter(candidate => candidate
      && candidate.name !== from.name
      && !used.has(candidate.name))
    .map(candidate => ({ city: candidate, distanceKm: haversine(from.coords, candidate.coords) * 1.18 }))
    .filter(item => item.distanceKm <= maxFallback)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const choices = candidates.slice(0, 4);
  if (choices.length) return pick(choices);
  return null;
}

/* Produits réellement transportables en citerne. */
const LIQUID_PRODUCTS = new Set([
  'Lait', 'Crème fraîche', 'Eau', 'Huile de tournesol', 'Jus d’orange',
  'Jus de pomme', 'Jus de raisin', 'Sirop', 'Vin rouge', 'Vinaigre',
  'Lait de corps'
]);

function buildOffer(from, destination, index) {
  const spec = vehicle();
  const categories = allowedCategories();
  let catalogue = categories
    ? PRODUCTS.filter(product => categories.has(product.category))
    : PRODUCTS;
  if ((spec.family || 'camionnette') === 'citerne') {
    const liquids = PRODUCTS.filter(product => LIQUID_PRODUCTS.has(product.name));
    if (liquids.length) catalogue = liquids;
  }
  const product = pick(catalogue) || PRODUCTS[0];
  const cargo = CARGO_TYPES.find(type => type.id === product.category) || CARGO_TYPES[0];

  /* Le poids est borné par la charge utile ET par le volume disponible. */
  const family = spec.family || 'camionnette';
  const heavyFamily = ['tracteur', 'benne', 'betaillere', 'citerne'].includes(family);
  const maxByVolume = product.density * spec.volumeM3;
  const cargoMax = heavyFamily ? spec.payloadKg * 0.9 : cargo.maxKg;
  const maxKg = Math.max(120, Math.min(cargoMax, spec.payloadKg, maxByVolume));
  let minKg = heavyFamily ? maxKg * 0.55 : Math.min(cargo.minKg, maxKg * 0.55);
  if (minKg >= maxKg) minKg = maxKg * 0.5;

  const step = maxKg < 4000 ? 10 : 100;
  const weightKg = Math.max(step, Math.round((minKg + Math.random() * (maxKg - minKg)) / step) * step);
  const volumeM3 = Math.min(spec.volumeM3, Math.max(1, Math.round(weightKg / product.density)));
  const distanceKm = Math.round(destination.distanceKm);

  const weightFactor = 0.6 + (weightKg / spec.payloadKg) * 0.8;
  const distanceFactor = distanceKm < 300 ? 1.12 : distanceKm > 1400 ? 0.92 : 1;
  const rateMultiplier = spec.combo
    ? 1.3
    : family === 'tracteur'
      ? 1.0
      : family === 'benne' ? 1.5
        : family === 'frigorifique' ? 1.4
          : family === 'betaillere' ? 1.4
            : family === 'citerne' ? 1.35
              : family === 'fourgon' ? 1.2 : 1.35;

  /* Destination nationale ou internationale : la zone débloquée, la
     réputation et l'agence de départ influencent le tarif. */
  const continent = (S.company && S.company.continent) || 'europe';
  const homeCountry = (S.company && S.company.country) || countryOfCity(from.name, continent);
  const toCountry = countryOfCity(destination.city.name, continent);
  const international = !!(homeCountry && toCountry && toCountry !== homeCountry);
  const zone = (international && zoneOfCountry(toCountry)) || null;
  const zoneId = zone ? zone.id : NATIONAL_ZONE;
  const zoneLabel = zone ? zone.label : 'Marché national';
  const zoneBonus = zoneRateBonus(zoneId);
  const agencyBonus = hubBonus(S.company, from.name);
  const reputationBonus = reputationRateMultiplier(reputationOf(S.company));
  const borderMinutes = international ? zoneBorderMinutes(zoneId) : 0;

  const rate = ECONOMY.baseRatePerKm * rateMultiplier
    * (1 + zoneBonus) * (1 + agencyBonus) * reputationBonus;
  const rawPrice = distanceKm * rate * weightFactor * cargo.multiplier * (product.value || 1) * distanceFactor;
  const minimum = spec.combo
    ? 300
    : family === 'tracteur'
      ? 450
      : family === 'benne' ? 250
        : family === 'frigorifique' ? 300
          : family === 'betaillere' ? 300
            : family === 'citerne' ? 350
              : family === 'fourgon' ? 180 : 120;
  const price = Math.max(minimum, Math.round(rawPrice / 10) * 10);

  const travelMin = (distanceKm / spec.speedKmh) * 60;
  const urgent = cargo.id === 'express';
  const buffer = urgent ? 30 + Math.random() * 60 : 90 + Math.random() * 180;
  const deadlineAt = S.gameMinutes + ECONOMY.loadingMinutes + travelMin + borderMinutes + buffer;

  let needs;
  if (spec.trailerType) needs = spec.trailerType;
  else if (spec.family === 'tracteur') needs = cargo.needs;
  else if (spec.family === 'benne') needs = spec.energy === 'electric' ? 'Benne électrique' : 'Benne';
  else if (spec.family === 'frigorifique') needs = spec.energy === 'electric' ? 'Frigorifique électrique' : 'Frigorifique';
  else if (spec.family === 'betaillere') needs = 'Bétaillère';
  else if (spec.family === 'citerne') needs = 'Citerne';
  else if (spec.family === 'fourgon') needs = spec.energy === 'electric' ? 'Fourgon électrique' : 'Fourgon';
  else needs = spec.energy === 'electric' ? 'Camionnette électrique' : 'Camionnette';

  const shipper = pickShipperFor(product.name);
  const shipperName = shipper ? shipper.name : 'Client';
  const shipperSector = shipper ? sectorOf(shipper) : '';
  const companyName = (S.company && S.company.name) || 'notre entreprise';
  const weightLabel = weightKg >= 1000
    ? `${(weightKg / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} t`
    : `${weightKg} kg`;
  const productLabel = product.name.toLowerCase();
  const receivedAt = S.gameMinutes;
  const expiresAt = receivedAt + REQUEST_TTL_MIN + Math.random() * REQUEST_TTL_JITTER;
  const borderLine = international
    ? `\nFormalités frontalières estimées : ${borderMinutes} min.`
    : '';
  const message = `Bonjour ${companyName},\n\nNous souhaitons expédier ${weightLabel} de ${productLabel} de ${from.name} à ${destination.city.name}.\n\nEnlèvement souhaité avant ${formatGameDateTime(deadlineAt)}.${borderLine}\nNous vous proposons ${formatMoney(price)} pour ce transport.\n\nCordialement,\n${shipperName}\nService expéditions`;

  return {
    id: uid(`offer${index}`),
    fromName: from.name,
    toName: destination.city.name,
    shipper: shipperName,
    shipperSector,
    zoneId,
    zoneLabel,
    international,
    borderMinutes,
    subject: `${weightLabel} de ${productLabel} — ${from.name} → ${destination.city.name}`,
    message,
    receivedAt,
    expiresAt,
    read: false,
    productName: product.name,
    productDensity: product.density,
    cargoId: cargo.id,
    cargoLabel: cargo.label,
    cargoIcon: cargo.icon,
    cargoNeeds: needs,
    weightKg,
    volumeM3,
    distanceKm,
    price,
    deadlineAt,
    travelMin,
    createdAt: S.gameMinutes,
    expired: false
  };
}

export function generateOffers(cityName = requestCity(), count = 18) {
  const from = cityByName(cityName);
  if (!from) return [];
  const now = S.gameMinutes;
  /* On ne garde que les demandes encore valables venant de cette ville. */
  S.offers = (S.offers || []).filter(offer =>
    offer.fromName === from.name && (Number(offer.expiresAt) || now + 1) > now
  );
  const target = Math.min(REQUEST_CAP, Math.max(1, count));
  let guard = 0;
  while (S.offers.length < target && guard < 80) {
    guard += 1;
    const destination = chooseDestination(from, new Set([from.name]));
    if (!destination) break;
    S.offers.push(buildOffer(from, destination, S.offers.length));
  }
  S.offers.sort((a, b) => a.distanceKm - b.distanceKm);
  S.selectedOfferId = null;
  if (!Number(S.nextRequestAt) || S.nextRequestAt < now) {
    S.nextRequestAt = now + REQUEST_INTERVAL_MIN;
  }
  requestsChanged();
  return S.offers;
}

export function ensureRequests() {
  const city = requestCity();
  if (!city) return;
  const now = S.gameMinutes;
  S.offers = Array.isArray(S.offers)
    ? S.offers.filter(offer =>
      (Number(offer.expiresAt) || now + 1) > now
      && offer.fromName === city
      && cleanMailText(offer)
    )
    : [];
  if (S.offers.length < 12) generateOffers(city, 18);
  if (!Number(S.nextRequestAt)) S.nextRequestAt = now + REQUEST_INTERVAL_MIN;
}

export function addRequests(count = 1) {
  const from = cityByName(requestCity());
  if (!from) return 0;
  let added = 0;
  for (let index = 0; index < count; index += 1) {
    if (S.offers.length >= REQUEST_CAP) break;
    const destination = chooseDestination(from, new Set([from.name]));
    if (!destination) break;
    S.offers.push(buildOffer(from, destination, S.offers.length));
    added += 1;
  }
  if (added) {
    S.offers.sort((a, b) => a.distanceKm - b.distanceKm);
    requestsChanged();
  }
  return added;
}

export function refuseRequest(id) {
  const offer = (S.offers || []).find(item => item.id === id);
  if (!offer) return false;
  S.offers = S.offers.filter(item => item.id !== id);
  toast(`Demande de ${offer.shipper} refusée.`, { icon: 'mail-x', tone: 'amber' });
  requestsChanged();
  return true;
}

/* Appelé par la boucle : expiration des demandes puis arrivée d'une nouvelle. */
export function tickRequests() {
  if (!S.started) return;
  const now = S.gameMinutes;
  const before = (S.offers || []).length;
  S.offers = (S.offers || []).filter(offer =>
    (Number(offer.expiresAt) || now + 1) > now && cleanMailText(offer)
  );
  let changed = S.offers.length !== before;

  if (!Number(S.nextRequestAt)) S.nextRequestAt = now + REQUEST_INTERVAL_MIN;
  if (now >= S.nextRequestAt) {
    if (S.offers.length < REQUEST_CAP && requestCity()) {
      addRequests(1);
      changed = false; /* addRequests s'occupe déjà du rafraîchissement */
    }
    S.nextRequestAt = now + REQUEST_INTERVAL_MIN + Math.random() * REQUEST_INTERVAL_JITTER;
  }
  if (changed) requestsChanged();
}

export function selectedOffer() {
  return S.offers.find(offer => offer.id === S.selectedOfferId) || null;
}

export function refreshOffers() {
  if (S.mission) {
    toast('Votre véhicule est déjà en mission.', { icon: 'truck', tone: 'amber' });
    return;
  }
  generateOffers(S.truck.city);
  toast(`${S.offers.length} offres de fret disponibles.`, { icon: 'package', tone: 'green' });
}

/* Retire les offres dont le délai de livraison est dépassé. */
export function tickMarket() {
  if (S.mission || !S.offers.length) return;
  const valid = S.offers.filter(offer => offer.deadlineAt > S.gameMinutes + 30);
  if (valid.length === S.offers.length) return;
  if (valid.length < 2) {
    generateOffers(S.truck.city);
    return;
  }
  S.offers = valid;
  if (!S.offers.some(offer => offer.id === S.selectedOfferId)) S.selectedOfferId = S.offers[0].id;
  if (typeof S.onChange === 'function') S.onChange();
}

export async function acceptOffer(offerId) {
  if (!S.truck) {
    toast('Achetez d’abord un véhicule dans Flotte.', { icon: 'truck', tone: 'amber' });
    return;
  }
  if (S.truck.family === 'tracteur' && !S.activeTrailerId) {
    toast('Attachez une remorque à votre tracteur avant d’accepter un fret.', {
      icon: 'truck', tone: 'amber'
    });
    return;
  }
  if (S.mission) {
    toast('Une mission est déjà en cours.', { icon: 'alert-triangle', tone: 'red' });
    return;
  }
  const offer = S.offers.find(item => item.id === offerId);
  if (!offer) return;
  if (offer.deadlineAt <= S.gameMinutes) {
    toast('Cette offre est expirée.', { icon: 'clock-alert', tone: 'red' });
    tickMarket();
    return;
  }

  const from = cityByName(offer.fromName);
  const to = cityByName(offer.toName);
  if (!from || !to) return;

  const speed = vehicle().speedKmh || 78;
  toast('Calcul de l’itinéraire…', { icon: 'route', tone: 'blue', ms: 1800 });
  const route = await loadRoute(from, to, speed);
  const distanceKm = Math.round(route.distanceKm);
  const travelMin = (distanceKm / speed) * 60;

  const realOffer = {
    ...offer,
    distanceKm,
    travelMin,
    deadlineAt: Math.max(offer.deadlineAt, S.gameMinutes + ECONOMY.loadingMinutes + travelMin + 30)
  };

  S.mission = {
    id: uid('mission'),
    offer: realOffer,
    route,
    departAt: S.gameMinutes + ECONOMY.loadingMinutes,
    arriveAt: S.gameMinutes + ECONOMY.loadingMinutes + travelMin,
    phase: 'loading',
    startedAt: S.gameMinutes
  };
  S.truck.status = 'loading';
  S.offers = (S.offers || []).filter(item => item.id !== offer.id);
  S.selectedOfferId = null;
  S.missionTab = 'active';
  S.routeFocused = false;

  drawMissionRoute();
  refreshTruckMarker();
  notify(
    'Mission acceptée',
    `${realOffer.fromName} → ${realOffer.toName} · ${realOffer.productName} · ${formatMoney(realOffer.price)}. Chargement jusqu’à ${formatGameDateTime(S.mission.departAt)}.`,
    'mission'
  );
  toast(`Mission acceptée · ${formatMoney(realOffer.price)}`, { icon: 'check', tone: 'green' });
  if (typeof S.onChange === 'function') S.onChange();
}

export function tickMissions() {
  if (!S.mission) return null;
  const mission = S.mission;

  if (mission.phase === 'loading' && S.gameMinutes >= mission.departAt) {
    mission.phase = 'driving';
    S.truck.status = 'driving';
    drawMissionRoute();
    refreshTruckMarker();
    notify(
      'Départ',
      `${mission.offer.fromName} → ${mission.offer.toName} · ${mission.offer.productName}. Arrivée estimée ${formatGameDateTime(mission.arriveAt)}.`,
      'truck'
    );
    if (typeof S.onChange === 'function') S.onChange();
    return 'departed';
  }

  if (mission.phase === 'driving') {
    updateTruckPosition();
    if (S.gameMinutes >= mission.arriveAt) {
      completeMission();
      return 'arrived';
    }
  }
  return null;
}

export function completeMission() {
  const mission = S.mission;
  if (!mission) return;
  const offer = mission.offer;

  const lateMinutes = Math.max(0, S.gameMinutes - offer.deadlineAt);
  const penaltyRatio = Math.min(ECONOMY.maxLatePenalty, (lateMinutes / 60) * ECONOMY.latePenaltyPerHour);
  const penalty = Math.round(offer.price * penaltyRatio);
  const costs = estimateMissionCost(offer);

  addTransaction(`Fret · ${offer.fromName} → ${offer.toName}`, offer.price, { icon: 'package' });
  if (penalty > 0) addTransaction('Pénalité de retard', -penalty, { icon: 'clock-alert' });
  const electric = S.truck.energy === 'electric';
  addTransaction(electric ? 'Recharge' : 'Carburant', -costs.fuel, { icon: electric ? 'battery-charging' : 'fuel' });
  addTransaction('Péages', -costs.tolls, { icon: 'route' });
  addTransaction('Chauffeur', -costs.driver, { icon: 'user-round' });

  S.totals.missions += 1;
  S.totals.km += offer.distanceKm;
  /* Une pièce par livraison, à dépenser dans la Boutique. */
  S.coins = (Number(S.coins) || 0) + 1;
  S.coinsEarned = (Number(S.coinsEarned) || 0) + 1;

  S.truck.city = offer.toName;
  S.truck.odoKm += offer.distanceKm;
  S.truck.fuelL = clamp(S.truck.fuelL - costs.liters, 0, S.truck.tankL);
  const trailer = activeTrailer();
  if (trailer) {
    trailer.city = offer.toName;
    trailer.odoKm = (Number(trailer.odoKm) || 0) + offer.distanceKm;
    trailer.wear = clamp((Number(trailer.wear) || 0) + (offer.distanceKm / 1000) * ECONOMY.wearPer1000Km, 0, 100);
    trailer.status = 'idle';
  }
  if (S.truck.fuelL < S.truck.tankL * 0.18) {
    const refill = S.truck.tankL - S.truck.fuelL;
    const refillCost = refill * (S.truck.energyPrice || ECONOMY.fuelPrice);
    addTransaction(electric ? 'Recharge complète' : 'Plein de carburant', -refillCost, { icon: electric ? 'battery-charging' : 'fuel' });
    S.truck.fuelL = S.truck.tankL;
  }
  S.truck.wear = clamp(S.truck.wear + (offer.distanceKm / 1000) * ECONOMY.wearPer1000Km, 0, 100);
  S.truck.status = 'idle';

  const net = offer.price - penalty - costs.fuel - costs.tolls - costs.driver;
  const reputationBefore = reputationOf(S.company);
  const reputationDelta = deliveryReputationDelta(lateMinutes);
  const reputationAfter = addReputation(S.company, reputationDelta);
  const record = {
    id: mission.id,
    fromName: offer.fromName,
    toName: offer.toName,
    productName: offer.productName,
    cargoLabel: offer.cargoLabel,
    cargoIcon: offer.cargoIcon,
    distanceKm: offer.distanceKm,
    price: offer.price,
    penalty,
    net,
    lateMinutes,
    reputationBefore,
    reputationDelta,
    reputationAfter,
    zoneId: offer.zoneId || NATIONAL_ZONE,
    zoneLabel: offer.zoneLabel || 'Marché national',
    arrivedAt: S.gameMinutes
  };
  S.history.unshift(record);
  if (S.history.length > 40) S.history.length = 40;

  S.mission = null;
  S.truck.status = 'idle';
  S.missionTab = 'active';
  S.routeFocused = false;
  drawMissionRoute();
  refreshTruckMarker();
  generateOffers(S.truck.city);

  notify(
    'Livraison effectuée',
    `${offer.fromName} → ${offer.toName} · ${offer.productName} · ${formatSignedMoney(net)} net.`,
    'money'
  );

  showDeliverySummary(record, offer);
  if (typeof S.onChange === 'function') S.onChange();
}

function showDeliverySummary(record, offer) {
  const late = record.lateMinutes > 0
    ? `<p class="text-[10px] font-semibold text-rose-600 mt-2">Livraison en retard de ${formatDuration(record.lateMinutes)} · pénalité ${formatMoney(record.penalty)}</p>`
    : `<p class="text-[10px] font-semibold text-emerald-700 mt-2">Livraison dans les délais.</p>`;
  const reputation = Number(record.reputationDelta) || 0;
  const reputationLine = `<div class="kv"><dt>Réputation</dt><dd class="${reputation >= 0 ? 'pos' : 'neg'}">${reputation >= 0 ? '+' : '−'}${Math.abs(reputation).toFixed(1)} · ${Math.round(record.reputationAfter || 0)}/100</dd></div>`;
  const image = productImage(offer.productName);

  openModal({
    title: 'Livraison effectuée',
    sub: `${offer.fromName} → ${offer.toName}`,
    body: `
      <div class="detail-hero">
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="text-[9px] font-bold uppercase tracking-wider text-slate-500">Revenu net</p>
            <p class="text-[26px] font-extrabold text-emerald-700 tabular-nums leading-none mt-1">${formatSignedMoney(record.net)}</p>
          </div>
          <div class="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center">
            <i data-lucide="check" class="w-5 h-5"></i>
          </div>
        </div>
        ${late}
      </div>
      <dl class="mt-3">
        <div class="kv"><dt>Marchandise</dt><dd class="flex items-center justify-end gap-2">${image ? `<img src="${image}" alt="" class="summary-thumb">` : ''}<span>${offer.productName || offer.cargoLabel}</span></dd></div>
        <div class="kv"><dt>Prix du fret</dt><dd class="pos">${formatMoney(record.price)}</dd></div>
        <div class="kv"><dt>Zone</dt><dd>${record.zoneLabel || 'Marché national'}</dd></div>
        <div class="kv"><dt>Distance</dt><dd>${record.distanceKm.toLocaleString('fr-FR')} km</dd></div>
        ${reputationLine}
        <div class="kv"><dt>${S.truck.energy === 'electric' ? 'Recharge' : 'Carburant'}</dt><dd class="neg">−${formatMoney(estimateMissionCost(offer).fuel)}</dd></div>
        <div class="kv"><dt>Péages + chauffeur</dt><dd class="neg">−${formatMoney(estimateMissionCost(offer).tolls + estimateMissionCost(offer).driver)}</dd></div>
        <div class="kv"><dt>Trésorerie</dt><dd>${formatMoney(S.money)}</dd></div>
      </dl>
    `,
    actions: [
      { label: 'Fermer', className: 'btn-dark' }
    ]
  });
}

export function missionProgress(mission = S.mission) {
  if (!mission) return 0;
  return clamp((S.gameMinutes - mission.departAt) / Math.max(1, mission.arriveAt - mission.departAt), 0, 1);
}

export function missionNetEstimate(offer) {
  return missionNet(offer);
}
