/* ============================================================
   Compteurs de carrière utilisés par les objectifs.
   Lancement : node --test tests/career.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { S } from '../js/store.js';
import { careerState, trackDelivery, trackLoanRepaid, trackNegotiation } from '../js/career.js';

function reset() {
  S.career = null;
}

test('une livraison met à jour catégories, classes, zones et ponctualité', () => {
  reset();
  trackDelivery(
    { lateMinutes: 0 },
    { cargoId: 'frais', international: true, ferry: true, zoneId: 'west', productName: 'Lait' }
  );
  const career = careerState();
  assert.equal(career.delivered, 1);
  assert.equal(career.onTime, 1);
  assert.equal(career.late, 0);
  assert.equal(career.onTimeStreak, 1);
  assert.equal(career.international, 1);
  assert.equal(career.ferry, 1);
  assert.equal(career.categories.frais, 1);
  assert.equal(career.zones.west, 1);
  assert.ok(career.classes.fresh >= 1);
  assert.ok(career.classes.liquid >= 1);
});

test('un retard casse la série mais conserve le meilleur score', () => {
  reset();
  trackDelivery({ lateMinutes: 0 }, { cargoId: 'general', productName: 'Sel' });
  trackDelivery({ lateMinutes: 0 }, { cargoId: 'general', productName: 'Sel' });
  trackDelivery({ lateMinutes: 30 }, { cargoId: 'general', productName: 'Sel' });
  trackDelivery({ lateMinutes: 0 }, { cargoId: 'general', productName: 'Sel' });
  const career = careerState();
  assert.equal(career.onTime, 3);
  assert.equal(career.late, 1);
  assert.equal(career.onTimeStreak, 1);
  assert.equal(career.bestOnTimeStreak, 2);
});

test('les livraisons en benne et les colis express sont comptés par classe', () => {
  reset();
  trackDelivery({ lateMinutes: 0 }, { cargoId: 'general', productName: 'Sable' });
  trackDelivery({ lateMinutes: 0 }, { cargoId: 'general', productName: 'Smartphones' });
  trackDelivery({ lateMinutes: 0 }, { cargoId: 'adr', productName: 'Engrais' });
  const career = careerState();
  assert.equal(career.classes.bulk, 2);
  assert.equal(career.classes.express, 1);
  assert.equal(career.classes.adr_bulk, 1);
});

test('négociations et prêts remboursés sont cumulés', () => {
  reset();
  trackNegotiation();
  trackNegotiation();
  trackLoanRepaid();
  const career = careerState();
  assert.equal(career.negotiatedDeals, 2);
  assert.equal(career.loansRepaid, 1);
});
