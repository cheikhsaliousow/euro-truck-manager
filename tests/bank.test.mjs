/* ============================================================
   Banques : cinq offres, conditions de crédit et capacités.
   Lancement : node --test tests/bank.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { S } from '../js/store.js';
import { BANKS, bankById, bankCapacity, bankStatus, quote } from '../js/bank.js';

function reset(fleetPrices = [], trailerPrices = [], options = {}) {
  S.started = true;
  S.loan = null;
  S.money = options.money ?? 24000;
  S.fleet = fleetPrices.map((price, index) => ({ id: `v${index}`, price }));
  S.trailers = trailerPrices.map((price, index) => ({ id: `t${index}`, price }));
  S.totals = {
    revenue: options.revenue ?? 300000,
    cost: 0,
    missions: options.missions ?? 100,
    km: 0
  };
  S.company = { reputation: options.reputation ?? 60 };
  S.career = { loansRepaid: options.loansRepaid ?? 0 };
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
  assert.equal(bankById('nordis').rate, 0.05);
});

test('NORDIS reste accessible sans flotte mais exige 15 livraisons', () => {
  reset([], [], { deliveries: 0 });
  S.totals.missions = 14;
  let status = bankStatus('nordis');
  assert.equal(status.capacity, 20000);
  assert.equal(status.eligible, false);
  assert.equal(status.missing.id, 'deliveries');

  S.totals.missions = 15;
  status = bankStatus('nordis');
  assert.equal(status.eligible, true);
  assert.equal(status.capacity, 20000);
});

test('les banques supérieures exigent flotte, chiffre d’affaires et prêts soldés', () => {
  reset();
  for (const id of ['helvia', 'atlas', 'meridien', 'orbis']) {
    const status = bankStatus(id);
    assert.equal(status.eligible, false, id);
    assert.ok(status.missing, id);
  }

  reset([120000], [], {
    missions: 30, revenue: 100000, money: 24000, loansRepaid: 1
  });
  assert.equal(bankStatus('helvia').eligible, true);
});

test('les prêts déjà remboursés sont exigés pour les banques haut de gamme', () => {
  reset([1000000], [], {
    missions: 300, revenue: 1500000, loansRepaid: 3
  });
  assert.equal(bankStatus('meridien').eligible, true);
  assert.equal(bankStatus('orbis').eligible, false);
  assert.equal(bankStatus('orbis').missing.id, 'loans');

  S.career.loansRepaid = 4;
  assert.equal(bankStatus('orbis').eligible, true);
});

test('la capacité augmente avec la valeur de la flotte', () => {
  reset([200000, 200000]);
  assert.equal(bankCapacity('nordis'), 100000);
  assert.equal(bankCapacity('helvia'), 240000);
  assert.equal(bankCapacity('atlas'), 260000);
  assert.equal(bankCapacity('meridien'), 0);
  assert.equal(bankStatus('orbis').eligible, false);

  reset([600000], [], {
    missions: 150, revenue: 800000, loansRepaid: 3
  });
  assert.equal(bankStatus('meridien').eligible, true);
  assert.equal(bankCapacity('meridien'), 380000);

  reset([1000000], [], {
    missions: 300, revenue: 1500000, loansRepaid: 4
  });
  assert.equal(bankStatus('orbis').eligible, true);
  assert.equal(bankCapacity('orbis'), 600000);
});

test('le devis est plafonné par la capacité réelle et demande un apport', () => {
  reset();
  const offer = quote('nordis', 90000, 30);
  assert.equal(offer.capacity, 20000);
  assert.equal(offer.principal, 20000);
  assert.equal(offer.apport, 4000);
  assert.equal(offer.interest, 1000);
  assert.equal(offer.daily, 700);
  assert.ok(offer.total > offer.principal);

  const short = quote('nordis', 20000, 7);
  assert.equal(short.interest, 1000);
  assert.equal(short.daily, 3000);

  reset();
  const unavailable = quote('orbis', 900000, 180);
  assert.equal(unavailable.eligible, false);
  assert.equal(unavailable.principal, 0);
  assert.equal(unavailable.daily, 0);
});

test('une durée inconnue retombe sur la première durée de la banque', () => {
  reset();
  const offer = quote('nordis', 15000, 999);
  assert.equal(offer.term, 7);
});
