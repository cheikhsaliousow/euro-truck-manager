/* ============================================================
   Arrêts en cours de mission.
   Le camion avance sur son itinéraire, s'arrête au point prévu,
   rejoint la station ou le garage, fait le plein ou la révision,
   puis quitte le site et rejoint la route plus loin vers la
   destination — sans revenir au point d'arrêt.
   ============================================================ */

import { haversine, nearestRoutePoint, pointOnRoute } from './routing.js';

/* Un arrêt ne doit pas transformer la mission en aller-retour absurde :
   seuls les sites proches de l'itinéraire sont proposés. */
export const MAX_STOP_DETOUR_KM = 20;
export const STATION_SERVICE_MINUTES = 10;
export const GARAGE_SERVICE_MINUTES = 90;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

function routeTotal(mission) {
  return Math.max(1, Number(mission && mission.route && mission.route.distanceKm) || 1);
}

/* Choisit le point de réinsertion le plus proche sur la route, mais
   toujours devant le camion et avant la destination. C'est le chemin
   le plus court pour rejoindre la route principale qui continue vers
   l'arrivée. */
const rejoinCache = new WeakMap();
function shortestRejoin(route, site, near, total) {
  const coords = route.coords || [];
  const cumulative = route.cumulative || [];
  if (!coords.length) return null;
  let cache = rejoinCache.get(route);
  if (!cache) {
    cache = new Map();
    rejoinCache.set(route, cache);
  }
  const fromKm = Math.max(0, Number(near && near.km) || 0);
  const key = `${site.coords[0].toFixed(5)},${site.coords[1].toFixed(5)}|${Math.round(fromKm)}|${Math.round(total)}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const minKm = Math.min(total, fromKm + 1);
  const maxConnectorKm = MAX_STOP_DETOUR_KM * 1.5;
  const keepMainRoute = total - fromKm > 2;
  let best = null;

  /* On cherche la réinsertion dans les 40 km qui suivent l'arrêt :
     au-delà, le raccordement serait de toute façon hors limite. */
  const windowKm = minKm + 40;
  let start = Math.max(0, Number(near && near.index) || 0);
  let end = start;
  while (end < coords.length && (Number(cumulative[end]) || 0) < minKm) end += 1;
  start = end;
  while (end < coords.length && (Number(cumulative[end]) || 0) <= windowKm) end += 1;

  for (let index = start; index < end; index += 1) {
    const km = Number(cumulative[index]) || 0;
    if (km < minKm) continue;
    if (km > total + 0.001) continue;
    /* On garde au moins un tronçon de route principale avant l'arrivée. */
    if (keepMainRoute && km >= total - 0.5) continue;
    const connectorKm = haversine(site.coords, coords[index]) * 1.2;
    if (connectorKm > maxConnectorKm) continue;
    if (!best || connectorKm < best.connectorKm - 1e-9) {
      best = { km, point: coords[index], connectorKm };
    }
  }

  if (!best) {
    const km = Math.min(total, fromKm + 1);
    const point = pointOnRoute(route, km) || coords[coords.length - 1];
    const connectorKm = Math.max(0.2, haversine(site.coords, point) * 1.2);
    best = { km, point, connectorKm };
  }
  cache.set(key, best);
  return best;
}

/* Prépare les champs de progression, y compris pour les anciennes
   sauvegardes qui ne les avaient pas encore. */
export function ensureMissionProgress(mission, now = 0) {
  if (!mission || !mission.route) return mission;
  const total = routeTotal(mission);
  if (!Number.isFinite(Number(mission.routeKm))) {
    const depart = Number.isFinite(Number(mission.departAt)) ? Number(mission.departAt) : now;
    const arrive = Number.isFinite(Number(mission.arriveAt)) ? Number(mission.arriveAt) : now;
    const ratio = clamp((now - depart) / Math.max(1, arrive - depart), 0, 1);
    mission.routeKm = total * ratio;
  }
  mission.routeKm = clamp(mission.routeKm, 0, total);
  if (!Number.isFinite(Number(mission.lastUpdateAt))) mission.lastUpdateAt = Number(now) || 0;
  if (!Number.isFinite(Number(mission.baseTravelMin))) {
    mission.baseTravelMin = Math.max(1, (Number(mission.arriveAt) || now) - (Number(mission.departAt) || now));
  }
  if (!Number.isFinite(Number(mission.speedKmh)) || Number(mission.speedKmh) <= 0) {
    mission.speedKmh = total / Math.max(1, Number(mission.baseTravelMin) / 60);
  }
  if (!Number.isFinite(Number(mission.delayMinutes))) mission.delayMinutes = 0;
  if (!Number.isFinite(Number(mission.fuelPrepaid))) mission.fuelPrepaid = 0;
  if (!Number.isFinite(Number(mission.distanceDrivenKm))) {
    mission.distanceDrivenKm = Number(mission.routeKm) || 0;
  }
  if (!Array.isArray(mission.stops)) mission.stops = [];
  if (mission.stop && !['pending', 'detour', 'service', 'return'].includes(mission.stop.state)) {
    mission.stop = null;
  }
  if (mission.stop && !Number.isFinite(Number(mission.stop.rejoinKm))) {
    mission.stop.rejoinKm = Math.min(total, (Number(mission.stop.km) || 0) + 8);
    mission.stop.connectorMinutes = Number(mission.stop.connectorMinutes) || Number(mission.stop.detourMinutes) || 3;
    mission.stop.connectorKm = Number(mission.stop.connectorKm) || 0;
    if (mission.stop.state !== 'pending') {
      mission.stop.returnEnd = Math.max(
        Number(mission.stop.returnEnd) || 0,
        (Number(mission.stop.serviceEnd) || 0) + mission.stop.connectorMinutes
      );
    }
  }
  return mission;
}

/* Construit un projet d'arrêt pour un site. Renvoie null si le site
   est derrière le camion, trop loin de l'itinéraire ou déjà dépassé. */
export function stopPlanForSite(mission, site, now = 0, maxDetourKm = MAX_STOP_DETOUR_KM) {
  if (!mission || !mission.route || !site) return null;
  ensureMissionProgress(mission, now);
  if (mission.stop) return null;
  const total = routeTotal(mission);
  const currentKm = Number(mission.routeKm) || 0;
  const near = nearestRoutePoint(mission.route, site.coords);
  if (!near) return null;
  if (near.km <= currentKm + 1) return null;
  if (near.km >= total - 1) return null;
  const detourKm = near.distanceKm * 1.2;
  if (detourKm > maxDetourKm) return null;

  const speed = Math.max(30, Number(mission.speedKmh) || 60);
  const detourMinutes = Math.max(1, Math.round((detourKm / speed) * 60) + 2);
  const serviceMinutes = site.kind === 'garage' ? GARAGE_SERVICE_MINUTES : STATION_SERVICE_MINUTES;

  /* Après le service, le camion ne revient pas au point d'arrêt : il
     rejoint le point de la route qui donne le trajet total le plus court
     vers la destination. */
  const rejoin = shortestRejoin(mission.route, site, near, total);
  const rejoinKm = rejoin ? rejoin.km : Math.min(total, near.km + 8);
  const connectorKm = rejoin ? rejoin.connectorKm : Math.max(0.2, detourKm);
  const connectorMinutes = Math.max(1, Math.round((connectorKm / speed) * 60) + 2);

  return {
    siteId: site.id,
    siteName: site.name,
    city: site.city,
    kind: site.kind,
    km: near.km,
    detourKm,
    detourMinutes,
    serviceMinutes,
    rejoinKm,
    connectorKm,
    connectorMinutes,
    totalMinutes: detourMinutes + serviceMinutes + connectorMinutes,
    kmAhead: near.km - currentKm
  };
}

export function startStop(mission, plan, now = 0) {
  if (!mission || !plan) return null;
  ensureMissionProgress(mission, now);
  if (mission.stop) return null;
  mission.stop = {
    ...plan,
    state: 'pending',
    scheduledAt: Number(now) || 0,
    startedAt: 0,
    detourEnd: 0,
    serviceEnd: 0,
    returnEnd: 0,
    cost: 0,
    result: ''
  };
  mission.arriveAt = missionEta(mission, now);
  return mission.stop;
}

export function cancelPendingStop(mission, now = 0) {
  if (!mission || !mission.stop || mission.stop.state !== 'pending') return false;
  mission.stop = null;
  mission.arriveAt = missionEta(mission, now);
  return true;
}

/* Heure d'arrivée estimée, arrêt éventuel inclus. */
export function missionEta(mission, now = 0) {
  if (!mission || !mission.route) return Number(now) || 0;
  ensureMissionProgress(mission, now);
  const total = routeTotal(mission);
  const kmLeft = Math.max(0, total - (Number(mission.routeKm) || 0));
  const speed = Math.max(30, Number(mission.speedKmh) || 60);
  const driveMinutes = (kmLeft / speed) * 60;
  if (mission.phase === 'loading') {
    return Math.max(now, Number(mission.departAt) || now) + driveMinutes
      + (mission.stop ? Number(mission.stop.totalMinutes) || 0 : 0);
  }
  if (!mission.stop) return now + driveMinutes;
  if (mission.stop.state === 'pending') {
    const kmToStop = Math.max(0, Number(mission.stop.km) - (Number(mission.routeKm) || 0));
    const afterRejoin = Math.max(0, total - (Number(mission.stop.rejoinKm) || 0));
    return now + ((kmToStop + afterRejoin) / speed) * 60
      + (Number(mission.stop.totalMinutes) || 0);
  }
  /* Pendant le détour, le service et le trajet vers la route, l'ETA
     se cale sur la fin du raccordement puis repart depuis le point
     de réinsertion, plus loin devant. */
  const until = Number(mission.stop.returnEnd);
  const afterRejoin = Math.max(0, total - (Number(mission.stop.rejoinKm) || 0));
  return Math.max(now, until || now) + (afterRejoin / speed) * 60;
}

/* Fait avancer la mission jusqu'à `now`. `onService` est appelé une
   seule fois, au moment où le plein ou la révision doit être appliqué. */
export function advanceMissionProgress(mission, now, onService = null) {
  const result = { changed: false, completed: false, serviced: false, events: [] };
  if (!mission || !mission.route) return result;
  ensureMissionProgress(mission, now);
  if (mission.phase !== 'driving') {
    mission.arriveAt = missionEta(mission, now);
    return result;
  }

  const total = routeTotal(mission);
  const speed = Math.max(30, Number(mission.speedKmh) || 60);
  const from = Number.isFinite(Number(mission.lastUpdateAt)) ? Number(mission.lastUpdateAt) : now;
  let remaining = Math.max(0, now - from);
  if (remaining <= 0.0001) {
    mission.arriveAt = missionEta(mission, now);
    return result;
  }

  let cursor = from;
  let guard = 0;
  while (remaining > 0.0001 && guard < 80) {
    guard += 1;

    if (mission.stop) {
      const stop = mission.stop;
      if (stop.state === 'pending') {
        const kmToStop = Math.max(0, Number(stop.km) - mission.routeKm);
        const minutesToStop = (kmToStop / speed) * 60;
        if (minutesToStop > remaining) {
          const beforeKm = mission.routeKm;
          mission.routeKm = Math.min(total, mission.routeKm + (remaining * speed) / 60);
          mission.distanceDrivenKm = (Number(mission.distanceDrivenKm) || 0)
            + Math.max(0, mission.routeKm - beforeKm);
          remaining = 0;
          break;
        }
        const beforeStopKm = mission.routeKm;
        mission.routeKm = Math.min(total, Number(stop.km));
        mission.distanceDrivenKm = (Number(mission.distanceDrivenKm) || 0)
          + Math.max(0, mission.routeKm - beforeStopKm)
          + Math.max(0, Number(stop.detourKm) || 0);
        cursor += minutesToStop;
        remaining -= minutesToStop;
        const startAt = cursor;
        stop.state = 'detour';
        stop.startedAt = startAt;
        stop.detourEnd = startAt + Number(stop.detourMinutes || 0);
        stop.serviceEnd = stop.detourEnd + Number(stop.serviceMinutes || 0);
        stop.returnEnd = stop.serviceEnd + Number(stop.connectorMinutes || stop.detourMinutes || 0);
        result.changed = true;
        result.events.push({ type: 'stop-start', stop: { ...stop } });
        continue;
      }

      const until = stop.state === 'detour'
        ? Number(stop.detourEnd)
        : stop.state === 'service'
          ? Number(stop.serviceEnd)
          : Number(stop.returnEnd);
      if (now < until) {
        remaining = 0;
        break;
      }

      const phaseMinutes = Math.max(0, until - cursor);
      cursor = until;
      remaining -= phaseMinutes;

      if (stop.state === 'detour') {
        stop.state = 'service';
        result.changed = true;
        result.events.push({ type: 'stop-arrive', stop: { ...stop } });
        continue;
      }
      if (stop.state === 'service') {
        if (typeof onService === 'function') onService(mission, stop, until);
        stop.state = 'return';
        mission.distanceDrivenKm = (Number(mission.distanceDrivenKm) || 0)
          + Math.max(0, Number(stop.connectorKm) || 0);
        result.serviced = true;
        result.changed = true;
        result.events.push({ type: 'stop-serviced', stop: { ...stop } });
        continue;
      }
      if (stop.state === 'return') {
        const finished = { ...stop, finishedAt: until };
        /* On reprend la route au point de réinsertion, devant le camion.
           Il ne revient jamais au point où il a quitté l'itinéraire. */
        mission.routeKm = Math.max(mission.routeKm, Math.min(total, Number(stop.rejoinKm) || mission.routeKm));
        mission.stops.push(finished);
        mission.stop = null;
        result.changed = true;
        result.events.push({ type: 'stop-end', stop: finished });
        continue;
      }
    }

    const kmLeft = Math.max(0, total - mission.routeKm);
    const minutesLeft = (kmLeft / speed) * 60;
    if (minutesLeft > remaining) {
      const beforeKm = mission.routeKm;
      mission.routeKm = Math.min(total, mission.routeKm + (remaining * speed) / 60);
      mission.distanceDrivenKm = (Number(mission.distanceDrivenKm) || 0)
        + Math.max(0, mission.routeKm - beforeKm);
      remaining = 0;
      break;
    }
    const beforeKm = mission.routeKm;
    mission.routeKm = total;
    mission.distanceDrivenKm = (Number(mission.distanceDrivenKm) || 0)
      + Math.max(0, mission.routeKm - beforeKm);
    cursor += minutesLeft;
    remaining = 0;
  }

  if (!mission.stop && mission.routeKm >= total - 1e-6) {
    mission.routeKm = total;
    result.completed = true;
  }

  mission.lastUpdateAt = now;
  mission.arriveAt = missionEta(mission, now);
  return result;
}
