/* ============================================================
   Équilibrage du capital de départ.
   Le joueur doit pouvoir acheter le camion le moins cher et
   conserver une petite réserve pour les premiers frais.
   Lancement : node --test tests/balance.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { BASE_MONEY, VEHICLES } from '../js/data.js';

test('le capital de départ couvre le camion le moins cher et 2 000 € de réserve', () => {
  const cheapest = Math.min(
    ...VEHICLES
      .filter(vehicle => vehicle.kind !== 'trailer')
      .map(vehicle => Number(vehicle.price) || Infinity)
  );
  assert.equal(cheapest, 22000);
  assert.equal(BASE_MONEY, cheapest + 2000);
  assert.ok(BASE_MONEY < 50000, 'le capital de départ doit rester une mise de départ modeste');
});

test('les véhicules électriques affichent 10 minutes de recharge maximum', () => {
  const electric = VEHICLES.filter(vehicle => vehicle.energy === 'electric');
  assert.ok(electric.length >= 10);
  for (const vehicle of electric) {
    assert.ok(vehicle.rechargeMin > 0, `${vehicle.id} : recharge absente`);
    assert.ok(vehicle.rechargeMin <= 10, `${vehicle.id} : recharge supérieure à 10 min`);
  }
});
