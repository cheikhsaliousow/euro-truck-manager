/* ============================================================
   Stations-service et garages visibles sur la carte.
   Chaque partie génère un réseau stable de sites à partir des
   villes du continent : les stations servent à faire le plein,
   les garages à réviser un camion.
   ============================================================ */

import { S } from './store.js';
import { citiesOf } from './continents.js';
import { fuelPriceFor } from './market.js';

const STATION_BRANDS = [
  'TotalEnergies', 'Shell', 'Esso', 'BP', 'Q8', 'Avia', 'Repsol',
  'Eni', 'Circle K', 'OMV', 'Jet', 'Gulf'
];
const GARAGE_BRANDS = [
  'AD Garage', 'Norauto Pro', 'Feu Vert', 'Midas', 'Point S',
  'Speedy', 'Euromaster', 'Bosch Service', 'Profil Plus', 'First Stop'
];

function hash(text) {
  let value = 0;
  const source = String(text || '');
  for (let index = 0; index < source.length; index += 1) {
    value = ((value << 5) - value + source.charCodeAt(index)) | 0;
  }
  return Math.abs(value);
}

function slug(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function pickBrand(list, seed) {
  return list[hash(seed) % list.length];
}

/* Décale légèrement l'icône pour ne pas masquer le point de la ville. */
function offsetCoords(coords, dx, dy) {
  return [coords[0] + dy, coords[1] + dx];
}

function stationSite(city, continent) {
  const brand = pickBrand(STATION_BRANDS, `${continent}-${city.name}-station`);
  const priceIndex = 0.955 + (hash(`price-${city.name}`) % 90) / 1000;
  return {
    id: `station_${slug(city.name)}`,
    kind: 'station',
    name: `Station ${brand}`,
    brand,
    city: city.name,
    country: city.country,
    coords: offsetCoords(city.coords, -0.055, 0.055),
    priceIndex,
    label: 'Station-service'
  };
}

function garageSite(city, continent) {
  const brand = pickBrand(GARAGE_BRANDS, `${continent}-${city.name}-garage`);
  return {
    id: `garage_${slug(city.name)}`,
    kind: 'garage',
    name: `${brand} · ${city.name}`,
    brand,
    city: city.name,
    country: city.country,
    coords: offsetCoords(city.coords, 0.055, -0.055),
    label: 'Garage & atelier'
  };
}

export function buildSites(continent = 'europe') {
  const cities = citiesOf(continent);
  if (!cities.length) return [];
  const byCountry = new Map();
  for (const city of cities) {
    if (!byCountry.has(city.country)) byCountry.set(city.country, []);
    byCountry.get(city.country).push(city);
  }

  const stationCities = new Map();
  const garageCities = new Map();
  for (const [country, list] of byCountry) {
    const sorted = list.slice().sort((a, b) => (a.tier || 4) - (b.tier || 4));
    const main = sorted[0];
    if (main) {
      stationCities.set(main.name, main);
      garageCities.set(main.name, main);
    }
    /* Une seconde station dans les pays qui ont un vrai réseau de grandes villes. */
    const secondary = sorted.filter(city => (city.tier || 4) <= 2)[1];
    if (secondary && list.length >= 6) stationCities.set(secondary.name, secondary);
  }

  const sites = [];
  for (const city of stationCities.values()) sites.push(stationSite(city, continent));
  for (const city of garageCities.values()) sites.push(garageSite(city, continent));

  return sites.sort((a, b) => a.city.localeCompare(b.city, 'fr'));
}

export function ensureSites(force = false) {
  const continent = (S.company && S.company.continent) || 'europe';
  if (
    force
    || !Array.isArray(S.sites)
    || !S.sites.length
    || S.sitesContinent !== continent
  ) {
    S.sites = buildSites(continent);
    S.sitesContinent = continent;
  }

  /* Chaque dépôt ou agence doit aussi apparaître comme garage sur la carte. */
  const hubs = (S.company && S.company.hubs) || [];
  if (hubs.length) {
    const cities = citiesOf(continent);
    for (const hub of hubs) {
      if (S.sites.some(site => site.kind === 'garage' && site.city === hub)) continue;
      const city = cities.find(item => item.name === hub);
      if (city) S.sites.push(garageSite(city, continent));
    }
  }
  return S.sites;
}

export function siteById(id) {
  return (S.sites || []).find(site => site.id === id) || null;
}

export function sitesInCity(cityName) {
  return (S.sites || []).filter(site => site.city === cityName);
}

export function hasGarageIn(cityName) {
  ensureSites();
  return (S.sites || []).some(site => site.kind === 'garage' && site.city === cityName);
}

export function stationFuelPrice(site) {
  if (!site) return fuelPriceFor('');
  return Math.round(fuelPriceFor(site.city) * (Number(site.priceIndex) || 1) * 1000) / 1000;
}

export function nearestSite(kind, cityName) {
  ensureSites();
  const city = citiesOf((S.company && S.company.continent) || 'europe')
    .find(item => item.name === cityName);
  if (!city) return null;
  const pool = (S.sites || []).filter(site => site.kind === kind);
  if (!pool.length) return null;
  const distance = item => {
    const dLat = (item.coords[0] - city.coords[0]) * Math.PI / 180;
    const dLng = (item.coords[1] - city.coords[1]) * Math.PI / 180;
    const lat1 = city.coords[0] * Math.PI / 180;
    const lat2 = item.coords[0] * Math.PI / 180;
    const h = Math.sin(dLat / 2) ** 2
      + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  };
  return pool.slice().sort((a, b) => distance(a) - distance(b))[0] || null;
}
