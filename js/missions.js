/* ============================================================
   Marché du fret : offres, acceptation, trajet, livraison.
   Une seule mission à la fois (un seul camion).
   ============================================================ */

import { S } from './store.js';
import { citiesOf } from './continents.js';
import { CARGO_TYPES, PRODUCTS, ECONOMY, VAN_DISTANCE_BANDS, FOURGON_DISTANCE_BANDS, TRACTOR_DISTANCE_BANDS, BENNE_DISTANCE_BANDS, FRIGO_DISTANCE_BANDS, BETAILLERE_DISTANCE_BANDS, CITERNE_DISTANCE_BANDS, TRUCK_MODEL } from './data.js';
import { familyOf as productFamilyOf, pickShipperFor, sectorOf } from './shippers.js';
import { fuelIndex, offerDemandMultiplier } from './market.js';
import { clientFidelity, recordClientDelivery } from './clients.js';
import { productFitsVehicle, productTransportClasses, vehicleFitsLoad, vehicleRequirementLabelForProduct } from './cargo-rules.js';
import {
  NATIONAL_ZONE, addReputation, availableCountries, countryOfCity,
  hubBonus, reputationOf, reputationRateMultiplier, zoneBorderMinutes, zoneOfCountry,
  zoneRateBonus
} from './network.js';
import { haversine, loadRoute } from './routing.js';
import {
  advanceMissionProgress, cancelPendingStop, ensureMissionProgress,
  startStop, stopPlanForSite
} from './mission-stops.js';
import { addTransaction, estimateMissionCost, maintenanceCost, missionNet } from './finance.js';
import { ensureSites, siteById, stationFuelPrice } from './sites.js';
import { notify, toast, openModal } from './feedback.js';
import { clamp, formatDuration, formatMoney, formatSignedMoney, formatTonnes, pick, uid, weightedPick, escapeHtml as esc } from './utils.js';
import { formatGameDateTime } from './clock.js';
import { productImage } from './product-images.js';
import { drawMissionRoute, refreshTruckMarker, updateTruckPosition } from './map.js';
import { instantFinishCoinCost } from './trip-cost.js';
import { ferryQuote } from './ferry.js';
import { trackDelivery, trackNegotiation } from './career.js';
import { recordCoinDelta } from './anti-cheat.js';

/* Demandes de fret reçues par mail : quelques offres par camion. */
export const REQUEST_CAP = 120;
export const OFFERS_PER_TRUCK = 8;
export const PUBLIC_MARKET_TARGET = 12;
const PRODUCTS_BY_NAME = new Map(PRODUCTS.map(product => [product.name, product]));
const REQUEST_TTL_MIN = 8;
const REQUEST_TTL_JITTER = 6;
const REQUEST_INTERVAL_MIN = 0.3;
const REQUEST_INTERVAL_JITTER = 0.5;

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

export function trailerForTruck(truck) {
  if (!truck) return null;
  const driver = (S.drivers || []).find(item => item.tractorId === truck.id);
  if (driver && driver.trailerId) {
    return (S.trailers || []).find(item => item.id === driver.trailerId) || null;
  }
  if (S.activeVehicleId === truck.id && S.activeTrailerId) {
    return (S.trailers || []).find(item => item.id === S.activeTrailerId) || null;
  }
  return null;
}

export function vehicleForTruck(truck) {
  const base = truck || TRUCK_MODEL;
  if (base.family !== 'tracteur') return base;
  const trailer = trailerForTruck(base);
  if (!trailer) return null;
  return {
    ...base,
    payloadKg: trailer.payloadKg,
    volumeM3: trailer.volumeM3,
    cargoCategories: trailer.cargoCategories,
    speedKmh: Math.min(base.speedKmh || 90, trailer.speedKmh || 90),
    trailerType: trailer.type,
    trailerFamily: trailer.family,
    trailerId: trailer.id,
    combo: true
  };
}

function chooseDestination(from, spec, used = new Set()) {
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

/* Un produit ne peut être proposé que si le véhicule attelé peut
   réellement le transporter (benne pour le vrac, citerne pour les
   liquides, bétaillère pour les animaux, frigo pour le frais…). */
export function productAllowedForTruck(product, truck) {
  const spec = vehicleForTruck(truck);
  return !!spec && productFitsVehicle(product, spec);
}

function orderWeightBand(product, cargo) {
  const classes = productTransportClasses(product);
  if (classes.includes('liquid')) return [2000, 24000];
  if (classes.includes('bulk')) return [3000, 24000];
  return ({
    express: [20, 3000],
    fragile: [100, 8000],
    frais: [300, 20000],
    adr: [500, 18000],
    animaux: [2000, 20000],
    hors_gabarit: [1000, 20000],
    palettes: [500, 22000]
  })[cargo.id] || [200, 20000];
}

function buildOffer(from, destination, index, truck, driver = null, trailer = null, options = {}) {
  const spec = options.spec || (truck ? vehicleForTruck(truck) : null);
  if (!spec) return null;
  const catalogue = options.product ? [] : PRODUCTS.filter(product => productFitsVehicle(product, spec));
  if (!options.product && !catalogue.length) return null;
  const product = options.product || pick(catalogue);
  if (!product) return null;
  const cargo = CARGO_TYPES.find(type => type.id === product.category) || CARGO_TYPES[0];

  /* Le client commande une quantité précise. Elle peut être petite ou
     proche de la capacité du véhicule qui reçoit l'offre ; le joueur
     pourra ensuite choisir n'importe quel véhicule compatible. */
  const family = spec.family || 'camionnette';
  const band = orderWeightBand(product, cargo);
  const maxByVolume = product.density * spec.volumeM3 * 0.9;
  const maxKg = Math.max(50, Math.min(band[1], spec.payloadKg * 0.92, maxByVolume));
  let minKg = Math.min(band[0], maxKg * 0.6);
  if (minKg >= maxKg) minKg = maxKg * 0.5;

  const step = maxKg < 4000 ? 10 : 100;
  const weightKg = Math.max(step, Math.round((minKg + Math.random() * (maxKg - minKg)) / step) * step);
  const volumeM3 = Math.min(spec.volumeM3, Math.max(1, Math.round(weightKg / product.density)));
  const distanceKm = Math.round(destination.distanceKm);

  const weightFactor = 0.55 + Math.min(1, weightKg / 12000) * 0.9;
  const distanceFactor = distanceKm < 300 ? 1.05 : distanceKm > 1200 ? 1.02 : 1;
  const rateMultiplier = spec.combo
    ? 1.3
    : family === 'tracteur'
      ? 1.0
      : family === 'benne' ? 1.5
        : family === 'frigorifique' ? 1.4
          : family === 'betaillere' ? 1.4
            : family === 'citerne' ? 1.35
              : family === 'fourgon' ? 1.2 : 1.35;

  /* Forfait fixe par mission : il couvre le chargement, la mise à quai et
     l'immobilisation du véhicule. Il rend aussi les courtes distances
     rentables sans gonfler artificiellement le prix au kilomètre. */
  const fixedFee = spec.combo
    ? 160
    : family === 'tracteur' ? 130
      : family === 'benne' ? 70
        : family === 'frigorifique' ? 80
          : family === 'betaillere' ? 80
            : family === 'citerne' ? 90
              : family === 'fourgon' ? 50 : 30;

  /* Destination nationale ou internationale : la zone débloquée, la
     réputation et l'agence de départ influencent le tarif. */
  const continent = (S.company && S.company.continent) || 'europe';
  const homeCountry = (S.company && S.company.country) || countryOfCity(from.name, continent);
  const fromCountry = countryOfCity(from.name, continent);
  const toCountry = countryOfCity(destination.city.name, continent);
  const international = !!(homeCountry && toCountry && toCountry !== homeCountry);
  const ferry = ferryQuote({ fromCountry, toCountry, family: spec.family });
  const zone = (international && zoneOfCountry(toCountry)) || null;
  const zoneId = zone ? zone.id : NATIONAL_ZONE;
  const zoneLabel = zone ? zone.label : 'Marché national';
  const zoneBonus = zoneRateBonus(zoneId);
  const agencyBonus = hubBonus(S.company, from.name);
  const reputationBonus = reputationRateMultiplier(reputationOf(S.company));
  const borderMinutes = international ? zoneBorderMinutes(zoneId) : 0;
  const demandMultiplier = offerDemandMultiplier(toCountry, productFamilyOf(product.name));

  const rate = ECONOMY.baseRatePerKm * rateMultiplier
    * (1 + zoneBonus) * (1 + agencyBonus) * reputationBonus;
  /* Les marchandises à forte valeur restent mieux payées, mais leur effet
     est compressé pour éviter des missions à 8-10 €/km. */
  const productValue = Math.sqrt(Math.max(0.5, Number(product.value) || 1));
  const marketMultiplier = clamp(
    cargo.multiplier * productValue * demandMultiplier,
    0.8,
    2.6
  );
  const rawPrice = distanceKm * rate * weightFactor * marketMultiplier
    * distanceFactor + fixedFee;
  const minimum = spec.combo
    ? 650
    : family === 'tracteur'
      ? 550
      : family === 'benne' ? 280
        : family === 'frigorifique' ? 320
          : family === 'betaillere' ? 320
            : family === 'citerne' ? 350
              : family === 'fourgon' ? 230 : 150;
  /* La traversée est refacturée au client : une mission courte avec ferry
     ne doit pas devenir déficitaire. */
  const ferrySurcharge = ferry ? ferry.cost : 0;
  const basePrice = Math.max(
    minimum + ferrySurcharge,
    Math.round((rawPrice + ferrySurcharge) / 10) * 10
  );
  const travelMin = (distanceKm / spec.speedKmh) * 60;
  const urgent = cargo.id === 'express';
  const buffer = urgent ? 30 + Math.random() * 60 : 90 + Math.random() * 180;
  const deadlineAt = S.gameMinutes + ECONOMY.loadingMinutes + travelMin + borderMinutes
    + (ferry ? ferry.minutes : 0) + buffer;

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
  const fidelity = S.company ? clientFidelity(S.company, shipperName) : 0;
  const price = Math.max(minimum + ferrySurcharge, Math.round((basePrice * (1 + fidelity)) / 10) * 10);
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
  const ferryLine = ferry
    ? `\n${ferry.label} : ${formatDuration(ferry.minutes)} · frais ${formatMoney(ferry.cost)}.`
    : '';
  const message = `Bonjour ${companyName},\n\nNous souhaitons expédier ${weightLabel} de ${productLabel} de ${from.name} à ${destination.city.name}.\n\nEnlèvement souhaité avant ${formatGameDateTime(deadlineAt)}.${borderLine}${ferryLine}\nNous vous proposons ${formatMoney(price)} pour ce transport.\n\nCordialement,\n${shipperName}\nService expéditions`;

  return {
    id: uid(`offer${index}`),
    truckId: truck ? truck.id : null,
    truckLabel: truck ? `${truck.brand} ${truck.model}` : '',
    truckPlate: truck ? truck.plate || '' : '',
    truckCity: truck ? truck.city || '' : from.name,
    truckFamily: truck ? truck.family || '' : '',
    trailerId: trailer ? trailer.id : null,
    driverId: driver ? driver.id : null,
    driverName: driver ? driver.name : '',
    fromName: from.name,
    toName: destination.city.name,
    shipper: shipperName,
    shipperSector,
    clientFidelity: fidelity,
    basePrice,
    initialPrice: price,
    negotiationAttempts: 0,
    negotiationRounds: 0,
    counterPrice: 0,
    counterPercent: 0,
    zoneId,
    zoneLabel,
    international,
    fromCountry,
    toCountry,
    ferry,
    borderMinutes,
    subject: `${weightLabel} de ${productLabel} — ${from.name} → ${destination.city.name}`,
    message,
    receivedAt,
    expiresAt,
    read: false,
    productName: product.name,
    productDensity: product.density,
    /* Le client précise le type de véhicule attendu et la quantité exacte.
       Le joueur reste libre de prendre plus grand s'il le souhaite. */
    vehicleNeeds: vehicleRequirementLabelForProduct(product),
    minPayloadKg: weightKg,
    minVolumeM3: volumeM3,
    cargoId: cargo.id,
    cargoLabel: cargo.label,
    cargoIcon: cargo.icon,
    cargoNeeds: needs,
    weightKg,
    volumeM3,
    distanceKm,
    price,
    demandMultiplier,
    deadlineAt,
    travelMin,
    createdAt: S.gameMinutes,
    expired: false
  };
}

/* Profils de véhicules utilisés pour le marché ouvert. Ces offres ne
   dépendent d'aucun camion : elles restent visibles même sans flotte. */
function publicMarketProfiles() {
  const base = { energy: 'diesel', combo: false, tankL: 400 };
  return [
    { ...base, id: 'marche-camionnette', family: 'camionnette', payloadKg: 800, volumeM3: 6, speedKmh: 100 },
    { ...base, id: 'marche-fourgon', family: 'fourgon', payloadKg: 2000, volumeM3: 14, speedKmh: 90 },
    {
      ...base, id: 'marche-semi', family: 'tracteur',
      trailerType: 'Semi-remorque tautliner', payloadKg: 24000, volumeM3: 80, speedKmh: 90
    },
    { ...base, id: 'marche-frigo', family: 'frigorifique', payloadKg: 18000, volumeM3: 60, speedKmh: 85 },
    { ...base, id: 'marche-benne', family: 'benne', payloadKg: 20000, volumeM3: 30, speedKmh: 75 },
    { ...base, id: 'marche-citerne', family: 'citerne', payloadKg: 26000, volumeM3: 26, speedKmh: 80 },
    {
      ...base, id: 'marche-betaillere', family: 'tracteur',
      trailerType: 'Bétaillère classe A', payloadKg: 17500, volumeM3: 30, speedKmh: 90
    }
  ];
}

function buildPublicOffer() {
  if (!S.company) return null;
  const continent = S.company.continent || 'europe';
  const from = cityByName(S.company.homeCity) || citiesOf(continent)[0];
  if (!from) return null;
  const profiles = publicMarketProfiles();
  const seq = Math.max(0, Number(S.publicMarketSeq) || 0);
  const profile = profiles[seq % profiles.length];
  S.publicMarketSeq = seq + 1;
  const catalogue = PRODUCTS.filter(product => productFitsVehicle(product, profile));
  if (!catalogue.length) return null;
  /* Priorité aux catégories et aux produits encore absents du marché
     ouvert, pour éviter les doublons et montrer du frais, de l'ADR, etc. */
  const present = new Set((S.offers || [])
    .filter(offer => offer.publicMarket)
    .map(offer => offer.cargoId));
  const missing = CARGO_TYPES.map(type => type.id).filter(id => !present.has(id));
  const usedProducts = new Set((S.offers || [])
    .filter(offer => offer.publicMarket)
    .map(offer => offer.productName));
  const unique = catalogue.filter(product => !usedProducts.has(product.name));
  const source = unique.length ? unique : catalogue;
  const preferred = missing.length
    ? source.filter(product => missing.includes(product.category))
    : [];
  const product = pick(preferred.length ? preferred : source);
  const used = new Set((S.offers || [])
    .filter(offer => offer.publicMarket && offer.fromName === from.name)
    .map(offer => offer.toName));
  const destination = chooseDestination(from, profile, used);
  if (!destination) return null;
  const pseudoTruck = {
    id: null, brand: '', model: '', plate: '', city: from.name, family: profile.family
  };
  const offer = buildOffer(
    from, destination, (S.offers || []).length, pseudoTruck, null, null,
    { spec: profile, product }
  );
  if (!offer) return null;
  offer.publicMarket = true;
  offer.truckId = null;
  offer.truckLabel = 'Marché ouvert';
  offer.truckPlate = '';
  offer.truckCity = from.name;
  offer.truckFamily = profile.family;
  offer.driverId = null;
  offer.driverName = '';
  return offer;
}

/* Maintient un marché ouvert, indépendant des camions possédés. */
export function ensurePublicMarket() {
  if (!S.company) return 0;
  S.offers = Array.isArray(S.offers) ? S.offers : [];
  let count = S.offers.filter(offer => offer.publicMarket).length;
  let added = 0;
  let guard = 0;
  while (count < PUBLIC_MARKET_TARGET
    && S.offers.length < REQUEST_CAP
    && guard < PUBLIC_MARKET_TARGET * 2) {
    guard += 1;
    const offer = buildPublicOffer();
    if (!offer) break;
    S.offers.push(offer);
    count += 1;
    added += 1;
  }
  return added;
}

/* Un contrat est valide tant que le véhicule peut le transporter :
   classe de produit compatible, charge utile suffisante et volume suffisant. */
export function offerCompatibleWithTruck(offer, truck, knownSpec = null) {
  if (!offer || !truck) return false;
  const product = PRODUCTS_BY_NAME.get(offer.productName);
  if (!product) return false;
  const spec = knownSpec || vehicleForTruck(truck);
  if (!spec || !productFitsVehicle(product, spec)) return false;
  return vehicleFitsLoad(spec, offer.weightKg, offer.volumeM3);
}

function driverForTruck(truck) {
  if (!truck) return null;
  return (S.drivers || []).find(driver => driver.tractorId === truck.id) || null;
}

export function offersForTruck(truckId) {
  return (S.offers || []).filter(offer => offer.truckId === truckId);
}

export function missionForTruck(truckId) {
  return (S.missions || []).find(mission => mission.truckId === truckId) || null;
}

/* ─────────────── Carburant ─────────────── */

const FUEL_RESERVE_RATIO = 0.05;
/* Le plein étant automatique, le chauffeur accepte un détour plus large
   qu'un arrêt demandé à la main pour ne jamais tomber en panne. */
const AUTO_FUEL_MAX_DETOUR_KM = 40;

function fuelStationMinutes(liters, electric = false) {
  const minutes = Math.max(8, Math.round(8 + (Number(liters) || 0) * 0.05));
  /* Une recharge électrique ne doit jamais dépasser 10 minutes de jeu. */
  return Math.min(electric ? 10 : 20, minutes);
}

function energyPriceFor(truck, site) {
  return truck.energy === 'electric'
    ? (Number(truck.energyPrice) || 0.28)
    : stationFuelPrice(site);
}

/* Consommation réelle jusqu'au kilomètre donné. */
function consumeMissionFuel(mission) {
  const truck = (S.fleet || []).find(item => item.id === mission.truckId);
  if (!truck || !mission.route) return;
  const perKm = (Number(truck.lPer100) || 25) / 100;
  const driven = Number.isFinite(Number(mission.distanceDrivenKm))
    ? Number(mission.distanceDrivenKm)
    : (Number(mission.routeKm) || 0);
  const target = Math.max(0, driven) * perKm;
  const burned = Number(mission.fuelBurnedLiters) || 0;
  const delta = Math.max(0, target - burned);
  if (delta > 0.0001) {
    const before = Number(truck.fuelL) || 0;
    truck.fuelL = clamp(before - delta, 0, Number(truck.tankL) || 0);
    mission.fuelBurnedLiters = target;
    if (before > 0.5 && truck.fuelL <= 0.01 && !mission.fuelOutageNotified) {
      mission.fuelOutageNotified = true;
      notify(
        'Carburant épuisé',
        `${truck.brand} ${truck.model} n’a plus de carburant. Le chauffeur appelle une assistance.`,
        'alert'
      );
    }
  }
  /* Secours fiable : si le réservoir est vide et qu'aucune station n'a
     pu être planifiée, le chauffeur fait appel à une assistance routière
     plutôt que de rester bloqué. */
  if (!mission.stop && mission.phase === 'driving'
    && Number(truck.fuelL) <= 0.01
    && (Number(mission.routeKm) || 0) < (Number(mission.route.distanceKm) || 0) - 1) {
    startEmergencyFuelStop(mission, truck);
  }
}

/* Arrêt d'urgence synthétique, au point exact où le camion se trouve.
   Le carburant est facturé plus cher qu'en station, avec un forfait
   d'intervention, mais la mission ne reste jamais bloquée. */
function startEmergencyFuelStop(mission, truck) {
  if (!mission || mission.stop || mission.phase !== 'driving') return false;
  const km = Math.max(0, Number(mission.routeKm) || 0);
  const serviceMinutes = 35;
  const plan = {
    siteId: 'emergency_fuel',
    siteName: 'Assistance carburant',
    city: 'Sur la route',
    kind: 'station',
    km,
    detourKm: 0,
    detourMinutes: 0,
    serviceMinutes,
    rejoinKm: km,
    connectorKm: 0,
    connectorMinutes: 0,
    totalMinutes: serviceMinutes,
    kmAhead: 0
  };
  startStop(mission, plan, S.gameMinutes);
  if (!mission.stop) return false;
  mission.stop.emergency = true;
  mission.stop.autoFuel = true;
  mission.stop.autoFuelLiters = Number(truck.tankL) || 0;
  mission.nextFuelCheckAt = 0;
  notify(
    'Assistance carburant',
    `${truck.brand} ${truck.model} est dépanné sur la route. Le plein d’urgence est majoré et immobilise le camion ${serviceMinutes} min.`,
    'alert'
  );
  return true;
}

/* Reproduit le plein Euro Coach : plein en ville avant départ si le
   niveau est insuffisant, sinon arrêt automatique à une station sur la
   route, avec durée de pompe et prix de la station. */
function planMissionFuel(mission, truck) {
  if (!mission || !truck || !mission.route) return;
  const tank = Math.max(1, Number(truck.tankL) || 1);
  const perKm = (Number(truck.lPer100) || 25) / 100;
  const reserve = tank * FUEL_RESERVE_RATIO;
  const totalNeeded = mission.route.distanceKm * perKm + reserve;
  if ((Number(truck.fuelL) || 0) >= totalNeeded) return;

  ensureSites();
  const currentStation = (S.sites || []).find(site =>
    site.kind === 'station' && site.city === truck.city
  );

  /* 1. Plein en ville avant le départ. */
  if (currentStation) {
    const missing = Math.min(tank - (Number(truck.fuelL) || 0), totalNeeded - (Number(truck.fuelL) || 0));
    if (missing > 0.1) {
      const price = energyPriceFor(truck, currentStation);
      const available = Math.max(0, Number(S.money) || 0);
      /* Si la trésorerie ne couvre pas tout le plein, le chauffeur prend
         ce qu'il peut : le reste sera complété en route. */
      const liters = Math.min(missing, available / Math.max(0.01, price));
      if (liters > 0.5) {
        const cost = Math.max(1, Math.round(liters * price));
        addTransaction(`Plein avant départ · ${currentStation.name}`, -cost, { icon: 'fuel' });
        truck.fuelL = clamp((Number(truck.fuelL) || 0) + liters, 0, tank);
        mission.fuelPrepaid = (Number(mission.fuelPrepaid) || 0) + cost;
        const minutes = fuelStationMinutes(liters, truck.energy === 'electric');
        /* Le plein se fait pendant le chargement quand c'est possible :
           on ne rajoute que le temps de pompe qui dépasse le chargement. */
        const readyAt = (Number(S.gameMinutes) || 0) + minutes;
        const delay = Math.max(0, readyAt - (Number(mission.departAt) || readyAt));
        mission.departAt += delay;
        mission.arriveAt += delay;
        notify(
          'Plein avant départ',
          `${truck.brand} ${truck.model} · ${Math.round(liters)} L à ${currentStation.name} (${currentStation.city}) · ${formatMoney(cost)}.`,
          'fleet'
        );
      }
    }
    if ((Number(truck.fuelL) || 0) >= totalNeeded - 0.1) return;
  }

  /* 2. Plein automatique sur la route, à la station la plus lointaine
        encore accessible avec la réserve. */
  planRouteFuelStop(mission, truck);
}

/* Planifie un plein automatique sur la portion de route restante.
   Peut être appelé plusieurs fois : après chaque arrêt, on vérifie s'il
   faut un nouveau plein pour terminer la mission. */
function planRouteFuelStop(mission, truck, force = false) {
  if (!mission || !truck || !mission.route || mission.stop) return false;
  const now = Number(S.gameMinutes) || 0;
  /* Évite de rescanner tout le réseau à chaque tick : une vérification
     toutes les 5 minutes de jeu suffit largement à anticiper une panne. */
  if (!force && Number(mission.nextFuelCheckAt) > now) return false;
  mission.nextFuelCheckAt = now + 5;
  const tank = Math.max(1, Number(truck.tankL) || 1);
  const perKm = (Number(truck.lPer100) || 25) / 100;
  const reserve = tank * FUEL_RESERVE_RATIO;
  const routeKm = Number(mission.routeKm) || 0;
  const fuel = Number(truck.fuelL) || 0;
  const remainingKm = Math.max(0, mission.route.distanceKm - routeKm);
  if (remainingKm < 1) return false;
  if (fuel >= remainingKm * perKm + reserve) return false;

  ensureSites();
  const candidates = [];
  for (const site of S.sites || []) {
    if (site.kind !== 'station') continue;
    const plan = stopPlanForSite(mission, site, S.gameMinutes, AUTO_FUEL_MAX_DETOUR_KM);
    if (!plan) continue;
    /* Le détour et le raccordement comptent aussi dans le carburant
       nécessaire pour atteindre la station. */
    const toStationKm = Math.max(0, plan.km - routeKm) + (Number(plan.detourKm) || 0);
    if (toStationKm * perKm > fuel - reserve) continue;
    candidates.push({ site, plan });
  }
  candidates.sort((a, b) => b.plan.km - a.plan.km);
  const chosen = candidates[0];
  if (!chosen) {
    if (!mission.fuelNoStopNotified) {
      mission.fuelNoStopNotified = true;
      notify(
        'Carburant insuffisant',
        `Aucune station accessible sur la route de ${mission.offer.fromName} → ${mission.offer.toName}. Le chauffeur demandera une assistance si nécessaire.`,
        'alert'
      );
    }
    /* Plus aucune station accessible : le chauffeur anticipe et appelle
       l'assistance avant de tomber réellement en panne. */
    if (fuel <= tank * 0.12) startEmergencyFuelStop(mission, truck);
    return false;
  }

  const { site, plan } = chosen;
  const fuelAtStop = Math.max(0, fuel - (Math.max(0, plan.km - routeKm) + (Number(plan.detourKm) || 0)) * perKm);
  const remainingAfter = Math.max(0, mission.route.distanceKm - plan.rejoinKm);
  const target = Math.min(tank, (remainingAfter + (Number(plan.connectorKm) || 0)) * perKm + reserve);
  const liters = Math.max(0.1, target - fuelAtStop);
  plan.serviceMinutes = fuelStationMinutes(liters, truck.energy === 'electric');
  plan.totalMinutes = plan.detourMinutes + plan.serviceMinutes + plan.connectorMinutes;
  startStop(mission, plan, S.gameMinutes);
  if (!mission.stop) return false;
  mission.stop.autoFuel = true;
  mission.stop.autoFuelLiters = liters;
  mission.fuelNoStopNotified = false;
  notify(
    'Plein automatique prévu',
    `${truck.brand} ${truck.model} s’arrêtera à ${site.name} (${site.city}) pour ${Math.round(liters)} L.`,
    'fleet'
  );
  return true;
}

/* ─────────────── Arrêts en cours de mission ─────────────── */

export function availableMissionStops(mission = playerMission()) {
  if (!mission || !mission.route || mission.stop) return [];
  ensureSites();
  const now = S.gameMinutes;
  ensureMissionProgress(mission, now);
  const plans = [];
  for (const site of S.sites || []) {
    /* Le carburant est géré automatiquement par le chauffeur. Seuls les
       garages restent programmables à la main pour les réparations. */
    if (site.kind !== 'garage') continue;
    const plan = stopPlanForSite(mission, site, now);
    if (plan) plans.push(plan);
  }
  return plans.sort((a, b) => a.km - b.km).slice(0, 10);
}

export function scheduleMissionStop(missionId, siteId) {
  const mission = (S.missions || []).find(item => item.id === missionId);
  if (!mission) return false;
  if (mission.phase !== 'driving') {
    toast('Le camion doit déjà rouler pour prévoir un arrêt.', { icon: 'route', tone: 'amber' });
    return false;
  }
  if (mission.stop) {
    toast('Un arrêt est déjà prévu sur cette mission.', { icon: 'clock', tone: 'amber' });
    return false;
  }
  ensureSites();
  const site = siteById(siteId);
  if (!site) return false;
  if (site.kind === 'station') {
    toast('Le ravitaillement est automatique : le chauffeur gère seul ses pleins.', {
      icon: 'fuel', tone: 'amber'
    });
    return false;
  }
  const plan = stopPlanForSite(mission, site, S.gameMinutes);
  if (!plan) {
    toast('Ce garage n’est plus devant le camion.', {
      icon: 'map', tone: 'amber'
    });
    return false;
  }
  const truck = (S.fleet || []).find(item => item.id === mission.truckId);

  startStop(mission, plan, S.gameMinutes);
  notify(
    'Arrêt programmé',
    `${truck ? `${truck.brand} ${truck.model}` : 'Le camion'} s’arrêtera à ${plan.siteName} (${plan.city}) dans ${Math.round(plan.kmAhead)} km.`,
    'mission'
  );
  toast(
    `Arrêt prévu à ${plan.siteName} · ${Math.round(plan.kmAhead)} km · reprise plus loin sur la route`,
    { icon: 'wrench', tone: 'blue' }
  );
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function cancelMissionStop(missionId) {
  const mission = (S.missions || []).find(item => item.id === missionId);
  if (!mission) return false;
  if (mission.stop && mission.stop.autoFuel) {
    toast('Arrêt carburant automatique : il ne peut pas être annulé.', { icon: 'fuel', tone: 'amber' });
    return false;
  }
  if (!cancelPendingStop(mission, S.gameMinutes)) return false;
  notify('Arrêt annulé', 'Le camion poursuit sa mission sans s’arrêter.', 'mission');
  toast('Arrêt annulé · la mission continue.', { icon: 'route', tone: 'amber' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

function applyMissionStopService(mission, stop) {
  const truck = (S.fleet || []).find(item => item.id === mission.truckId);
  const site = siteById(stop.siteId);
  if (!truck) return;
  /* Le carburant consommé jusqu'à l'arrêt est déduit avant le plein. */
  consumeMissionFuel(mission);
  /* Après un arrêt, on réévalue tout de suite le carburant restant. */
  mission.nextFuelCheckAt = 0;

  /* Assistance routière : plein d'urgence au prix majoré, sans station. */
  if (stop.emergency) {
    const electric = truck.energy === 'electric';
    const unit = electric ? 'kWh' : 'L';
    const basePrice = electric
      ? (Number(truck.energyPrice) || 0.28)
      : (Number(ECONOMY.fuelPrice) || 1.78) * fuelIndex();
    const price = basePrice * 1.35;
    const tank = Number(truck.tankL) || 0;
    const missing = Math.max(0, tank - (Number(truck.fuelL) || 0));
    const callout = 150;
    const cost = Math.max(1, Math.round(missing * price + callout));
    addTransaction(
      `${electric ? 'Recharge' : 'Plein'} d’urgence · assistance routière`,
      -cost,
      { icon: electric ? 'battery-charging' : 'fuel' }
    );
    truck.fuelL = tank;
    stop.cost = cost;
    stop.result = `Assistance · ${Math.round(missing)} ${unit} · ${formatMoney(cost)}`;
    notify(
      'Assistance carburant',
      `${truck.brand} ${truck.model} a été ravitaillé sur la route · ${formatMoney(cost)}. Le camion repart vers la destination.`,
      'fleet'
    );
    return;
  }

  if (!site) {
    stop.result = 'Site introuvable';
    return;
  }

  if (site.kind === 'garage') {
    const cost = maintenanceCost(truck);
    if ((Number(S.money) || 0) >= cost) {
      addTransaction(`Entretien en route · ${site.name}`, -cost, { icon: 'wrench' });
      truck.wear = 0;
      truck.lastServiceKm = truck.odoKm;
      stop.cost = cost;
      stop.result = `Révision · ${formatMoney(cost)}`;
      notify(
        'Garage en route',
        `${truck.brand} ${truck.model} révisé à ${site.city} · ${formatMoney(cost)}. Le camion repart vers la destination sans revenir au point d’arrêt.`,
        'fleet'
      );
    } else {
      stop.cost = 0;
      stop.result = 'Révision non financée';
      notify(
        'Garage en route',
        `${truck.brand} ${truck.model} n’a pas été révisé à ${site.city} : trésorerie insuffisante.`,
        'fleet'
      );
    }
    return;
  }

  const tank = Number(truck.tankL) || 0;
  const perKm = (Number(truck.lPer100) || 25) / 100;
  const reserve = tank * FUEL_RESERVE_RATIO;
  let targetLiters = tank;
  if (stop.autoFuel) {
    const remainingKm = Math.max(0, mission.route.distanceKm - (Number(stop.rejoinKm) || stop.km));
    targetLiters = Math.min(tank, (remainingKm + (Number(stop.connectorKm) || 0)) * perKm + reserve);
  }
  const missing = Math.max(0, targetLiters - (Number(truck.fuelL) || 0));
  if (missing < 0.5) {
    stop.cost = 0;
    stop.result = 'Réservoir déjà plein';
    return;
  }
  const electric = truck.energy === 'electric';
  const unit = electric ? 'kWh' : 'L';
  const price = energyPriceFor(truck, site);
  const fullCost = missing * price;
  const available = Math.max(0, Number(S.money) || 0);
  const liters = available >= fullCost ? missing : Math.min(missing, available / price);
  if (liters < 0.5) {
    stop.cost = 0;
    stop.result = 'Plein impossible : fonds insuffisants';
    notify('Station en route', `${truck.brand} ${truck.model} n’a pas pu faire le plein à ${site.city}.`, 'fleet');
    return;
  }
  const cost = Math.max(1, Math.round(liters * price));
  addTransaction(`${electric ? 'Recharge' : 'Plein'} en route · ${site.name}`, -cost, {
    icon: electric ? 'battery-charging' : 'fuel'
  });
  truck.fuelL = clamp((Number(truck.fuelL) || 0) + liters, 0, tank);
  mission.fuelPrepaid = (Number(mission.fuelPrepaid) || 0) + cost;
  stop.cost = cost;
  stop.result = `${electric ? 'Recharge' : 'Plein'} · ${Math.round(liters)} ${unit} · ${formatMoney(cost)}`;
  notify(
    'Station en route',
    `${truck.brand} ${truck.model} a ${electric ? 'rechargé' : 'fait le plein'} à ${site.city} · ${formatMoney(cost)}. Le camion repart vers la destination sans revenir au point d’arrêt.`,
    'fleet'
  );
}

export function playerMission() {
  return (S.missions || [])[0] || null;
}

export function availableTrucks() {
  return (S.fleet || []).filter(truck =>
    truck.status !== 'maintenance'
    && truck.status !== 'transfer'
    && !missionForTruck(truck.id)
  );
}

/* Génère ou complète les offres d'un camion précis. */
export function generateOffersForTruck(truck, count = OFFERS_PER_TRUCK) {
  if (!truck || missionForTruck(truck.id)) return [];
  if (truck.status === 'maintenance' || truck.status === 'transfer') {
    S.offers = (S.offers || []).filter(offer => offer.truckId !== truck.id);
    return [];
  }
  const from = cityByName(truck.city);
  if (!from) return [];
  const spec = vehicleForTruck(truck);
  const driver = driverForTruck(truck);
  const trailer = trailerForTruck(truck);
  const now = S.gameMinutes;
  const others = (S.offers || []).filter(offer => offer.truckId !== truck.id);
  let own = offersForTruck(truck.id).filter(offer =>
    (Number(offer.expiresAt) || now + 1) > now
    && cleanMailText(offer)
    && offerCompatibleWithTruck(offer, truck, spec)
  );

  /* Un tracteur sans remorque ne peut pas recevoir de contrat. */
  if (!spec) {
    S.offers = others;
    requestsChanged();
    return [];
  }

  S.offers = [...others, ...own];
  const target = Math.min(Math.max(1, count), Math.max(0, REQUEST_CAP - others.length));

  /* Un créneau est réservé au contrat de retour vers un dépôt/agence. */
  const hubs = ((S.company && S.company.hubs) || []).filter(name => name !== truck.city);
  const returnHub = hubs.length ? cityByName(hubs[0]) : null;
  const hasReturn = own.some(offer => offer.returnLoad);
  const normalTarget = returnHub ? Math.max(1, target - 1) : target;
  let normalCount = own.filter(offer => !offer.returnLoad).length;
  let guard = 0;
  while (normalCount < normalTarget && guard < 100) {
    guard += 1;
    const destination = chooseDestination(from, spec, new Set([from.name]));
    if (!destination) break;
    const offer = buildOffer(from, destination, S.offers.length, truck, driver, trailer);
    if (!offer) break;
    own.push(offer);
    S.offers.push(offer);
    normalCount += 1;
  }

  /* Contrat de retour vers un dépôt/agence, pour éviter le retour à vide.
     S'il n'y a plus de place, on remplace la dernière offre standard. */
  if (returnHub && !hasReturn && own.length >= target) {
    const lastNormal = [...own].reverse().find(offer => !offer.returnLoad);
    if (lastNormal) {
      own = own.filter(offer => offer.id !== lastNormal.id);
      S.offers = S.offers.filter(offer => offer.id !== lastNormal.id);
    }
  }
  if (returnHub && !own.some(offer => offer.returnLoad)) {
    const distanceKm = Math.max(1, haversine(from.coords, returnHub.coords) * 1.18);
    const returnOffer = buildOffer(
      from,
      { city: returnHub, distanceKm },
      S.offers.length,
      truck,
      driver,
      trailer
    );
    if (returnOffer) {
      const originalPrice = returnOffer.price;
      returnOffer.returnLoad = true;
      returnOffer.price = Math.round((returnOffer.price * 1.08) / 10) * 10;
      returnOffer.initialPrice = returnOffer.price;
      returnOffer.message = String(returnOffer.message || '')
        .replace(formatMoney(originalPrice), formatMoney(returnOffer.price));
      own.push(returnOffer);
      S.offers.push(returnOffer);
    }
  }
  S.offers.sort((a, b) => a.distanceKm - b.distanceKm);
  if (!S.offers.some(offer => offer.id === S.selectedOfferId)) S.selectedOfferId = null;
  if (!Number(S.nextRequestAt) || S.nextRequestAt < now) {
    S.nextRequestAt = now + REQUEST_INTERVAL_MIN;
  }
  requestsChanged();
  return own;
}

export function generateAllOffers(count = OFFERS_PER_TRUCK) {
  availableTrucks().forEach(truck => generateOffersForTruck(truck, count));
  ensurePublicMarket();
  return S.offers;
}

function ensureOfferFerry(offer) {
  if (!offer || offer.ferry !== undefined) return;
  const continent = (S.company && S.company.continent) || 'europe';
  const fromCountry = offer.fromCountry || countryOfCity(offer.fromName, continent);
  const toCountry = offer.toCountry || countryOfCity(offer.toName, continent);
  const family = offer.truckFamily || 'fourgon';
  offer.fromCountry = fromCountry;
  offer.toCountry = toCountry;
  offer.ferry = ferryQuote({ fromCountry, toCountry, family });
}

/* Met à jour les offres enregistrées avec les règles actuelles : le type
   de véhicule affiché ne doit jamais rester celui d'une ancienne version. */
function normalizeOffer(offer) {
  ensureOfferFerry(offer);
  const product = PRODUCTS_BY_NAME.get(offer.productName);
  if (!product) return;
  offer.vehicleNeeds = vehicleRequirementLabelForProduct(product);
  if (!Number(offer.minPayloadKg)) offer.minPayloadKg = Number(offer.weightKg) || 0;
  if (!Number(offer.minVolumeM3)) offer.minVolumeM3 = Number(offer.volumeM3) || 0;
}

export function ensureRequests() {
  const now = S.gameMinutes;
  const busy = new Set((S.missions || []).map(mission => mission.truckId));
  for (const truck of S.fleet || []) {
    if (truck.status === 'maintenance' || truck.status === 'transfer') busy.add(truck.id);
  }
  S.offers = Array.isArray(S.offers)
    ? S.offers.filter(offer =>
      (Number(offer.expiresAt) || now + 1) > now
      && cleanMailText(offer)
      && (offer.publicMarket || (
        offer.truckId
        && !busy.has(offer.truckId)
        && offerCompatibleWithTruck(offer,
          (S.fleet || []).find(truck => truck.id === offer.truckId))
      ))
    )
    : [];
  S.offers.forEach(normalizeOffer);
  for (const truck of availableTrucks()) {
    if (offersForTruck(truck.id).length < OFFERS_PER_TRUCK) {
      generateOffersForTruck(truck, OFFERS_PER_TRUCK);
    }
  }
  ensurePublicMarket();
  if (!Number(S.nextRequestAt)) S.nextRequestAt = now + REQUEST_INTERVAL_MIN;
}

export function addRequests(count = 1) {
  const before = (S.offers || []).length;
  for (const truck of availableTrucks()) {
    if ((S.offers || []).length >= REQUEST_CAP) break;
    if (offersForTruck(truck.id).length >= OFFERS_PER_TRUCK) continue;
    generateOffersForTruck(truck, Math.min(OFFERS_PER_TRUCK, offersForTruck(truck.id).length + count));
  }
  ensurePublicMarket();
  if ((S.offers || []).length !== before) requestsChanged();
  return (S.offers || []).length - before;
}

export function refuseRequest(id) {
  const offer = (S.offers || []).find(item => item.id === id);
  if (!offer) return false;
  S.offers = S.offers.filter(item => item.id !== id);
  if (offer.publicMarket) {
    ensurePublicMarket();
  } else {
    const truck = (S.fleet || []).find(item => item.id === offer.truckId);
    if (truck) {
      generateOffersForTruck(truck, Math.min(OFFERS_PER_TRUCK, offersForTruck(truck.id).length + 1));
    }
  }
  toast(`Demande de ${offer.shipper} refusée.`, { icon: 'mail-x', tone: 'amber' });
  requestsChanged();
  return true;
}

/* Expiration des offres, puis entretien du marché de chaque camion. */
export function tickRequests() {
  if (!S.started) return;
  const now = S.gameMinutes;
  const before = (S.offers || []).length;
  const busy = new Set((S.missions || []).map(mission => mission.truckId));
  for (const truck of S.fleet || []) {
    if (truck.status === 'maintenance' || truck.status === 'transfer') busy.add(truck.id);
  }
  S.offers = (S.offers || []).filter(offer =>
    (Number(offer.expiresAt) || now + 1) > now
    && cleanMailText(offer)
    && (offer.publicMarket || (
      !busy.has(offer.truckId)
      && offerCompatibleWithTruck(offer,
        (S.fleet || []).find(truck => truck.id === offer.truckId))
    ))
  );
  let changed = S.offers.length !== before;

  if (!Number(S.nextRequestAt)) S.nextRequestAt = now + REQUEST_INTERVAL_MIN;
  if (now >= S.nextRequestAt) {
    ensureRequests();
    S.nextRequestAt = now + REQUEST_INTERVAL_MIN + Math.random() * REQUEST_INTERVAL_JITTER;
  }
  if (ensurePublicMarket() > 0) changed = true;
  if (changed) requestsChanged();
}

export function selectedOffer() {
  return (S.offers || []).find(offer => offer.id === S.selectedOfferId) || null;
}

/* Négociation : deux rounds maximum, avec contre-proposition du client.
   La chance dépend de la réputation, de la fidélité du client, du montant
   demandé et du round déjà consommé. */
export const MAX_NEGOTIATION_ROUNDS = 2;

export function negotiationChance(offer, percent = 4) {
  if (!offer) return 0;
  const reputation = reputationOf(S.company);
  const fidelity = Number(offer.clientFidelity) || 0;
  const ask = clamp(Number(percent) || 0, 0, 40);
  const rounds = Number(offer.negotiationRounds) || 0;
  const chance = 0.78 - ask * 0.035 + (reputation - 50) * 0.004
    + fidelity * 1.5 - rounds * 0.15;
  return clamp(chance, 0.10, 0.92);
}

function applyNegotiatedPrice(offer, percent) {
  const oldPrice = Number(offer.price) || 0;
  const newPrice = Math.max(
    oldPrice,
    Math.round((oldPrice * (1 + Math.max(0, Number(percent) || 0) / 100)) / 10) * 10
  );
  offer.price = newPrice;
  offer.message = String(offer.message || '').replace(formatMoney(oldPrice), formatMoney(newPrice));
  offer.negotiated = true;
  offer.counterPrice = 0;
  offer.counterPercent = 0;
  return newPrice;
}

export function negotiateOffer(offerId, percent = 4) {
  const offer = (S.offers || []).find(item => item.id === offerId);
  if (!offer) return { ok: false, reason: 'Offre introuvable.' };
  const rounds = Number(offer.negotiationRounds) || 0;
  if (rounds >= MAX_NEGOTIATION_ROUNDS) {
    return { ok: false, refused: true, reason: 'Le client ne négocie plus cette offre.' };
  }

  const chance = negotiationChance(offer, percent);
  offer.negotiationRounds = rounds + 1;
  offer.negotiationAttempts = (Number(offer.negotiationAttempts) || 0) + 1;

  if (Math.random() > chance) {
    const roundsLeft = MAX_NEGOTIATION_ROUNDS - offer.negotiationRounds;
    if (roundsLeft > 0) {
      const counterPercent = Math.max(1, Math.round(Number(percent) * 0.4));
      const oldPrice = Number(offer.price) || 0;
      offer.counterPercent = counterPercent;
      offer.counterPrice = Math.max(
        oldPrice,
        Math.round((oldPrice * (1 + counterPercent / 100)) / 10) * 10
      );
    } else {
      offer.counterPrice = 0;
      offer.counterPercent = 0;
    }
    toast('Le client refuse votre prix.', { icon: 'handshake', tone: 'amber' });
    return {
      ok: false,
      refused: true,
      chance,
      reason: 'Négociation refusée.',
      counterPrice: offer.counterPrice,
      counterPercent: offer.counterPercent,
      roundsLeft
    };
  }

  const price = applyNegotiatedPrice(offer, percent);
  trackNegotiation();
  toast(`Prix renégocié : ${formatMoney(price)}`, { icon: 'handshake', tone: 'green' });
  return {
    ok: true,
    price,
    chance,
    roundsLeft: MAX_NEGOTIATION_ROUNDS - offer.negotiationRounds
  };
}

/* Le joueur accepte la contre-proposition du client. */
export function acceptCounterOffer(offerId) {
  const offer = (S.offers || []).find(item => item.id === offerId);
  if (!offer || !Number(offer.counterPrice)) {
    return { ok: false, reason: 'Aucune contre-proposition.' };
  }
  const price = applyNegotiatedPrice(offer, Number(offer.counterPercent) || 0);
  trackNegotiation();
  toast(`Contre-proposition acceptée : ${formatMoney(price)}`, { icon: 'handshake', tone: 'green' });
  return { ok: true, price };
}

export function refreshOffers() {
  ensureRequests();
  generateAllOffers();
  toast(`${S.offers.length} offres de fret disponibles.`, { icon: 'package', tone: 'green' });
}

/* Retire les offres dont le délai de livraison est dépassé. */
export function tickMarket() {
  const now = S.gameMinutes;
  const offers = S.offers || [];
  const valid = offers.filter(offer => Number(offer.deadlineAt) > now + 30);
  const expired = offers.filter(offer => !valid.includes(offer));
  if (!expired.length) {
    if (ensurePublicMarket() > 0 && typeof S.onChange === 'function') S.onChange();
    return;
  }
  const affected = new Set(expired.filter(offer => offer.truckId).map(offer => offer.truckId));
  S.offers = valid;
  affected.forEach(id => {
    const truck = (S.fleet || []).find(item => item.id === id);
    if (truck) generateOffersForTruck(truck);
  });
  const addedPublic = ensurePublicMarket();
  if (!S.offers.some(offer => offer.id === S.selectedOfferId)) S.selectedOfferId = S.offers[0] ? S.offers[0].id : null;
  if (addedPublic > 0) requestsChanged();
  if (typeof S.onChange === 'function') S.onChange();
}

function driverUnavailable(driver) {
  if (!driver) return '';
  if (Number(driver.restUntil) > S.gameMinutes) return 'Ce chauffeur est en repos.';
  if (Number(driver.trainingUntil) > S.gameMinutes) return 'Ce chauffeur est en formation.';
  return '';
}

/* Vérifie le type de produit et la capacité, sans regarder la
   disponibilité du camion. */
function truckCapacityCheck(offer, truck) {
  const spec = truck ? vehicleForTruck(truck) : null;
  if (!spec) return { ok: false, spec: null, reason: 'Remorque requise ou véhicule introuvable.' };
  const product = PRODUCTS_BY_NAME.get(offer.productName);
  if (!product) return { ok: false, spec, reason: 'Marchandise inconnue.' };
  if (!productFitsVehicle(product, spec)) {
    return { ok: false, spec, reason: 'Type de véhicule incompatible avec ce produit.' };
  }
  const weightKg = Number(offer.weightKg) || 0;
  const volumeM3 = Number(offer.volumeM3) || 0;
  if (!vehicleFitsLoad(spec, weightKg, volumeM3)) {
    if ((Number(spec.payloadKg) || 0) < weightKg) {
      return { ok: false, spec, reason: `Charge utile insuffisante (${formatTonnes(weightKg)} demandés).` };
    }
    return { ok: false, spec, reason: 'Volume de chargement insuffisant.' };
  }
  return { ok: true, spec, reason: '' };
}

/* Vérifie qu'un camion précis peut prendre l'offre maintenant. */
export function offerTruckCheck(offer, truck) {
  if (!offer) return { ok: false, reason: 'Offre introuvable.' };
  if (!truck) return { ok: false, reason: 'Camion indisponible.' };
  const capacity = truckCapacityCheck(offer, truck);
  if (!capacity.ok) return { ...capacity, truck };
  if (truck.status === 'maintenance') {
    return { ok: false, truck, spec: capacity.spec, reason: 'Ce camion est à l’atelier.' };
  }
  if (truck.status === 'transfer') {
    return { ok: false, truck, spec: capacity.spec, reason: 'Ce camion est en convoyage vers un site.' };
  }
  if (missionForTruck(truck.id)) {
    return { ok: false, truck, spec: capacity.spec, reason: 'Ce camion est déjà en mission.' };
  }
  const driver = driverForTruck(truck);
  if (!driver) {
    return { ok: false, truck, spec: capacity.spec, reason: 'Assignez un chauffeur à ce camion.' };
  }
  const unavailable = driverUnavailable(driver);
  if (unavailable) return { ok: false, truck, spec: capacity.spec, reason: unavailable };
  return { ok: true, truck, spec: capacity.spec, driver };
}

/* Tous les camions dont le type et la capacité conviennent, avec leur
   disponibilité. Le joueur peut ainsi choisir un véhicule plus grand. */
export function compatibleTrucksForOffer(offer) {
  if (!offer) return [];
  return (S.fleet || [])
    .map(truck => {
      const capacity = truckCapacityCheck(offer, truck);
      return { truck, capacity, check: capacity.ok ? offerTruckCheck(offer, truck) : capacity };
    })
    .filter(item => item.capacity.ok)
    .sort((a, b) => {
      if (a.check.ok !== b.check.ok) return a.check.ok ? -1 : 1;
      return (Number(a.capacity.spec.payloadKg) || 0) - (Number(b.capacity.spec.payloadKg) || 0);
    });
}

export function canAcceptOffer(offer, truckId = null) {
  if (!offer) return { ok: false, reason: 'Offre introuvable.' };
  if (Number(offer.deadlineAt) <= S.gameMinutes) {
    return { ok: false, reason: 'Cette offre est expirée.' };
  }
  const id = truckId || offer.truckId;
  const truck = (S.fleet || []).find(item => item.id === id);
  if (!truck) return { ok: false, reason: 'Camion indisponible.' };
  return offerTruckCheck(offer, truck);
}

export async function acceptOffer(offerId, truckId = null) {
  const offer = (S.offers || []).find(item => item.id === offerId);
  if (!offer) return false;
  if (offer.deadlineAt <= S.gameMinutes) {
    toast('Cette offre est expirée.', { icon: 'clock-alert', tone: 'red' });
    tickMarket();
    return false;
  }
  const check = canAcceptOffer(offer, truckId);
  if (!check.ok) {
    toast(check.reason || 'Mission indisponible.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  const truck = check.truck;
  const spec = check.spec;
  const driver = check.driver;

  const from = cityByName(offer.fromName);
  const to = cityByName(offer.toName);
  if (!from || !to) return false;
  const continent = (S.company && S.company.continent) || 'europe';
  const fromCountry = countryOfCity(from.name, continent);
  const toCountry = countryOfCity(to.name, continent);
  const ferry = offer.ferry || ferryQuote({ fromCountry, toCountry, family: spec.family });
  const ferryMinutes = ferry ? ferry.minutes : 0;

  const fatigue = Math.max(0, Math.min(100, Number(driver.fatigue) || 0));
  const skill = Math.max(0, Math.min(100, Number(driver.skill) || 55));
  const speedFactor = clamp((0.88 + skill / 450) * (1 - fatigue / 300), 0.65, 1.15);
  const speed = Math.max(45, (spec.speedKmh || 78) * speedFactor);
  toast('Calcul de l’itinéraire…', { icon: 'route', tone: 'blue', ms: 1800 });
  const route = await loadRoute(from, to, speed);
  const distanceKm = Math.round(route.distanceKm);
  const driveMinutes = (distanceKm / speed) * 60;
  /* La traversée ralentit l'ensemble du trajet : le camion avance moins
     vite sur la carte, mais l'arrivée et l'échéance restent cohérentes. */
  const effectiveSpeed = ferryMinutes > 0
    ? Math.max(30, distanceKm / ((driveMinutes + ferryMinutes) / 60))
    : speed;
  const travelMin = (distanceKm / effectiveSpeed) * 60;

  const realOffer = {
    ...offer,
    fromCountry,
    toCountry,
    ferry,
    distanceKm,
    travelMin,
    deadlineAt: Math.max(offer.deadlineAt, S.gameMinutes + ECONOMY.loadingMinutes + travelMin + 30)
  };

  const incidentChance = (fatigue / 100) * (1 - skill / 100) * 0.3;
  const incident = Math.random() < incidentChance;
  const incidentDelay = incident ? Math.round(30 + Math.random() * 90) : 0;
  if (incident) {
    driver.incidents = (Number(driver.incidents) || 0) + 1;
    notify('Incident de route', `${driver.name} est retardé de ${incidentDelay} min sur ${realOffer.fromName} → ${realOffer.toName}.`, 'fleet');
  }

  const chosenTrailer = trailerForTruck(truck);
  const mission = {
    id: uid('mission'),
    truckId: truck.id,
    trailerId: chosenTrailer ? chosenTrailer.id : null,
    driverId: driver.id,
    offer: realOffer,
    route,
    departAt: S.gameMinutes + ECONOMY.loadingMinutes,
    arriveAt: S.gameMinutes + ECONOMY.loadingMinutes + travelMin + incidentDelay,
    incidentDelay,
    phase: 'loading',
    startedAt: S.gameMinutes,
    routeKm: 0,
    lastUpdateAt: S.gameMinutes,
    baseTravelMin: travelMin + incidentDelay,
    speedKmh: effectiveSpeed,
    delayMinutes: 0,
    fuelPrepaid: 0,
    fuelBurnedLiters: 0,
    distanceDrivenKm: 0,
    stop: null,
    stops: []
  };
  planMissionFuel(mission, truck);
  S.missions.push(mission);
  S.missionSelectedId = mission.id;
  S.missionTab = 'active';
  S.routeFocused = false;
  truck.status = 'loading';
  if (driver) driver.status = 'assigned';
  const trailer = (S.trailers || []).find(item => item.id === mission.trailerId);
  if (trailer) trailer.status = 'loading';

  /* Retire l'offre acceptée et les offres du camion choisi. Le camion
     d'origine garde ses autres contrats et en reçoit un nouveau. */
  const sponsor = (S.fleet || []).find(item => item.id === offer.truckId);
  S.offers = S.offers.filter(item => item.id !== offer.id && item.truckId !== truck.id);
  S.selectedOfferId = null;
  if (sponsor && sponsor.id !== truck.id
    && sponsor.status !== 'maintenance'
    && sponsor.status !== 'transfer'
    && !missionForTruck(sponsor.id)) {
    generateOffersForTruck(sponsor, OFFERS_PER_TRUCK);
  }
  /* Le marché ouvert garde toujours ses contrats visibles. */
  ensurePublicMarket();
  drawMissionRoute();
  refreshTruckMarker();
  notify(
    'Mission acceptée',
    `${realOffer.fromName} → ${realOffer.toName} · ${realOffer.productName} · ${formatMoney(realOffer.price)} · ${driver.name}. Chargement jusqu’à ${formatGameDateTime(mission.departAt)}.`,
    'mission'
  );
  toast(`Mission acceptée · ${formatMoney(realOffer.price)}${ferry ? ` · ${ferry.label.toLowerCase()} ${formatMoney(ferry.cost)}` : ''}`, { icon: ferry ? 'ship' : 'check', tone: 'green' });
  if (typeof S.onChange === 'function') S.onChange();
  return true;
}

export function tickMissions(silent = false) {
  if (!S.missions.length) return null;
  const completed = [];
  let result = null;
  let changed = false;

  for (const mission of [...S.missions]) {
    const truck = (S.fleet || []).find(item => item.id === mission.truckId);
    const driver = mission.driverId ? (S.drivers || []).find(item => item.id === mission.driverId) : null;
    const trailer = (S.trailers || []).find(item => item.id === mission.trailerId);

    if (mission.phase === 'loading' && S.gameMinutes >= mission.departAt) {
      mission.phase = 'driving';
      mission.lastUpdateAt = S.gameMinutes;
      if (truck) truck.status = 'driving';
      if (driver) driver.status = 'driving';
      if (trailer) trailer.status = 'driving';
      notify(
        'Départ',
        `${mission.offer.fromName} → ${mission.offer.toName} · ${mission.offer.productName}${driver ? ` · ${driver.name}` : ''}. Arrivée estimée ${formatGameDateTime(mission.arriveAt)}.`,
        'truck'
      );
      result = 'departed';
      changed = true;
    }

    if (mission.phase !== 'driving') continue;
    const advance = advanceMissionProgress(mission, S.gameMinutes, applyMissionStopService);
    consumeMissionFuel(mission);
    if (!mission.stop) planRouteFuelStop(mission, truck);
    if (advance.changed) {
      changed = true;
      result = result || 'stop';
      advance.events.forEach(event => {
        if (event.type === 'stop-start') {
          notify(
            'Arrêt sur la route',
            `${truck ? `${truck.brand} ${truck.model}` : 'Le camion'} quitte l’itinéraire pour ${event.stop.siteName} (${event.stop.city}).`,
            'mission'
          );
        } else if (event.type === 'stop-end') {
          notify(
            'Reprise de la route',
            `${truck ? `${truck.brand} ${truck.model}` : 'Le camion'} quitte le site et reprend vers la destination, sans revenir au point d’arrêt.`,
            'mission'
          );
        }
      });
    }
    if (advance.completed) {
      completed.push(mission.id);
      result = 'arrived';
      changed = true;
    }
  }

  for (const id of completed) completeMission(id, !silent && completed.length === 1);
  if (changed) {
    drawMissionRoute();
    refreshTruckMarker();
    if (typeof S.onChange === 'function') S.onChange();
  }
  return result;
}

export function missionInstantFinishCost(mission) {
  if (!mission || !mission.route) return 0;
  const total = Math.max(1, Number(mission.route.distanceKm) || 0);
  const current = Math.max(0, Number(mission.routeKm) || 0);
  return instantFinishCoinCost(Math.max(1, total - current));
}

/* Termine immédiatement la mission en cours. Les coûts d'exploitation
   (carburant, péages, chauffeur) et la livraison restent normaux ; seuls
   le temps de trajet et les kilomètres restants sont sautés. */
export function finishMissionInstantly(missionId) {
  const mission = (S.missions || []).find(item => item.id === missionId);
  if (!mission) return false;
  if (!['loading', 'driving'].includes(mission.phase)) {
    toast('Ce trajet ne peut pas être terminé maintenant.', { icon: 'alert-triangle', tone: 'amber' });
    return false;
  }
  const cost = missionInstantFinishCost(mission);
  const coins = Number(S.coins) || 0;
  if (coins < cost) {
    toast(`Il manque ${cost - coins} pièce${cost - coins > 1 ? 's' : ''}.`, {
      icon: 'coins', tone: 'red'
    });
    return false;
  }
  const truck = (S.fleet || []).find(item => item.id === mission.truckId);
  if (!truck) return false;

  S.coins = coins - cost;
  recordCoinDelta(-cost, 'Trajet terminé immédiatement');
  mission.stop = null;
  mission.routeKm = mission.route.distanceKm;
  mission.distanceDrivenKm = Math.max(
    Number(mission.distanceDrivenKm) || 0,
    Number(mission.route.distanceKm) || 0
  );
  consumeMissionFuel(mission);
  const destination = mission.offer.toName;
  completeMission(mission.id, false);
  notify(
    'Trajet terminé',
    `${truck.brand} ${truck.model} est arrivé à ${destination} · ${cost} pièces utilisées.`,
    'mission'
  );
  toast(`Trajet terminé · ${cost} pièces utilisées.`, { icon: 'zap', tone: 'green' });
  return true;
}

export function completeMission(missionId = null, showSummary = true) {
  const mission = missionId
    ? S.missions.find(item => item.id === missionId)
    : (playerMission() || S.missions[0]);
  if (!mission) return;
  const offer = mission.offer;
  const truck = (S.fleet || []).find(item => item.id === mission.truckId);
  if (!truck) {
    S.missions = S.missions.filter(item => item.id !== mission.id);
    return;
  }
  const driver = mission.driverId ? (S.drivers || []).find(item => item.id === mission.driverId) : null;
  const trailer = (S.trailers || []).find(item => item.id === mission.trailerId);
  consumeMissionFuel(mission);

  const lateMinutes = Math.max(0, S.gameMinutes - offer.deadlineAt);
  const penaltyRatio = Math.min(ECONOMY.maxLatePenalty, (lateMinutes / 60) * ECONOMY.latePenaltyPerHour);
  const penalty = Math.round(offer.price * penaltyRatio);
  const baseCosts = estimateMissionCost(offer, truck, !!driver);
  const actualKm = Math.max(offer.distanceKm, Number(mission.distanceDrivenKm) || 0);
  const actualCosts = estimateMissionCost({ ...offer, distanceKm: actualKm }, truck, !!driver);
  const costs = {
    ...baseCosts,
    fuel: actualCosts.fuel,
    liters: actualCosts.liters
  };
  /* Le carburant acheté en route est déjà payé : on ne le facture pas deux fois. */
  const fuelPrepaid = Math.max(0, Number(mission.fuelPrepaid) || 0);
  if (fuelPrepaid > 0) costs.fuel = Math.max(0, costs.fuel - fuelPrepaid);

  addTransaction(`Fret · ${offer.fromName} → ${offer.toName}`, offer.price, { icon: 'package' });
  if (penalty > 0) addTransaction('Pénalité de retard', -penalty, { icon: 'clock-alert' });
  const electric = truck.energy === 'electric';
  addTransaction(electric ? 'Recharge' : 'Carburant', -costs.fuel, { icon: electric ? 'battery-charging' : 'fuel' });
  addTransaction('Péages', -costs.tolls, { icon: 'route' });
  if (costs.ferry > 0) addTransaction((offer.ferry && offer.ferry.label) || 'Ferry', -costs.ferry, { icon: 'ship' });
  if (driver) addTransaction(`Chauffeur · ${driver.name}`, -costs.driver, { icon: 'user-round' });

  S.totals.missions += 1;
  S.totals.km += offer.distanceKm;
  S.coins = (Number(S.coins) || 0) + 1;
  S.coinsEarned = (Number(S.coinsEarned) || 0) + 1;
  recordCoinDelta(1, 'Livraison terminée');

  truck.city = offer.toName;
  truck.odoKm = (Number(truck.odoKm) || 0) + actualKm;
  truck.wear = clamp((Number(truck.wear) || 0) + (actualKm / 1000) * ECONOMY.wearPer1000Km, 0, 100);
  truck.status = 'idle';
  if (trailer) {
    trailer.city = offer.toName;
    trailer.odoKm = (Number(trailer.odoKm) || 0) + offer.distanceKm;
    trailer.wear = clamp((Number(trailer.wear) || 0) + (offer.distanceKm / 1000) * ECONOMY.wearPer1000Km, 0, 100);
    trailer.status = 'idle';
  }
  if (driver) {
    driver.status = 'assigned';
    driver.fatigue = Math.min(100, (Number(driver.fatigue) || 0) + Math.min(35, 8 + offer.distanceKm / 70));
    driver.mood = Math.max(0, Math.min(100, (Number(driver.mood) || 70) + (lateMinutes > 0 ? -10 : 4)));
  }

  const net = offer.price - penalty - costs.fuel - costs.tolls - costs.ferry - costs.driver;
  if (driver) {
    driver.stats = driver.stats || { deliveries: 0, km: 0, net: 0, late: 0, incidents: 0 };
    driver.stats.deliveries = (Number(driver.stats.deliveries) || 0) + 1;
    driver.stats.km = (Number(driver.stats.km) || 0) + offer.distanceKm;
    driver.stats.net = (Number(driver.stats.net) || 0) + net;
    if (lateMinutes > 0) driver.stats.late = (Number(driver.stats.late) || 0) + 1;
    if (Number(mission.incidentDelay) > 0) driver.stats.incidents = (Number(driver.stats.incidents) || 0) + 1;
  }
  const reputationBefore = reputationOf(S.company);
  /* Chaque livraison terminée rapporte 3 points de réputation. */
  const reputationDelta = 3;
  const reputationAfter = addReputation(S.company, reputationDelta);
  recordClientDelivery(S.company, offer.shipper, S.gameMinutes, lateMinutes, net);
  const record = {
    id: mission.id,
    truckId: truck.id,
    truckLabel: `${truck.brand} ${truck.model}`,
    truckPlate: truck.plate || '',
    driverId: driver ? driver.id : null,
    driverName: driver ? driver.name : 'Sans chauffeur',
    fromName: offer.fromName,
    toName: offer.toName,
    productName: offer.productName,
    cargoLabel: offer.cargoLabel,
    cargoIcon: offer.cargoIcon,
    distanceKm: offer.distanceKm,
    drivenKm: actualKm,
    price: offer.price,
    penalty,
    net,
    fuelCost: costs.fuel,
    ferryCost: costs.ferry,
    ferryLabel: (offer.ferry && offer.ferry.label) || '',
    fuelPrepaid,
    lateMinutes,
    reputationBefore,
    reputationDelta,
    reputationAfter,
    zoneId: offer.zoneId || NATIONAL_ZONE,
    zoneLabel: offer.zoneLabel || 'Marché national',
    incidentDelay: Number(mission.incidentDelay) || 0,
    arrivedAt: S.gameMinutes
  };
  S.history.unshift(record);
  if (S.history.length > 80) S.history.length = 80;
  if (!Array.isArray(S.deliveredCities)) S.deliveredCities = [];
  if (record.toName && !S.deliveredCities.includes(record.toName)) {
    S.deliveredCities.push(record.toName);
  }
  trackDelivery(record, offer);

  S.missions = S.missions.filter(item => item.id !== mission.id);
  if (S.missionSelectedId === mission.id) S.missionSelectedId = S.missions[0] ? S.missions[0].id : null;
  S.routeFocused = false;
  generateOffersForTruck(truck);
  drawMissionRoute();
  refreshTruckMarker();
  updateTruckPosition();

  notify(
    'Livraison effectuée',
    `${offer.fromName} → ${offer.toName} · ${offer.productName}${driver ? ` · ${driver.name}` : ''} · ${formatSignedMoney(net)} net.`,
    'money'
  );
  if (showSummary) showDeliverySummary(record, offer, truck, driver);
  if (typeof S.onChange === 'function') S.onChange();
}

function showDeliverySummary(record, offer, truck, driver = null) {
  const late = record.lateMinutes > 0
    ? `<p class="text-[10px] font-semibold text-rose-600 mt-2">Livraison en retard de ${formatDuration(record.lateMinutes)} · pénalité ${formatMoney(record.penalty)}</p>`
    : `<p class="text-[10px] font-semibold text-emerald-700 mt-2">Livraison dans les délais.</p>`;
  const reputation = Number(record.reputationDelta) || 0;
  const reputationLine = `<div class="kv"><dt>Réputation</dt><dd class="${reputation >= 0 ? 'pos' : 'neg'}">${reputation >= 0 ? '+' : '−'}${Math.abs(reputation).toFixed(1)} · ${Math.round(record.reputationAfter || 0)}/100</dd></div>`;
  const incidentLine = Number(record.incidentDelay) > 0
    ? `<p class="text-[10px] font-semibold text-amber-700 mt-1">Incident de route : +${formatDuration(record.incidentDelay)}</p>`
    : '';
  const image = productImage(offer.productName);
  const costs = estimateMissionCost(offer, truck, !!driver);
  const fuelCost = Number.isFinite(Number(record.fuelCost)) ? Number(record.fuelCost) : costs.fuel;
  const ferryCost = Number.isFinite(Number(record.ferryCost)) ? Number(record.ferryCost) : costs.ferry;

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
        ${incidentLine}
      </div>
      <dl class="mt-3">
        <div class="kv"><dt>Camion</dt><dd>${esc(truck.brand)} ${esc(truck.model)} · ${esc(truck.plate || '')}</dd></div>
        <div class="kv"><dt>Chauffeur</dt><dd>${driver ? esc(driver.name) : 'Sans chauffeur'}</dd></div>
        <div class="kv"><dt>Marchandise</dt><dd class="flex items-center justify-end gap-2">${image ? `<img src="${image}" alt="" class="summary-thumb" width="160" height="160" loading="eager" decoding="async">` : ''}<span>${esc(offer.productName || offer.cargoLabel)}</span></dd></div>
        <div class="kv"><dt>Prix du fret</dt><dd class="pos">${formatMoney(record.price)}</dd></div>
        <div class="kv"><dt>Zone</dt><dd>${esc(record.zoneLabel || 'Marché national')}</dd></div>
        <div class="kv"><dt>Distance</dt><dd>${record.distanceKm.toLocaleString('fr-FR')} km</dd></div>
        ${reputationLine}
        <div class="kv"><dt>${truck.energy === 'electric' ? 'Recharge' : 'Carburant'}</dt><dd class="neg">−${formatMoney(fuelCost)}</dd></div>
        ${Number(record.fuelPrepaid) > 0 ? `<div class="kv"><dt>Carburant payé en route</dt><dd class="text-slate-600">${formatMoney(record.fuelPrepaid)}</dd></div>` : ''}
        ${ferryCost > 0 ? `<div class="kv"><dt>${esc(record.ferryLabel || 'Ferry')}</dt><dd class="neg">−${formatMoney(ferryCost)}</dd></div>` : ''}
        <div class="kv"><dt>Péages + chauffeur</dt><dd class="neg">−${formatMoney(costs.tolls + costs.driver)}</dd></div>
        <div class="kv"><dt>Trésorerie</dt><dd>${formatMoney(S.money)}</dd></div>
      </dl>
    `,
    actions: [
      { label: 'Fermer', className: 'btn-dark' }
    ]
  });
}

export function missionProgress(mission = playerMission()) {
  if (!mission || !mission.route) return 0;
  const total = Math.max(1, Number(mission.route.distanceKm) || 1);
  return clamp((Number(mission.routeKm) || 0) / total, 0, 1);
}

export function missionNetEstimate(offer, truck = null) {
  const driver = truck ? driverForTruck(truck) : null;
  return missionNet(offer, truck, !!driver);
}
