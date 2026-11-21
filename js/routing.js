/* ============================================================
   Itinéraires routiers.
   OSRM quand internet est disponible, ligne droite sinon.
   La position du camion est ensuite déduite de l'heure de jeu :
   on n'anime jamais un trajet image par image.
   ============================================================ */

const OSRM_ENDPOINTS = [
  'https://router.project-osrm.org/route/v1/driving/',
  'https://routing.openstreetmap.de/routed-car/route/v1/driving/'
];
const ROUTE_TIMEOUT_MS = 9000;
const CACHE_KEY = 'etm.routes.v1';
const CACHE_LIMIT = 250;

const memoryCache = new Map();
let cacheLoaded = false;

export function haversine(a, b) {
  const R = 6371;
  const dLat = (b[0] - a[0]) * Math.PI / 180;
  const dLng = (b[1] - a[1]) * Math.PI / 180;
  const lat1 = a[0] * Math.PI / 180;
  const lat2 = b[0] * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function loadCache() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    Object.keys(parsed || {}).forEach(key => memoryCache.set(key, parsed[key]));
  } catch (error) { /* cache non critique */ }
}

function persistCache() {
  try {
    const entries = Array.from(memoryCache.entries()).slice(-CACHE_LIMIT);
    const obj = {};
    entries.forEach(([key, value]) => { obj[key] = value; });
    localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch (error) { /* quota ou stockage indisponible */ }
}

function cacheKey(from, to) {
  return `${from.coords[0].toFixed(3)},${from.coords[1].toFixed(3)}>${to.coords[0].toFixed(3)},${to.coords[1].toFixed(3)}`;
}

function cumulativeFrom(coords) {
  const cumulative = [0];
  for (let i = 1; i < coords.length; i += 1) {
    cumulative.push(cumulative[i - 1] + haversine(coords[i - 1], coords[i]));
  }
  return cumulative;
}

function directRoute(from, to, speedKmh = 80) {
  const coords = [];
  const steps = 24;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    coords.push([
      from.coords[0] + (to.coords[0] - from.coords[0]) * t,
      from.coords[1] + (to.coords[1] - from.coords[1]) * t
    ]);
  }
  const distanceKm = Math.max(1, haversine(from.coords, to.coords) * 1.22);
  return {
    coords,
    cumulative: cumulativeFrom(coords),
    distanceKm,
    durationMin: (distanceKm / speedKmh) * 60,
    source: 'direct'
  };
}

async function fetchOsrm(endpoint, from, to) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ROUTE_TIMEOUT_MS);
  const path = `${from.coords[1].toFixed(5)},${from.coords[0].toFixed(5)};${to.coords[1].toFixed(5)},${to.coords[0].toFixed(5)}`;
  try {
    const response = await fetch(`${endpoint}${path}?overview=full&geometries=geojson&steps=false`, {
      signal: controller.signal,
      credentials: 'omit'
    });
    if (!response.ok) return null;
    const data = await response.json();
    const route = data && data.routes && data.routes[0];
    if (!route || !route.geometry || !Array.isArray(route.geometry.coordinates) || route.geometry.coordinates.length < 2) {
      return null;
    }
    const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const distanceKm = Math.max(1, route.distance / 1000);
    return {
      coords,
      cumulative: cumulativeFrom(coords),
      distanceKm,
      durationMin: Math.max(10, (route.duration || 0) / 60),
      source: 'osrm'
    };
  } catch (error) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* Renvoie toujours un itinéraire : OSRM, cache, ou ligne droite. */
export async function loadRoute(from, to, speedKmh = 80) {
  loadCache();
  const key = cacheKey(from, to);
  const cached = memoryCache.get(key);
  if (cached) return cached;

  for (const endpoint of OSRM_ENDPOINTS) {
    const route = await fetchOsrm(endpoint, from, to);
    if (route) {
      memoryCache.set(key, route);
      persistCache();
      return route;
    }
  }

  const fallback = directRoute(from, to, speedKmh);
  memoryCache.set(key, fallback);
  persistCache();
  return fallback;
}

/* Position (lat/lng) à `km` parcourus sur l'itinéraire. */
export function pointOnRoute(route, km) {
  if (!route || !route.coords || route.coords.length === 0) return null;
  const cumulative = route.cumulative;
  const total = cumulative[cumulative.length - 1] || 0;
  if (total <= 0) return route.coords[0];
  const target = Math.max(0, Math.min(total, km));

  let low = 0;
  let high = cumulative.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (cumulative[mid] < target) low = mid + 1;
    else high = mid;
  }
  const index = Math.max(1, low);
  const before = route.coords[index - 1];
  const after = route.coords[index];
  const segStart = cumulative[index - 1];
  const segLength = cumulative[index] - segStart || 1;
  const t = (target - segStart) / segLength;
  return [
    before[0] + (after[0] - before[0]) * t,
    before[1] + (after[1] - before[1]) * t
  ];
}

export function routeProgressKm(route, ratio) {
  const total = route && route.cumulative ? route.cumulative[route.cumulative.length - 1] : 0;
  return total * Math.max(0, Math.min(1, ratio));
}

export function clearRouteCache() {
  memoryCache.clear();
  try { localStorage.removeItem(CACHE_KEY); } catch (error) { /* ignore */ }
}
