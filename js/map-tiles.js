/* ============================================================
   Tuiles de carte : cache persistant + préchargement
   - chaque tuile vue est stockée dans IndexedDB : au retour sur une
     zone, elle s'affiche instantanément, sans réseau ;
   - les tuiles autour de la vue sont préchargées après un arrêt de
     glissement, pour que le prochain déplacement soit déjà prêt ;
   - pendant le chargement, la tuile parente déjà en cache sert de
     fond : plus de carré blanc.
   ============================================================ */

const DB_NAME = 'ecm-map-tiles';
const STORE = 'tiles';
const MAX_TILES = coarsePointer() ? 2500 : 5000;

let dbPromise = null;
let putCounter = 0;

function coarsePointer() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(resolve => {
    try {
      if (!window.indexedDB) { resolve(null); return; }
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch (error) {
      resolve(null);
    }
  });
  return dbPromise;
}

async function withStore(mode, action) {
  const db = await openDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let result = null;
      const request = action(store);
      if (request) {
        request.onsuccess = () => { result = request.result; };
        request.onerror = () => { result = null; };
      }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch (error) {
      resolve(null);
    }
  });
}

/* Tuiles en cache servies instantanément, sans réseau. */
function getCachedTile(key) {
  return withStore('readonly', store => store.get(key)).then(entry => entry && entry.blob ? entry : null);
}

async function putCachedTile(key, blob) {
  await withStore('readwrite', store => store.put({ blob, t: Date.now() }, key));
  putCounter += 1;
  if (putCounter % (coarsePointer() ? 200 : 120) === 0) trimCache();
}

async function trimCache() {
  const count = await withStore('readonly', store => store.count());
  if (!count || count <= MAX_TILES) return;
  const db = await openDb();
  if (!db) return;
  const excess = count - MAX_TILES + 300;
  try {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    let removed = 0;
    const cursorRequest = store.openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor || removed >= excess) return;
      cursor.delete();
      removed += 1;
      cursor.continue();
    };
  } catch (error) { /* cache non critique */ }
}

function templateUrl(template, x, y, z) {
  return template
    .replace('{x}', x)
    .replace('{y}', y)
    .replace('{z}', z)
    .replace('{r}', '');
}

const pending = new Map();
const memoryTiles = new Map();
const MEMORY_TILE_LIMIT = 300;

function rememberTile(url, blob) {
  memoryTiles.set(url, blob);
  if (memoryTiles.size > MEMORY_TILE_LIMIT) {
    const oldest = memoryTiles.keys().next().value;
    memoryTiles.delete(oldest);
  }
}

// Keep the first URL as the cache key; try mirrors in order.
function loadTileBlob(urlOrUrls) {
  const urls = (Array.isArray(urlOrUrls) ? urlOrUrls : [urlOrUrls]).filter(Boolean);
  if (!urls.length) return Promise.resolve(null);
  const cacheKey = urls[0];
  const inMemory = memoryTiles.get(cacheKey);
  if (inMemory) return Promise.resolve(inMemory);

  const existing = pending.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    for (const url of urls) {
      try {
        const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
        if (!response.ok) continue;
        const blob = await response.blob();
        rememberTile(cacheKey, blob);
        return blob;
      } catch (error) {
        /* Essaye le miroir suivant. */
      }
    }
    return null;
  })().finally(() => {
    pending.delete(cacheKey);
  });

  pending.set(cacheKey, promise);
  return promise;
}

/* Fond affiché sous la tuile pendant son chargement : parente en cache. */

export function createCachedTileLayer(template, options = {}) {
  const templates = (Array.isArray(template) ? template : [template]).filter(Boolean);
  const primaryTemplate = templates[0] || template;
  const CachedTiles = L.TileLayer.extend({
    createTile(coords, done) {
      const tile = document.createElement('img');
      tile.alt = '';
      tile.setAttribute('role', 'presentation');
      const key = `${coords.z}/${coords.x}/${coords.y}`;
      const urls = templates.map(item => templateUrl(item, coords.x, coords.y, coords.z));
      const url = urls[0] || this.getTileUrl(coords);
      let settled = false;
      const finish = (error = null) => {
        if (settled) return;
        settled = true;
        done(error, tile);
      };

      const showBlob = (blob) => {
        const objectUrl = URL.createObjectURL(blob);
        tile.onload = () => {
          URL.revokeObjectURL(objectUrl);
          finish();
        };
        tile.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          tile.onload = null;
          tile.onerror = null;
          showRemote(0);
        };
        tile.src = objectUrl;
      };

      /* Essaie les miroirs dans l'ordre, puis signale l'échec à Leaflet. */
      const showRemote = (index = 0) => {
        if (index >= urls.length) {
          tile.style.visibility = 'hidden';
          finish(new Error('Tuile indisponible'));
          return;
        }
        tile.onload = () => finish();
        tile.onerror = () => {
          tile.onload = null;
          tile.onerror = null;
          showRemote(index + 1);
        };
        tile.src = urls[index];
      };

      /* Une tuile peut être demandée par les deux calques en même temps.
         On réutilise le blob en mémoire ou la requête déjà en cours. */
      const inMemory = memoryTiles.get(url);
      if (inMemory) {
        showBlob(inMemory);
        return tile;
      }
      const inFlight = pending.get(url);
      if (inFlight) {
        inFlight.then(blob => {
          if (blob) showBlob(blob);
          else showRemote(0);
        });
        return tile;
      }

      getCachedTile(key).then(entry => {
        if (entry) {
          showBlob(entry.blob);
          return;
        }
        /* Une seule requête : le blob sert à l'affichage ET au cache. */
        loadTileBlob(urls).then(blob => {
          if (!blob) {
            showRemote(0);
            return;
          }
          putCachedTile(key, blob);
          showBlob(blob);
        }).catch(() => showRemote(0));
      });
      return tile;
    }
  });
  return new CachedTiles(primaryTemplate, options);
}

/* Précharge une couronne de tuiles autour de la vue courante. */
export function prefetchTilesAround(map, template, { pad = 0.5, limit = 90 } = {}) {
  if (!map) return;
  const bounds = map.getBounds().pad(pad);
  const zoom = Math.round(map.getZoom());
  const jobs = [];
  const collect = (z) => {
    const tileSize = 256;
    const maxIndex = 2 ** z;
    const nw = map.project(bounds.getNorthWest(), z).divideBy(tileSize).floor();
    const se = map.project(bounds.getSouthEast(), z).divideBy(tileSize).floor();
    for (let x = Math.max(0, nw.x); x <= Math.min(maxIndex - 1, se.x); x += 1) {
      for (let y = Math.max(0, nw.y); y <= Math.min(maxIndex - 1, se.y); y += 1) {
        if (jobs.length >= limit) return;
        jobs.push({ x, y, z });
      }
    }
  };
  collect(zoom);
  runTileJobs(template, jobs, coarsePointer() ? 4 : 6);
}/* Précharge en arrière-plan toute la zone de jeu aux zooms de survol :
   le premier glissement est alors aussi fluide que les suivants. */
export function preloadRegionTiles(map, template, { bounds, minZoom = 3, maxZoom = 7, limit = 700 } = {}) {
  if (!map || !bounds) return;
  const jobs = [];
  const tileSize = 256;
  for (let z = minZoom; z <= maxZoom; z += 1) {
    const maxIndex = 2 ** z;
    const nw = map.project(bounds.getNorthWest(), z).divideBy(tileSize).floor();
    const se = map.project(bounds.getSouthEast(), z).divideBy(tileSize).floor();
    for (let x = Math.max(0, nw.x); x <= Math.min(maxIndex - 1, se.x); x += 1) {
      for (let y = Math.max(0, nw.y); y <= Math.min(maxIndex - 1, se.y); y += 1) {
        if (jobs.length >= limit) break;
        jobs.push({ x, y, z });
      }
      if (jobs.length >= limit) break;
    }
    if (jobs.length >= limit) break;
  }
  runTileJobs(template, jobs, 3, 60);
}

function runTileJobs(template, jobs, concurrency, pauseMs = 0) {
  let index = 0;
  let active = 0;
  const runNext = () => {
    while (active < concurrency && index < jobs.length) {
      const job = jobs[index];
      index += 1;
      const key = `${job.z}/${job.x}/${job.y}`;
      active += 1;
      getCachedTile(key).then(entry => {
        if (!entry) {
          const url = templateUrl(template, job.x, job.y, job.z);
          return loadTileBlob(url).then(blob => { if (blob) return putCachedTile(key, blob); });
        }
        return null;
      }).finally(() => {
        active -= 1;
        if (pauseMs && index % 8 === 0) {
          setTimeout(runNext, pauseMs);
        } else {
          runNext();
        }
      });
    }
  };
  runNext();
}
