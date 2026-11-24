/* ============================================================
   Véhicules premium achetés en pièces.
   Vérifie les prix, la cohérence marché/pièces et la revente.
   Lancement : node --test tests/coin-prices.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { VEHICLES } from '../js/data.js';
import {
  COIN_RESALE_RATIO, coinPriceOf, coinSaleValue, isCoinVehicle
} from '../js/coin-prices.js';

const coinVehicles = VEHICLES.filter(isCoinVehicle);

test('les modèles premium en pièces existent dans plusieurs familles', () => {
  assert.ok(coinVehicles.length >= 10, 'pas assez de modèles premium');
  const families = new Set(coinVehicles.map(vehicle => vehicle.family));
  assert.ok(families.has('tracteur'));
  assert.ok(families.has('benne'));
  assert.ok(families.has('frigorifique'));
  assert.ok(families.has('remorque'));
});

test('chaque prix en pièces est un entier positif', () => {
  for (const vehicle of coinVehicles) {
    const price = coinPriceOf(vehicle);
    assert.ok(Number.isInteger(price), `${vehicle.id} : prix non entier`);
    assert.ok(price >= 50, `${vehicle.id} : prix trop bas`);
    assert.ok(price <= 400, `${vehicle.id} : prix trop haut`);
  }
});

test('le prix en pièces reste cohérent avec la valeur marché', () => {
  for (const vehicle of coinVehicles) {
    const ratio = vehicle.price / coinPriceOf(vehicle);
    assert.ok(ratio >= 450, `${vehicle.id} : ${Math.round(ratio)} €/pièce, trop bas`);
    assert.ok(ratio <= 900, `${vehicle.id} : ${Math.round(ratio)} €/pièce, trop haut`);
  }
});

test('la revente rend des pièces, jamais plus que l’achat', () => {
  for (const vehicle of coinVehicles) {
    const paid = coinPriceOf(vehicle);
    const resale = coinSaleValue(vehicle);
    assert.ok(resale >= 1, `${vehicle.id} : revente nulle`);
    assert.ok(resale < paid, `${vehicle.id} : revente supérieure à l’achat`);
    assert.equal(resale, Math.round(paid * COIN_RESALE_RATIO));
  }
});

test('un véhicule classique n’est pas vendu en pièces', () => {
  const classic = VEHICLES.find(vehicle => !vehicle.coinPrice);
  assert.ok(classic);
  assert.equal(isCoinVehicle(classic), false);
  assert.equal(coinPriceOf(classic), 0);
  assert.equal(coinSaleValue(classic), 0);
});
