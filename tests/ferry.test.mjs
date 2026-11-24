/* ============================================================
   Traversée de la Manche en ferry.
   Vérifie les pays concernés, les tarifs et le temps de traversée.
   Lancement : node --test tests/ferry.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FERRY_FARES, FERRY_MINUTES, ferryQuote, isChannelCrossing, isSeaCrossing
} from '../js/ferry.js';
import { estimateMissionCost, missionNet } from '../js/finance.js';

test('la Manche ne se traverse qu’entre le Royaume-Uni et le continent', () => {
  assert.equal(isChannelCrossing('GB', 'FR'), true);
  assert.equal(isChannelCrossing('FR', 'GB'), true);
  assert.equal(isChannelCrossing('GB', 'BE'), true);
  assert.equal(isChannelCrossing('FR', 'BE'), false);
  assert.equal(isChannelCrossing('GB', 'GB'), false);
  assert.equal(isChannelCrossing('GB', 'IE'), false);
  assert.equal(isChannelCrossing(null, 'FR'), false);
});

test('les traversées maritimes couvrent aussi l’Irlande', () => {
  assert.equal(isSeaCrossing('GB', 'IE'), true);
  assert.equal(isSeaCrossing('IE', 'FR'), true);
  assert.equal(isSeaCrossing('IE', 'IE'), false);
  assert.equal(isSeaCrossing('FR', 'BE'), false);
  assert.equal(ferryQuote({ fromCountry: 'GB', toCountry: 'IE', family: 'fourgon' }).label, 'Ferry maritime');
  assert.equal(ferryQuote({ fromCountry: 'GB', toCountry: 'FR', family: 'fourgon' }).label, 'Ferry Manche');
});

test('aucun ferry n’est facturé hors traversée maritime', () => {
  assert.equal(ferryQuote({ fromCountry: 'FR', toCountry: 'BE', family: 'tracteur' }), null);
  assert.equal(ferryQuote({ fromCountry: 'GB', toCountry: 'GB', family: 'fourgon' }), null);
});

test('le tarif dépend de la famille du véhicule', () => {
  const van = ferryQuote({ fromCountry: 'GB', toCountry: 'FR', family: 'camionnette' });
  const tractor = ferryQuote({ fromCountry: 'FR', toCountry: 'GB', family: 'tracteur' });
  assert.equal(van.cost, FERRY_FARES.camionnette);
  assert.equal(tractor.cost, FERRY_FARES.tracteur);
  assert.ok(tractor.cost > van.cost);
  assert.equal(van.minutes, FERRY_MINUTES);
  assert.equal(tractor.label, 'Ferry Manche');
});

test('tous les tarifs sont des entiers positifs', () => {
  for (const [family, fare] of Object.entries(FERRY_FARES)) {
    assert.ok(Number.isInteger(fare), `${family} : tarif non entier`);
    assert.ok(fare > 0, `${family} : tarif nul`);
  }
});

test('le ferry entre dans le coût et le net de la mission', () => {
  const vehicle = { energy: 'electric', lPer100: 30, energyPrice: 0.28 };
  const offer = { distanceKm: 400, price: 1000, ferry: { cost: 300 } };
  const costs = estimateMissionCost(offer, vehicle, true);
  assert.equal(costs.ferry, 300);
  const net = missionNet(offer, vehicle, true);
  assert.equal(net.ferry, 300);
  assert.equal(
    net.net,
    offer.price - costs.fuel - costs.tolls - costs.ferry - costs.driver
  );
});

test('sans ferry, le coût reste à zéro', () => {
  const vehicle = { energy: 'electric', lPer100: 30, energyPrice: 0.28 };
  const costs = estimateMissionCost({ distanceKm: 400, price: 1000 }, vehicle, true);
  assert.equal(costs.ferry, 0);
});
