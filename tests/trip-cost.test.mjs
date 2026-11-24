/* ============================================================
   Coût en pièces pour terminer un trajet instantanément.
   Vérifie toutes les tranches de distance du jeu.
   Lancement : node --test tests/trip-cost.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  INSTANT_FINISH_MAX_COINS,
  INSTANT_FINISH_MIN_COINS,
  instantFinishCoinCost
} from '../js/trip-cost.js';

const distances = [
  1, 10, 20, 25, 26, 30, 50, 75, 80, 100, 150, 180, 200, 250,
  300, 320, 390, 400, 450, 500, 560, 600, 780, 850, 900,
  1200, 1400, 1600, 2000, 2300, 2500, 2600, 3000, 5000
];

test('le coût suit la règle de 25 km par pièce', () => {
  assert.equal(instantFinishCoinCost(1), 1);
  assert.equal(instantFinishCoinCost(25), 1);
  assert.equal(instantFinishCoinCost(26), 2);
  assert.equal(instantFinishCoinCost(50), 2);
  assert.equal(instantFinishCoinCost(51), 3);
  assert.equal(instantFinishCoinCost(100), 4);
  assert.equal(instantFinishCoinCost(300), 12);
  assert.equal(instantFinishCoinCost(2500), 100);
});

test('le coût reste borné entre 1 et 100 pièces', () => {
  for (const km of distances) {
    const cost = instantFinishCoinCost(km);
    assert.ok(Number.isInteger(cost), `${km} km : coût non entier`);
    assert.ok(cost >= INSTANT_FINISH_MIN_COINS, `${km} km : coût trop bas`);
    assert.ok(cost <= INSTANT_FINISH_MAX_COINS, `${km} km : coût trop haut`);
  }
  assert.equal(instantFinishCoinCost(0), 1);
  assert.equal(instantFinishCoinCost(-50), 1);
  assert.equal(instantFinishCoinCost(5000), 100);
});

test('le coût ne recule jamais quand la distance augmente', () => {
  let previous = 0;
  for (const km of distances) {
    const cost = instantFinishCoinCost(km);
    assert.ok(cost >= previous, `${km} km : le coût recule`);
    previous = cost;
  }
});

test('toutes les bandes de véhicules restent couvertes', () => {
  const bands = [
    { label: 'camionnette', min: 20, max: 390 },
    { label: 'fourgon', min: 30, max: 780 },
    { label: 'benne', min: 20, max: 400 },
    { label: 'frigorifique', min: 30, max: 900 },
    { label: 'tracteur', min: 150, max: 2600 }
  ];
  for (const band of bands) {
    const short = instantFinishCoinCost(band.min);
    const long = instantFinishCoinCost(band.max);
    assert.ok(short >= 1, band.label);
    assert.ok(long >= short, band.label);
    assert.ok(long <= 100, band.label);
  }
});
