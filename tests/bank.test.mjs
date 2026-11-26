/* ============================================================
   Banques : cinq offres, capacités et conditions de flotte.
   Lancement : node --test tests/bank.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { S } from '../js/store.js';
import { BANKS, bankById, bankCapacity, bankStatus, quote } from '../js/bank.js';

function reset(fleetPrices = [], trailerPrices = []) {
  S.started = true;
  S.loan = null;
  S.money = 24000;
  S.fleet = fleetPrices.map((price, index) => ({ id: `v${index}`, price }));
  S.trailers = trailerPrices.map((price, index) => ({ id: `t${index}`, price }));
}

test('les cinq banques reprennent les noms et les visuels Euro Coach', () => {
  assert.deepEqual(
    BANKS.map(bank => bank.name),
    ['NORDIS', 'HELVIA', 'ATLAS CAPITAL', 'MÉRIDIEN & FILS', 'ORBIS']
  );
  assert.deepEqual(
    BANKS.map(bank => bank.image),
    [
      'assets/banks/nordis.webp',
      'assets/banks/helvia.webp',
      'assets/banks/atlas.webp',
      'assets/banks/meridian.webp',
      'assets/banks/orbis.webp'
    ]
  );
  assert.equal(bankById('nordis').rate, 0.028);
});

test('NORDIS reste accessible sans flotte avec un socle de 40 000 €', () => {
  reset();
  const status = bankStatus('nordis');
  assert.equal(status.fleetValue, 0);
  assert.equal(status.capacity, 40000);
  assert.equal(status.eligible, true);
});

test('les banques supérieures exigent une flotte minimale', () => {
  reset();
  for (const id of ['helvia', 'atlas', 'meridien', 'orbis']) {
    const status = bankStatus(id);
    assert.equal(status.eligible, false, id);
    assert.ok(status.missingFleet > 0, id);
  }
});

test('la capacité augmente avec la valeur de la flotte', () => {
  reset([200000, 200000]);
  assert.equal(bankCapacity('nordis'), 100000);
  assert.equal(bankCapacity('helvia'), 250000);
  assert.equal(bankCapacity('atlas'), 330000);
  assert.equal(bankStatus('meridien').eligible, true);
  assert.equal(bankCapacity('meridien'), 360000);
  assert.equal(bankStatus('orbis').eligible, false);

  reset([700000]);
  assert.equal(bankStatus('orbis').eligible, true);
  assert.equal(bankCapacity('orbis'), 570000);
});

test('le devis est plafonné par la capacité réelle, pas seulement par le plafond', () => {
  reset();
  const offer = quote('nordis', 90000, 60);
  assert.equal(offer.capacity, 40000);
  assert.equal(offer.principal, 40000);
  assert.ok(offer.daily > 0);
  assert.ok(offer.total > offer.principal);

  reset();
  const unavailable = quote('orbis', 900000, 180);
  assert.equal(unavailable.eligible, false);
  assert.equal(unavailable.principal, 0);
  assert.equal(unavailable.daily, 0);
});

test('une durée inconnue retombe sur la première durée de la banque', () => {
  reset();
  const offer = quote('nordis', 30000, 999);
  assert.equal(offer.term, 30);
});
