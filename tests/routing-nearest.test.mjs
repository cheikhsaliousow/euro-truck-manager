/* ============================================================
   Recherche du point le plus proche sur un itinéraire.
   Vérifie que l'échantillonnage accéléré reste précis et que le
   cache ne change pas le résultat.
   Lancement : node --test tests/routing-nearest.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { haversine, nearestRoutePoint } from '../js/routing.js';

function makeRoute(count = 5000) {
  const coords = [];
  for (let index = 0; index < count; index += 1) {
    const t = index / (count - 1);
    coords.push([
      48 + t * 4 + Math.sin(t * 40) * 0.15,
      2 + t * 6 + Math.cos(t * 35) * 0.20
    ]);
  }
  const cumulative = [0];
  for (let index = 1; index < coords.length; index += 1) {
    cumulative.push(cumulative[index - 1] + haversine(coords[index - 1], coords[index]));
  }
  return { coords, cumulative, distanceKm: cumulative[cumulative.length - 1] };
}

function bruteForce(route, coords) {
  let bestIndex = 0;
  let bestDistance = Infinity;
  for (let index = 0; index < route.coords.length; index += 1) {
    const km = haversine(route.coords[index], coords);
    if (km < bestDistance) {
      bestDistance = km;
      bestIndex = index;
    }
  }
  return {
    index: bestIndex,
    km: route.cumulative[bestIndex],
    distanceKm: bestDistance
  };
}

function rng(seed = 123456789) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test('la recherche accélérée retrouve le point le plus proche du tracé', () => {
  const route = makeRoute();
  const random = rng(20261123);
  for (let run = 0; run < 120; run += 1) {
    const source = route.coords[Math.floor(random() * route.coords.length)];
    const query = [
      source[0] + (random() - 0.5) * 0.04,
      source[1] + (random() - 0.5) * 0.04
    ];
    const expected = bruteForce(route, query);
    const found = nearestRoutePoint(route, query);
    assert.ok(found, `run ${run} : aucun point trouvé`);
    assert.ok(
      found.distanceKm <= expected.distanceKm + 0.2,
      `run ${run} : distance ${found.distanceKm} > brute ${expected.distanceKm}`
    );
    assert.ok(
      Math.abs(found.km - expected.km) <= 3,
      `run ${run} : km ${found.km} éloigné de ${expected.km}`
    );
  }
});

test('le cache renvoie le même résultat sans recalcul', () => {
  const route = makeRoute(1200);
  const query = [49.2, 4.1];
  const first = nearestRoutePoint(route, query);
  const second = nearestRoutePoint(route, query);
  assert.equal(first, second, 'le résultat doit être mis en cache');
  assert.ok(first.distanceKm >= 0);
});

test('un lieu posé sur le tracé est retrouvé au kilomètre exact', () => {
  const route = makeRoute(3000);
  const index = 1740;
  const point = route.coords[index];
  const found = nearestRoutePoint(route, point);
  assert.ok(found.distanceKm < 1e-6);
  assert.equal(found.index, index);
  assert.ok(Math.abs(found.km - route.cumulative[index]) < 1e-6);
});
