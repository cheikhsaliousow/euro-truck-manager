/* ============================================================
   Stations-service et garages visibles sur la carte.
   Chaque partie génère un réseau stable de sites à partir des
   villes du continent : les stations servent à faire le plein,
   les garages à réviser un camion.
   ============================================================ */

import { S } from './store.js';
import { citiesOf } from './continents.js';
import { fuelPriceFor } from './market.js';

export const SITES_VERSION = 5;

/* Réseaux partenaires : chaque marque possède son propre visuel. */
const STATION_BRANDS = [
  {
    id: 'nationalfuel', name: 'National Fuel', color: '#0e7490', bg: '#ecfeff',
    tagline: 'Un tarif stable dans tous les pays',
    photo: 'assets/sites/station-national-fuel.jpg'
  },
  {
    id: 'nordest', name: 'NordEst Stations', color: '#1d4ed8', bg: '#eff6ff',
    tagline: 'Le carburant de votre flotte',
    photo: 'assets/sites/station-nordest-stations.jpg'
  },
  {
    id: 'sudouest', name: 'SudOuest Énergie', color: '#b45309', bg: '#fffbeb',
    tagline: 'L’énergie du grand Sud-Ouest',
    photo: 'assets/sites/station-sudouest-energie.jpg'
  },
  {
    id: 'alpendiesel', name: 'Alpine Diesel', color: '#15803d', bg: '#f0fdf4',
    tagline: 'La route, sans détour',
    photo: 'assets/sites/station-alpine-diesel.jpg'
  },
  {
    id: 'europapetrol', name: 'Europa Petrol', color: '#b91c1c', bg: '#fef2f2',
    tagline: 'Le plein partout en Europe',
    photo: 'assets/sites/station-europa-petrol.jpg'
  }
];
const GARAGE_BRANDS = [
  {
    id: 'nova', name: 'Ateliers Nova', color: '#047857', bg: '#ecfdf5',
    tagline: 'L’entretien au juste prix',
    photo: 'assets/sites/garage-ateliers-nova.jpg'
  },
  {
    id: 'gallia', name: 'Centre Technique Gallia', color: '#1d4ed8', bg: '#eff6ff',
    tagline: 'Le suivi technique complet',
    photo: 'assets/sites/garage-centre-technique-gallia.jpg'
  },
  {
    id: 'hexa', name: 'Hexa Maintenance', color: '#b45309', bg: '#fffbeb',
    tagline: 'La maintenance premium, sans compromis',
    photo: 'assets/sites/garage-hexa-maintenance.jpg'
  },
  {
    id: 'boreal', name: 'Atelier Boréal', color: '#0369a1', bg: '#f0f9ff',
    tagline: 'La mécanique grand froid',
    photo: 'assets/sites/garage-atelier-boreal.jpg'
  },
  {
    id: 'mecano', name: 'MécanoRoute', color: '#c2410c', bg: '#fff7ed',
    tagline: 'La mécanique de la route',
    photo: 'assets/sites/garage-mecano-route.jpg'
  }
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

function siteTier(city) {
  /* Les villes françaises n'ont pas de tier : ce sont de grandes villes,
     pas des villages. On les traite comme des villes majeures. */
  return Number(city && city.tier) || 1;
}

/* Densité volontairement limitée : une station tous les ~150 km et un
   garage tous les ~210 km. Cela évite les grappes de sites et garde une
   couverture correcte des grands axes. */
const STATION_MIN_DISTANCE_KM = 150;
const GARAGE_MIN_DISTANCE_KM = 210;

function distanceKm(a, b) {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function candidateSort(a, b) {
  return (b.capital ? 1 : 0) - (a.capital ? 1 : 0)
    || siteTier(a) - siteTier(b)
    || a.name.localeCompare(b.name, 'fr');
}

function selectDispersed(cities, minKm, forced = []) {
  const selected = [...forced];
  for (const city of cities.slice().sort(candidateSort)) {
    if (selected.some(item => item.name === city.name)) continue;
    if (selected.every(item => distanceKm(item.coords, city.coords) >= minKm)) {
      selected.push(city);
    }
  }
  return selected;
}

function stationSite(city, continent) {
  const brand = pickBrand(STATION_BRANDS, `${continent}-${city.name}-station`);
  const priceIndex = 0.955 + (hash(`price-${city.name}`) % 90) / 1000;
  return {
    id: `station_${slug(city.name)}`,
    kind: 'station',
    name: brand.name,
    brand: brand.name,
    brandId: brand.id,
    tagline: brand.tagline,
    photo: brand.photo,
    color: brand.color,
    bg: brand.bg,
    city: city.name,
    country: city.country,
    coords: city.coords,
    priceIndex,
    tier: siteTier(city),
    label: 'Station-service'
  };
}

function garageSite(city, continent) {
  const brand = pickBrand(GARAGE_BRANDS, `${continent}-${city.name}-garage`);
  return {
    id: `garage_${slug(city.name)}`,
    kind: 'garage',
    name: brand.name,
    brand: brand.name,
    brandId: brand.id,
    tagline: brand.tagline,
    photo: brand.photo,
    color: brand.color,
    bg: brand.bg,
    city: city.name,
    country: city.country,
    coords: city.coords,
    tier: siteTier(city),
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

  const candidates = cities.filter(city => siteTier(city) <= 2);
  const capitals = cities.filter(city => city.capital);

  /* Les capitales sont toujours présentes, puis on disperse le reste. */
  const stations = selectDispersed(candidates, STATION_MIN_DISTANCE_KM, capitals);
  for (const [country, list] of byCountry) {
    if (stations.some(city => city.country === country)) continue;
    const fallback = list.filter(city => siteTier(city) <= 2).sort(candidateSort)[0] || list[0];
    if (fallback) stations.push(fallback);
  }

  /* Garages : capitales + un réseau plus espacé. */
  const garages = selectDispersed(
    stations.filter(city => !city.capital),
    GARAGE_MIN_DISTANCE_KM,
    stations.filter(city => city.capital)
  );
  for (const [country, list] of byCountry) {
    if (garages.some(city => city.country === country)) continue;
    const fallback = stations.find(city => city.country === country)
      || list.filter(city => siteTier(city) <= 2).sort(candidateSort)[0]
      || list[0];
    if (fallback) garages.push(fallback);
  }

  const sites = [];
  for (const city of stations) sites.push(stationSite(city, continent));
  for (const city of garages) sites.push(garageSite(city, continent));

  return sites.sort((a, b) => a.city.localeCompare(b.city, 'fr'));
}

export function ensureSites(force = false) {
  const continent = (S.company && S.company.continent) || 'europe';
  if (
    force
    || !Array.isArray(S.sites)
    || !S.sites.length
    || S.sitesContinent !== continent
    || S.sitesVersion !== SITES_VERSION
  ) {
    S.sites = buildSites(continent);
    S.sitesContinent = continent;
    S.sitesVersion = SITES_VERSION;
  }

  /* Le siège et chaque dépôt/agence ont toujours une station et un garage. */
  const homes = [
    S.company && S.company.homeCity,
    ...((S.company && S.company.hubs) || [])
  ].filter(Boolean);
  if (homes.length) {
    const cities = citiesOf(continent);
    for (const name of homes) {
      const city = cities.find(item => item.name === name);
      if (!city) continue;
      if (!S.sites.some(site => site.kind === 'station' && site.city === name)) {
        S.sites.push(stationSite(city, continent));
      }
      if (!S.sites.some(site => site.kind === 'garage' && site.city === name)) {
        S.sites.push(garageSite(city, continent));
      }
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
