/* ============================================================
   Protection de la sauvegarde et de l'économie en cours de partie.
   Lancement : node --test tests/security.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { S } from '../js/store.js';
import { signSnapshot, verifySnapshot } from '../js/save-integrity.js';
import {
  initEconomyWatch, recordCoinDelta, sanitizeEconomy, watchEconomy
} from '../js/anti-cheat.js';

test('une sauvegarde signée est acceptée, une modification est refusée', () => {
  const base = {
    version: 1,
    company: { name: 'Test' },
    money: 24000,
    coins: 10,
    totals: { revenue: 0, cost: 0, missions: 0, km: 0 }
  };
  const signed = signSnapshot(base);
  assert.equal(signed.secure, true);
  assert.match(signed.integrity, /^etm1:/);
  assert.equal(verifySnapshot(signed).ok, true);

  const tampered = { ...signed, money: 999999999 };
  assert.equal(verifySnapshot(tampered).ok, false);

  const stripped = { ...signed };
  delete stripped.integrity;
  assert.equal(verifySnapshot(stripped).ok, false);
});

test('une ancienne sauvegarde sans signature reste lisible une fois', () => {
  const legacy = { version: 1, company: { name: 'Ancienne' }, money: 24000 };
  const check = verifySnapshot(legacy);
  assert.equal(check.ok, true);
  assert.equal(check.legacy, true);
});

test('le chien de garde accepte les opérations légitimes', () => {
  S.started = true;
  S.gameMinutes = 1000;
  S.money = 24000;
  S.coins = 10;
  S.transactions = [];
  S.coinLedger = [];
  S.security = null;
  S.totals = { revenue: 0, cost: 0, missions: 0, km: 0 };
  initEconomyWatch();

  S.money += 500;
  S.transactions.unshift({ id: 'tx_ok', amount: 500, at: 1000 });
  recordCoinDelta(2, 'Test');
  S.coins += 2;
  const result = watchEconomy({ silent: true });
  assert.equal(result.ok, true);
  assert.equal(S.money, 24500);
  assert.equal(S.coins, 12);
});

test('le chien de garde annule une trésorerie injectée à la main', () => {
  S.started = true;
  S.gameMinutes = 1000;
  S.money = 24000;
  S.coins = 10;
  S.transactions = [];
  S.coinLedger = [];
  S.security = null;
  initEconomyWatch();

  S.money = 999999;
  const result = watchEconomy({ silent: true });
  assert.equal(result.ok, false);
  assert.equal(S.money, 24000);
  assert.equal(S.security.anomalies, 1);
});

test('le chien de garde annule des pièces injectées à la main', () => {
  S.started = true;
  S.gameMinutes = 1000;
  S.money = 24000;
  S.coins = 10;
  S.transactions = [];
  S.coinLedger = [];
  S.security = null;
  initEconomyWatch();

  S.coins = 5000;
  const result = watchEconomy({ silent: true });
  assert.equal(result.ok, false);
  assert.equal(S.coins, 10);
  assert.equal(S.security.anomalies, 1);
});

test('les valeurs absurdes sont bornées au chargement', () => {
  S.started = true;
  S.gameMinutes = 1000;
  S.money = 999999999999;
  S.coins = 99999999;
  S.coinsEarned = 99999999;
  S.transactions = [];
  S.coinLedger = [];
  S.security = null;
  S.totals = { revenue: 0, cost: 0, missions: 0, km: 0 };
  const result = sanitizeEconomy({ silent: true });
  assert.equal(result.money, 2000000000);
  assert.equal(result.coins, 2000000);
  assert.ok(result.anomalies >= 2);
});
