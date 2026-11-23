/* ============================================================
   Arrêts en cours de mission : progression, détours et reprise.
   Lancement : node --test tests/mission-stops.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  advanceMissionProgress, cancelPendingStop, ensureMissionProgress,
  missionEta, startStop, stopPlanForSite, GARAGE_SERVICE_MINUTES
} from '../js/mission-stops.js';
import { haversine } from '../js/routing.js';

function makeRoute(distanceKm = 100, points = 41) {
  const coords = Array.from({ length: points }, (_, index) => [
    45 + index * 0.01,
    2 + index * 0.01
  ]);
  const cumulative = coords.map((_, index) => (index * distanceKm) / (points - 1));
  return { coords, cumulative, distanceKm };
}

function makeMission({ total = 100, speed = 60, routeKm = 0, departAt = 0 } = {}) {
  const route = makeRoute(total);
  return {
    phase: 'driving',
    route,
    routeKm,
    lastUpdateAt: departAt,
    departAt,
    arriveAt: departAt + (total / speed) * 60,
    baseTravelMin: (total / speed) * 60,
    speedKmh: speed,
    stop: null,
    stops: [],
    fuelPrepaid: 0
  };
}

function siteAt(route, ratio, kind = 'station') {
  const index = Math.max(0, Math.min(route.coords.length - 1, Math.round(ratio * (route.coords.length - 1))));
  return {
    id: `${kind}_${ratio}`,
    name: kind === 'garage' ? 'Garage Test' : 'Station Test',
    city: 'Ville',
    kind,
    coords: route.coords[index]
  };
}

function rng(seed = 123456789) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test('un arrêt au milieu du trajet gèle la progression puis reprend plus loin', () => {
  const mission = makeMission({ total: 100, speed: 60 });
  const site = siteAt(mission.route, 0.5);
  const plan = stopPlanForSite(mission, site, 0);
  assert.ok(plan);
  assert.equal(Math.round(plan.km), 50);
  startStop(mission, plan, 0);
  assert.equal(mission.stop.state, 'pending');

  advanceMissionProgress(mission, 49, () => {});
  assert.ok(mission.routeKm <= 50.001);
  assert.equal(mission.stop.state, 'pending');

  advanceMissionProgress(mission, 50, () => {});
  assert.ok(Math.abs(mission.routeKm - 50) < 0.001);
  assert.equal(mission.stop.state, 'detour');

  advanceMissionProgress(mission, mission.stop.detourEnd, () => {});
  assert.equal(mission.stop.state, 'service');
  assert.ok(Math.abs(mission.routeKm - 50) < 0.001);

  let services = 0;
  advanceMissionProgress(mission, mission.stop.serviceEnd, () => { services += 1; });
  assert.equal(services, 1);
  assert.equal(mission.stop.state, 'return');
  assert.ok(Math.abs(mission.routeKm - 50) < 0.001);

  const returnEnd = mission.stop.returnEnd;
  const rejoinKm = mission.stop.rejoinKm;
  assert.ok(rejoinKm > 50, 'la réinsertion doit être devant le point d’arrêt');
  advanceMissionProgress(mission, returnEnd, () => {});
  assert.equal(mission.stop, null);
  assert.ok(Math.abs(mission.routeKm - rejoinKm) < 1e-6);
  assert.ok(mission.routeKm > 50, 'le camion ne revient pas au point d’arrêt');

  advanceMissionProgress(mission, returnEnd + 10, () => {});
  assert.ok(mission.routeKm > rejoinKm);
  assert.ok(mission.routeKm <= 100);
});

test('un arrêt ne peut pas être programmé derrière le camion', () => {
  const mission = makeMission({ total: 100, speed: 60, routeKm: 60 });
  const behind = siteAt(mission.route, 0.2);
  const ahead = siteAt(mission.route, 0.8);
  assert.equal(stopPlanForSite(mission, behind, 0), null);
  assert.ok(stopPlanForSite(mission, ahead, 0));
});

test('le point de réinsertion minimise le trajet de retour vers la route', () => {
  const mission = makeMission({ total: 200, speed: 70 });
  const site = {
    id: 'offset',
    name: 'Station décalée',
    city: 'Ville',
    kind: 'station',
    coords: [45.25, 2.35]
  };
  const plan = stopPlanForSite(mission, site, 0);
  assert.ok(plan);
  assert.ok(plan.rejoinKm > plan.km + 0.9, 'la réinsertion doit être devant');

  const route = mission.route;
  const total = route.distanceKm;
  let shortest = Infinity;
  for (let index = 0; index < route.coords.length; index += 1) {
    const km = route.cumulative[index];
    if (km < plan.km + 1) continue;
    if (km >= total - 0.5) continue;
    shortest = Math.min(shortest, haversine(site.coords, route.coords[index]) * 1.2);
  }
  assert.ok(shortest < Infinity);
  assert.ok(Math.abs(plan.connectorKm - shortest) < 1e-6, 'le raccordement doit être le plus court');
});

test('un site trop éloigné de l’itinéraire est refusé', () => {
  const mission = makeMission({ total: 100, speed: 60 });
  const far = { id: 'far', name: 'Loin', city: 'X', kind: 'garage', coords: [10, 10] };
  assert.equal(stopPlanForSite(mission, far, 0), null);

  const point = mission.route.coords[20];
  const close = {
    id: 'close', name: 'Proche', city: 'X', kind: 'station',
    coords: [point[0], point[1] + 0.05]
  };
  const tooFar = {
    id: 'too-far', name: 'Trop loin', city: 'X', kind: 'station',
    coords: [point[0], point[1] + 0.30]
  };
  assert.ok(stopPlanForSite(mission, close, 0), 'un site proche doit être accepté');
  assert.equal(stopPlanForSite(mission, tooFar, 0), null, 'un site à plus de 20 km doit être refusé');
});

test('le plein automatique accepte un détour plus large que la limite manuelle', () => {
  const mission = makeMission({ total: 200, speed: 70 });
  const point = mission.route.coords[20];
  const site = {
    id: 'station_detour', name: 'Station détour', city: 'X', kind: 'station',
    coords: [point[0], point[1] + 0.28]
  };
  assert.equal(
    stopPlanForSite(mission, site, 0),
    null,
    'le détour par défaut reste limité à 20 km'
  );
  const plan = stopPlanForSite(mission, site, 0, 40);
  assert.ok(plan, 'le détour élargi doit accepter la station');
  assert.ok(plan.detourKm > 20 && plan.detourKm <= 40);
  assert.ok(plan.rejoinKm > plan.km, 'la réinsertion doit rester devant l’arrêt');
});

test('annuler un arrêt encore prévu laisse la mission continuer', () => {
  const mission = makeMission({ total: 80, speed: 60 });
  const site = siteAt(mission.route, 0.5, 'garage');
  const plan = stopPlanForSite(mission, site, 0);
  startStop(mission, plan, 0);
  assert.equal(cancelPendingStop(mission, 1), true);
  assert.equal(mission.stop, null);
  advanceMissionProgress(mission, 40, () => {});
  assert.ok(mission.routeKm > 0);
});

test('les missions sans progression sont migrées sans saut', () => {
  const mission = makeMission({ total: 120, speed: 60 });
  delete mission.routeKm;
  delete mission.lastUpdateAt;
  ensureMissionProgress(mission, 30);
  assert.ok(mission.routeKm > 0 && mission.routeKm < 120);
  assert.ok(Number(mission.speedKmh) > 0);
});

test('500 simulations aléatoires ne font jamais reculer le camion', () => {
  const random = rng(987654321);
  let services = 0;
  let completedCount = 0;

  for (let run = 0; run < 500; run += 1) {
    const total = 50 + random() * 450;
    const speed = 40 + random() * 70;
    const mission = makeMission({ total, speed });
    const site = siteAt(mission.route, 0.15 + random() * 0.7, random() < 0.5 ? 'station' : 'garage');
    const plan = stopPlanForSite(mission, site, 0);
    assert.ok(plan, `run ${run} : aucun arrêt possible`);
    plan.detourKm = random() * 25;
    plan.detourMinutes = Math.max(1, Math.round((plan.detourKm / speed) * 60));
    plan.serviceMinutes = plan.kind === 'garage' ? GARAGE_SERVICE_MINUTES : 10;
    plan.totalMinutes = plan.detourMinutes + plan.serviceMinutes + plan.connectorMinutes;
    startStop(mission, plan, 0);

    let now = 0;
    let previousKm = mission.routeKm;
    let previousEta = missionEta(mission, 0);
    let serviced = 0;
    let completed = false;
    for (let step = 0; step < 200 && !completed; step += 1) {
      now += 1 + random() * 35;
      const result = advanceMissionProgress(mission, now, () => { serviced += 1; services += 1; });
      assert.ok(mission.routeKm >= previousKm - 1e-6, `run ${run} : recul de ${previousKm} à ${mission.routeKm}`);
      assert.ok(mission.routeKm <= mission.route.distanceKm + 1e-6, `run ${run} : dépassement`);
      if (mission.stop && mission.stop.state !== 'pending') {
        assert.ok(mission.routeKm <= mission.stop.km + 1e-6, `run ${run} : progression pendant l’arrêt`);
      }
      if (!mission.stop && mission.routeKm > 0) {
        assert.ok(mission.routeKm >= plan.rejoinKm - 1e-6, `run ${run} : reprise avant la réinsertion`);
      }
      const eta = missionEta(mission, now);
      assert.ok(eta >= previousEta - 1.1, `run ${run} : ETA en recul`);
      previousEta = eta;
      previousKm = mission.routeKm;
      completed = result.completed;
    }
    assert.ok(completed, `run ${run} : mission non terminée`);
    assert.equal(serviced, 1, `run ${run} : service déclenché ${serviced} fois`);
    assert.equal(mission.stop, null);
    assert.ok(Math.abs(mission.routeKm - mission.route.distanceKm) < 1e-6);
    completedCount += 1;
  }

  assert.equal(completedCount, 500);
  assert.equal(services, 500);
});
