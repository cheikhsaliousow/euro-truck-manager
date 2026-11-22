import assert from 'node:assert/strict';
import test from 'node:test';

import { S } from '../js/store.js';
import { allCountryCodes } from '../js/network.js';
import {
  createMarket, normalizeMarket, fuelIndex, countryDemand, familyDemand,
  offerDemandMultiplier, advanceMarket, fuelPriceFor
} from '../js/market.js';
import {
  normalizeClients, clientFidelity, clientRecord, recordClientDelivery
} from '../js/clients.js';

test('le marché démarre stable pour les 38 pays', () => {
  S.gameMinutes = 0;
  S.market = createMarket();
  assert.equal(Object.keys(S.market.countries).length, 38);
  for (const code of allCountryCodes()) assert.equal(countryDemand(code), 1);
  assert.equal(fuelIndex(), 1);
  assert.ok(fuelPriceFor('Paris') > 1);
});

test('les valeurs du marché restent bornées', () => {
  const market = normalizeMarket({
    day: 0,
    fuelIndex: 99,
    countries: Object.fromEntries(allCountryCodes().map(code => [code, 99])),
    events: []
  });
  assert.equal(market.fuelIndex, 1.35);
  for (const code of allCountryCodes()) assert.equal(market.countries[code], 1.25);
});

test('un événement de famille augmente la demande correspondante', () => {
  S.gameMinutes = 1000;
  S.market = createMarket();
  S.market.events = [{
    id: 'harvest', label: 'Récolte', family: 'produce', multiplier: 1.2,
    startAt: 0, endAt: 2000
  }];
  assert.equal(familyDemand('produce'), 1.2);
  assert.equal(familyDemand('dairy'), 1);
  assert.ok(offerDemandMultiplier('FR', 'produce') > 1);
});

test('le marché avance d’un jour sans sortir des limites', () => {
  S.gameMinutes = 2 * 1440;
  S.market = createMarket();
  const result = advanceMarket();
  assert.equal(result.changed, true);
  assert.equal(S.market.day, 2);
  assert.ok(S.market.fuelIndex >= 0.82 && S.market.fuelIndex <= 1.22);
});

test('la fidélité client augmente puis plafonne à 10 %', () => {
  const company = normalizeClients({ clients: {} });
  for (let index = 0; index < 15; index += 1) {
    recordClientDelivery(company, 'Client Test', index, 0, 1000);
  }
  assert.equal(clientRecord(company, 'Client Test').deliveries, 15);
  assert.equal(clientFidelity(company, 'Client Test'), 0.10);
});
