/* ============================================================
   Barème de l'impôt sur le revenu.
   Lancement : node --test tests/tax.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { TAX_PERIOD_DAYS, incomeTaxFor } from '../js/tax-rules.js';

test('aucun impôt sur un bénéfice nul ou négatif', () => {
  assert.equal(TAX_PERIOD_DAYS, 30);
  assert.equal(incomeTaxFor(0), 0);
  assert.equal(incomeTaxFor(-5000), 0);
});

test('le barème est progressif par tranches', () => {
  assert.equal(incomeTaxFor(5000), 0);
  assert.equal(incomeTaxFor(10000), 500);
  assert.equal(incomeTaxFor(20000), 1500);
  assert.equal(incomeTaxFor(50000), 7500);
  assert.equal(incomeTaxFor(100000), 22500);
});

test('l’impôt reste stable et arrondi au centime entier', () => {
  assert.equal(incomeTaxFor(5001), 0);
  assert.equal(incomeTaxFor(5005), 1);
  assert.equal(Number.isInteger(incomeTaxFor(123456.78)), true);
  assert.ok(incomeTaxFor(123456.78) > 0);
});

test('un très gros bénéfice reste taxé à 30 % marginal', () => {
  const profit = 1000000;
  const tax = incomeTaxFor(profit);
  assert.equal(tax, 292500);
  assert.ok(tax < profit * 0.30);
});
