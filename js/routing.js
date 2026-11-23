/* ============================================================
   Itinéraires routiers.
   1. Graphe routier local (assets/routes) : vrai tracé OSM,
      aucun réseau, fonctionne hors ligne.
   2. OSRM public si le graphe ne couvre pas la liaison.
   3. Courbe de secours entre les deux villes.
   La position du camion est ensuite déduite de l'heure de jeu :
   on n'anime jamais un trajet image par image.
   ============================================================ */

const OSRM_ENDPOINTS = [
  'https://router.project-osrm.org/route/v1/driving/',
  'https://routing.openstreetmap.de/routed-car/route/v1/driving/'
];
const ROUTE_TIMEOUT_MS = 9000;
const CACHE_KEY = 'etm.routes.v3';
const CACHE_LIMIT = 250;

const GRAPH_URL = 'assets/routes/graph.json';
const EDGE_URL = 'assets/routes/e/';

const memoryCache = new Map();
const edgeCache = new Map();
let cacheLoaded = false;
let graphPromise = null;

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
    localStorage.removeItem('etm.routes.v1');
    localStorage.removeItem('etm.routes.v2');
  } catch (error) { /* ignore */ }
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    Object.keys(parsed || {}).forEach(key => memoryCache.set(key, parsed[key]));
  } catch (error) { /* cache non critique */ }
}

function persistCache() {
  try {
    /* Une courbe de secours n'est jamais conservée : au prochain essai,
       on retente OSRM puis le graphe routier local. */
    const entries = Array.from(memoryCache.entries())
      .filter(([, value]) => value && value.source !== 'direct')
      .slice(-CACHE_LIMIT);
    const obj = {};
    entries.forEach(([key, value]) => { obj[key] = value; });
    localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch (error) { /* quota ou stockage indisponible */ }
}

function cacheKey(from, to) {
  const name = city => (city && city.name ? city.name : '');
  if (name(from) && name(to)) return `${name(from)}>${name(to)}`;
  return `${from.coords[0].toFixed(3)},${from.coords[1].toFixed(3)}>${to.coords[0].toFixed(3)},${to.coords[1].toFixed(3)}`;
}

function cumulativeFrom(coords) {
  const cumulative = [0];
  for (let i = 1; i < coords.length; i += 1) {
    cumulative.push(cumulative[i - 1] + haversine(coords[i - 1], coords[i]));
  }
  return cumulative;
}

/* ─────────────── Graphe routier local ─────────────── */

async function loadGraph() {
  if (!graphPromise) {
    graphPromise = fetch(GRAPH_URL, { cache: 'force-cache' })
      .then(response => (response.ok ? response.json() : null))
      .catch(() => null);
  }
  return graphPromise;
}

async function loadEdge(id) {
  if (edgeCache.has(id)) return edgeCache.get(id);
  const promise = fetch(`${EDGE_URL}${id}.json`, { cache: 'force-cache' })
    .then(response => (response.ok ? response.json() : null))
    .catch(() => null);
  edgeCache.set(id, promise);
  return promise;
}

function graphAdjacency(graph) {
  if (graph._adjacency) return graph._adjacency;
  const adjacency = new Map();
  Object.keys(graph.cities || {}).forEach(name => adjacency.set(name, []));
  (graph.edges || []).forEach(edge => {
    if (!adjacency.has(edge.a)) adjacency.set(edge.a, []);
    if (!adjacency.has(edge.b)) adjacency.set(edge.b, []);
    adjacency.get(edge.a).push({ to: edge.b, km: edge.km, edge });
    adjacency.get(edge.b).push({ to: edge.a, km: edge.km, edge });
  });
  graph._adjacency = adjacency;
  return adjacency;
}

function shortestGraphPath(graph, from, to) {
  if (!graph || !from || !to) return null;
  const adjacency = graphAdjacency(graph);
  if (!adjacency.has(from) || !adjacency.has(to)) return null;
  if (from === to) return [];

  const distances = new Map([[from, 0]]);
  const previous = new Map();
  const visited = new Set();

  while (visited.size < adjacency.size) {
    let best = null;
    for (const [node, distance] of distances) {
      if (visited.has(node)) continue;
      if (!best || distance < best.distance) best = { node, distance };
    }
    if (!best) break;
    if (best.node === to) break;
    visited.add(best.node);
    for (const link of adjacency.get(best.node) || []) {
      const next = best.distance + link.km;
      if (next < (distances.get(link.to) ?? Infinity)) {
        distances.set(link.to, next);
        previous.set(link.to, { node: best.node, edge: link.edge });
      }
    }
  }
  if (!previous.has(to)) return null;

  const steps = [];
  let current = to;
  while (current !== from) {
    const step = previous.get(current);
    if (!step) return null;
    steps.push({ from: step.node, to: current, edge: step.edge });
    current = step.node;
  }
  return steps.reverse();
}

function nearestGraphCity(graph, coords) {
  if (!graph || !Array.isArray(coords)) return null;
  let best = null;
  Object.entries(graph.cities || {}).forEach(([name, city]) => {
    if (!city || !Array.isArray(city.point)) return;
    const km = haversine(coords, city.point);
    if (!best || km < best.km) best = { name, km };
  });
  return best;
}

function dedupePush(coords, point) {
  const last = coords[coords.length - 1];
  if (last && Math.abs(last[0] - point[0]) < 0.00001 && Math.abs(last[1] - point[1]) < 0.00001) return;
  coords.push(post(point));
}

/* Point sans mutation : évite de partager les tableaux du graphe. */
function post(point) {
  return [Number(point[0]), Number(point[1])];
}

async function localRoute(from, to, speedKmh = 80) {
  if (!from || !to || !Array.isArray(from.coords) || !Array.isArray(to.coords)) return null;
  const graph = await loadGraph();
  if (!graph || !graph.cities) return null;

  const directStart = from.name && graph.cities[from.name] ? from.name : null;
  const directEnd = to.name && graph.cities[to.name] ? to.name : null;
  const startNode = directStart || (nearestGraphCity(graph, from.coords) || {}).name;
  const endNode = directEnd || (nearestGraphCity(graph, to.coords) || {}).name;
  if (!startNode || !endNode) return null;

  const steps = shortestGraphPath(graph, startNode, endNode);
  if (!steps) return null;

  const segments = await Promise.all(steps.map(step => loadEdge(step.edge.id)));
  if (segments.some(segment => !Array.isArray(segment) || segment.length < 2)) return null;

  const coords = [];
  dedupePush(coords, from.coords);
  dedupePush(coords, graph.cities[startNode].point);
  steps.forEach((step, index) => {
    const edge = step.edge;
    const segment = edge.a === step.from ? segments[index] : segments[index].slice().reverse();
    segment.forEach(point => dedupePush(coords, point));
  });
  dedupePush(coords, graph.cities[endNode].point);
  dedupePush(coords, to.coords);
  if (coords.length < 2) return null;

  const cumulative = cumulativeFrom(coords);
  const distanceKm = Math.max(1, cumulative[cumulative.length - 1]);
  return {
    coords,
    cumulative,
    distanceKm,
    durationMin: (distanceKm / speedKmh) * 60,
    source: 'local'
  };
}

/* ─────────────── Secours ─────────────── */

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

/* Renvoie toujours un itinéraire : OSRM en ligne, graphe local hors ligne, puis secours. */
export async function loadRoute(from, to, speedKmh = 80) {
  loadCache();
  const key = cacheKey(from, to);
  const cached = memoryCache.get(key);
  if (cached && cached.source !== 'direct') return cached;
  /* Ancien tracé direct : on retente une vraie route au lieu de le garder. */
  if (cached) memoryCache.delete(key);

  /* En ligne : OSRM donne le tracé routier le plus fidèle. */
  for (const endpoint of (navigator.onLine === false ? [] : OSRM_ENDPOINTS)) {
    const route = await fetchOsrm(endpoint, from, to);
    if (route) {
      memoryCache.set(key, route);
      /* Une géométrie OSRM très détaillée ne tient pas dans localStorage. */
      if (route.coords.length <= 1200) persistCache();
      return route;
    }
  }

  /* Hors ligne : graphe routier embarqué. */
  const local = await localRoute(from, to, speedKmh);
  /* Un détour de plus de 50 % trahit un maillon manquant dans le graphe
     (ex. Paris–Lille via Bruxelles) : on préfère alors l'itinéraire
     direct, plus proche de la réalité et de l'économie du jeu. */
  const straightKm = Math.max(1, haversine(from.coords, to.coords));
  if (local && local.distanceKm <= straightKm * 1.5) {
    memoryCache.set(key, local);
    return local;
  }

  const fallback = directRoute(from, to, speedKmh);
  memoryCache.set(key, fallback);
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

/* Point de l'itinéraire le plus proche d'un lieu (station, garage). */
const nearestCache = new WeakMap();
export function nearestRoutePoint(route, coords) {
  if (!route || !Array.isArray(route.coords) || !route.coords.length || !coords) return null;
  let cache = nearestCache.get(route);
  if (!cache) {
    cache = new Map();
    nearestCache.set(route, cache);
  }
  const key = `${coords[0].toFixed(5)},${coords[1].toFixed(5)}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const cumulative = route.cumulative || cumulativeFrom(route.coords);
  const points = route.coords;
  const count = points.length;
  let bestIndex = 0;
  let bestDistance = Infinity;

  /* Les tracés OSM contiennent des milliers de points. On échantillonne
     le tracé puis on affine autour des meilleurs points : le résultat
     reste précis au segment, sans rescanner 7 000 points pour chaque site.
     On garde plusieurs candidats car un tracé peut passer deux fois près
     du même lieu. */
  const step = Math.max(1, Math.floor(count / 420));
  const top = [];
  for (let index = 0; index < count; index += step) {
    const km = haversine(points[index], coords);
    if (km < bestDistance) {
      bestDistance = km;
      bestIndex = index;
    }
    if (top.length < 4 || km < top[top.length - 1][1]) {
      let position = top.length;
      while (position > 0 && top[position - 1][1] > km) position -= 1;
      top.splice(position, 0, [index, km]);
      if (top.length > 4) top.pop();
    }
  }
  if (step > 1) {
    for (const [sampleIndex] of top) {
      const from = Math.max(0, sampleIndex - step - 2);
      const to = Math.min(count - 1, sampleIndex + step + 2);
      for (let index = from; index <= to; index += 1) {
        const km = haversine(points[index], coords);
        if (km < bestDistance) {
          bestDistance = km;
          bestIndex = index;
        }
      }
    }
  }

  const result = {
    index: bestIndex,
    km: cumulative[bestIndex] || 0,
    distanceKm: bestDistance,
    point: points[bestIndex]
  };
  cache.set(key, result);
  return result;
}

export function routeProgressKm(route, ratio) {
  if (!route || !route.cumulative || !route.cumulative.length) return 0;
  const total = route.cumulative[route.cumulative.length - 1] || 0;
  return total * Math.max(0, Math.min(1, Number(ratio) || 0));
}

export function clearRouteCache() {
  memoryCache.clear();
  edgeCache.clear();
  try { localStorage.removeItem(CACHE_KEY); } catch (error) { /* ignore */ }
}
