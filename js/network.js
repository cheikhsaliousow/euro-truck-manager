/* ============================================================
   Réseau de transport : zones, réputation, autorisations et hubs.

   Progression :
   - le marché national est toujours ouvert ;
   - les zones internationales s'ouvrent avec réputation + livraisons
     + agences + argent ;
   - une agence ne peut être ouverte que dans une ville où se trouve
     le camion, et dans un pays déjà autorisé ;
   - les contrats au départ d'une agence rapportent davantage.

   Toutes les fonctions sont pures (sauf mutation volontaire de
   `company` par normalizeCompanyNetwork / addReputation).
   ============================================================ */

import { citiesOf } from './continents.js';

export const NATIONAL_ZONE = 'national';

const WEST = ['FR', 'BE', 'NL', 'LU', 'DE', 'CH', 'AT', 'IT', 'ES', 'PT', 'GB', 'IE', 'DK'];
const CENTER = ['SE', 'NO', 'FI', 'PL', 'CZ', 'SK', 'HU', 'SI', 'HR'];
const EAST = ['RO', 'BG', 'GR', 'RS', 'BA', 'ME', 'MK', 'AL', 'MD', 'UA', 'BY', 'LT', 'LV', 'EE'];
const FAR = ['RU', 'TR'];

export const ZONES = [
  {
    id: NATIONAL_ZONE,
    order: 0,
    label: 'Marché national',
    shortLabel: 'National',
    description: 'Votre pays de base. Aucune autorisation à acheter.',
    countries: [],
    minReputation: 0,
    minDeliveries: 0,
    minHubsOutside: 0,
    minHubZoneOrder: null,
    cost: 0,
    rateBonus: 0,
    borderMinutes: 0
  },
  {
    id: 'west',
    order: 1,
    label: 'Voisinage & Europe de l’Ouest',
    shortLabel: 'Voisinage',
    description: 'Les pays voisins et l’Ouest européen, dès les premières livraisons.',
    countries: WEST,
    minReputation: 55,
    minDeliveries: 12,
    minHubsOutside: 0,
    minHubZoneOrder: null,
    cost: 25000,
    rateBonus: 0.05,
    borderMinutes: 30
  },
  {
    id: 'center',
    order: 2,
    label: 'Europe centrale & Nordique',
    shortLabel: 'Europe centrale',
    description: 'Le nord et le centre de l’Europe. Une première agence hors du dépôt est exigée.',
    countries: CENTER,
    minReputation: 70,
    minDeliveries: 35,
    minHubsOutside: 1,
    minHubZoneOrder: 1,
    cost: 60000,
    rateBonus: 0.10,
    borderMinutes: 45
  },
  {
    id: 'east',
    order: 3,
    label: 'Balkans & Europe de l’Est',
    shortLabel: 'Europe de l’Est',
    description: 'Les Balkans et l’Est européen. Deux agences et une réputation solide.',
    countries: EAST,
    minReputation: 82,
    minDeliveries: 70,
    minHubsOutside: 2,
    minHubZoneOrder: 2,
    cost: 120000,
    rateBonus: 0.16,
    borderMinutes: 60
  },
  {
    id: 'far',
    order: 4,
    label: 'Russie, Turquie & grand Est',
    shortLabel: 'Grand Est',
    description: 'Les contrats les plus longs. Trois agences et une réputation d’élite.',
    countries: FAR,
    minReputation: 90,
    minDeliveries: 110,
    minHubsOutside: 3,
    minHubZoneOrder: 3,
    cost: 250000,
    rateBonus: 0.24,
    borderMinutes: 90
  }
];

const ZONE_BY_ID = new Map(ZONES.map(zone => [zone.id, zone]));
const COUNTRY_ZONE = new Map();
for (const zone of ZONES) {
  for (const code of zone.countries) {
    if (!COUNTRY_ZONE.has(code)) COUNTRY_ZONE.set(code, zone.id);
  }
}

export function zoneById(zoneId) {
  return ZONE_BY_ID.get(zoneId) || null;
}

export function zoneOfCountry(code) {
  return ZONE_BY_ID.get(COUNTRY_ZONE.get(code)) || null;
}

export function allCountryCodes() {
  return [...COUNTRY_ZONE.keys()];
}

/* Pays affichés par zone. Le national dépend de la partie. */
export function zoneCountries(zone, company) {
  if (!zone) return [];
  if (zone.id === NATIONAL_ZONE) {
    return company && company.country ? [company.country] : [];
  }
  return zone.countries.slice();
}

export function countryOfCity(cityName, continent = 'europe') {
  const city = citiesOf(continent).find(item => item.name === cityName);
  return city ? (city.country || 'FR') : null;
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

/* Rend une sauvegarde ancienne compatible avec le réseau. */
export function normalizeCompanyNetwork(company) {
  if (!company || typeof company !== 'object') return company;
  company.reputation = Math.round(clampNumber(company.reputation, 0, 100, 50) * 10) / 10;

  const validZones = Array.isArray(company.zones)
    ? company.zones.filter(id => ZONE_BY_ID.has(id))
    : [];
  if (!validZones.includes(NATIONAL_ZONE)) validZones.unshift(NATIONAL_ZONE);
  company.zones = [...new Set(validZones)];

  const knownCities = new Set(citiesOf(company.continent || 'europe').map(city => city.name));
  let hubs = Array.isArray(company.hubs) ? company.hubs.filter(name => knownCities.has(name)) : [];
  if (company.homeCity && knownCities.has(company.homeCity) && !hubs.includes(company.homeCity)) {
    hubs.unshift(company.homeCity);
  }
  company.hubs = [...new Set(hubs)];
  return company;
}

export function reputationOf(company) {
  return Math.round(clampNumber(company && company.reputation, 0, 100, 50) * 10) / 10;
}

export function reputationTier(reputation) {
  const value = Number(reputation) || 0;
  if (value >= 90) return { label: 'Élite', tone: 'emerald' };
  if (value >= 75) return { label: 'Solide', tone: 'blue' };
  if (value >= 55) return { label: 'Fiable', tone: 'amber' };
  if (value >= 35) return { label: 'Nouveau', tone: 'slate' };
  return { label: 'Fragile', tone: 'rose' };
}

/* Pays réellement accessibles : le pays de base + les zones achetées
   + le pays de chaque agence déjà ouverte. */
export function availableCountries(company) {
  const set = new Set();
  if (!company) return set;
  if (company.country) set.add(company.country);
  for (const zoneId of company.zones || []) {
    const zone = zoneById(zoneId);
    if (!zone || zone.id === NATIONAL_ZONE) continue;
    for (const code of zone.countries) set.add(code);
  }
  for (const hub of company.hubs || []) {
    const code = countryOfCity(hub, company.continent || 'europe');
    if (code) set.add(code);
  }
  return set;
}

export function unlockedZoneIds(company) {
  return new Set((company && company.zones) || [NATIONAL_ZONE]);
}

export function hubCountOutsideHome(company) {
  if (!company) return 0;
  const home = company.homeCity;
  return (company.hubs || []).filter(name => name && name !== home).length;
}

export function hubsInZoneAtLeast(company, zoneOrder) {
  if (!company || !Number.isFinite(Number(zoneOrder))) return 0;
  const home = company.homeCity;
  return (company.hubs || []).filter(name => {
    if (!name || name === home) return false;
    const code = countryOfCity(name, company.continent || 'europe');
    const zone = zoneOfCountry(code);
    return zone && zone.order >= Number(zoneOrder);
  }).length;
}

export function canUnlockZone(company, zoneId, totals = {}, money = 0) {
  const zone = zoneById(zoneId);
  const unlocked = unlockedZoneIds(company);
  if (!zone) {
    return { ok: false, zone: null, requirements: [], reasons: ['Zone inconnue.'] };
  }
  if (zone.id === NATIONAL_ZONE || unlocked.has(zone.id)) {
    return { ok: false, zone, already: true, requirements: [], reasons: ['Autorisation déjà ouverte.'] };
  }

  const reputation = reputationOf(company);
  const deliveries = Number(totals.missions) || 0;
  const outside = hubCountOutsideHome(company);
  const zoneHubs = zone.minHubZoneOrder == null ? 0 : hubsInZoneAtLeast(company, zone.minHubZoneOrder);
  const requirementZone = zone.minHubZoneOrder == null ? null : ZONES.find(item => item.order === zone.minHubZoneOrder);

  const previousZone = ZONES.find(item => item.order === zone.order - 1 && item.id !== NATIONAL_ZONE);
  const requirements = [];

  if (previousZone) {
    requirements.push({
      id: 'previous-zone',
      label: `${previousZone.shortLabel} ouverte`,
      current: unlocked.has(previousZone.id) ? 1 : 0,
      target: 1,
      done: unlocked.has(previousZone.id),
      text: `${previousZone.shortLabel} ${unlocked.has(previousZone.id) ? 'ouverte' : 'à ouvrir avant'}`
    });
  }

  requirements.push(
    {
      id: 'deliveries',
      label: `${zone.minDeliveries} livraisons`,
      current: deliveries,
      target: zone.minDeliveries,
      done: deliveries >= zone.minDeliveries,
      text: `${Math.min(deliveries, zone.minDeliveries)}/${zone.minDeliveries} livraisons`
    },
    {
      id: 'reputation',
      label: `Réputation ${zone.minReputation}`,
      current: reputation,
      target: zone.minReputation,
      done: reputation >= zone.minReputation,
      text: `Réputation ${Math.round(reputation)}/${zone.minReputation}`
    }
  );

  if (zone.minHubsOutside > 0) {
    requirements.push({
      id: 'hubs',
      label: `${zone.minHubsOutside} agence${zone.minHubsOutside > 1 ? 's' : ''} hors dépôt`,
      current: outside,
      target: zone.minHubsOutside,
      done: outside >= zone.minHubsOutside,
      text: `${Math.min(outside, zone.minHubsOutside)}/${zone.minHubsOutside} agences hors dépôt`
    });
  }
  if (zone.minHubZoneOrder != null) {
    requirements.push({
      id: 'zone-hub',
      label: `1 agence en ${requirementZone ? requirementZone.shortLabel : 'zone avancée'}`,
      current: zoneHubs,
      target: 1,
      done: zoneHubs >= 1,
      text: `${Math.min(zoneHubs, 1)}/1 agence en ${requirementZone ? requirementZone.shortLabel : 'zone avancée'}`
    });
  }
  requirements.push({
    id: 'money',
    label: 'Frais de dossier',
    current: Number(money) || 0,
    target: zone.cost,
    done: (Number(money) || 0) >= zone.cost,
    text: `${Math.round(Number(money) || 0).toLocaleString('fr-FR')} / ${zone.cost.toLocaleString('fr-FR')} €`
  });

  const missing = requirements.filter(item => !item.done);
  return {
    ok: missing.length === 0,
    zone,
    requirements,
    missing,
    reasons: missing.map(item => item.text),
    cost: zone.cost
  };
}

/* Coût d'ouverture d'une agence. */
export function hubCost(city) {
  if (!city) return 0;
  const tier = Number(city.tier) || 0;
  const capital = city.capital ? 12000 : 0;
  const tierBonus = tier === 1 ? 8000 : tier === 2 ? 4000 : 0;
  return Math.round((28000 + capital + tierBonus) / 1000) * 1000;
}

export function canOpenHub(company, cityName, money, truckCity, continent = 'europe') {
  if (!company || !cityName) {
    return { ok: false, reason: 'Aucune ville sélectionnée.', cost: 0 };
  }
  const city = citiesOf(continent).find(item => item.name === cityName);
  if (!city) return { ok: false, reason: 'Ville inconnue.', cost: 0 };
  if ((company.hubs || []).includes(cityName)) {
    return { ok: false, already: true, city, reason: 'Une agence est déjà ouverte ici.', cost: 0 };
  }
  if (truckCity && truckCity !== cityName) {
    return { ok: false, city, reason: 'Votre camion doit être sur place.', cost: hubCost(city) };
  }
  const code = city.country || 'FR';
  if (!availableCountries(company).has(code)) {
    return { ok: false, city, reason: 'Ce pays n’est pas encore autorisé.', cost: hubCost(city) };
  }
  const cost = hubCost(city);
  if ((Number(money) || 0) < cost) {
    return {
      ok: false, city, cost,
      reason: `Il manque ${(cost - (Number(money) || 0)).toLocaleString('fr-FR')} €.`
    };
  }
  return { ok: true, city, cost, country: code };
}

export function hubBonus(company, cityName) {
  if (!company || !cityName) return 0;
  if (cityName === company.homeCity) return 0.02;
  return (company.hubs || []).includes(cityName) ? 0.08 : 0;
}

export function zoneRateBonus(zoneId) {
  const zone = zoneById(zoneId);
  return zone ? zone.rateBonus : 0;
}

export function zoneBorderMinutes(zoneId) {
  const zone = zoneById(zoneId);
  return zone ? zone.borderMinutes : 0;
}

export function reputationRateMultiplier(reputation) {
  return 0.94 + clampNumber(reputation, 0, 100, 50) * 0.0012;
}

/* Gain / perte de réputation à la livraison. */
export function deliveryReputationDelta(lateMinutes) {
  const late = Number(lateMinutes) || 0;
  if (late <= 0) return 1.6;
  if (late <= 180) return -1.2;
  return -2.4;
}

export function addReputation(company, delta) {
  if (!company) return 0;
  const before = reputationOf(company);
  company.reputation = Math.round(Math.max(0, Math.min(100, before + (Number(delta) || 0))) * 10) / 10;
  return company.reputation;
}
