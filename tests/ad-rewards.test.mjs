/* ============================================================
   Récompenses publicitaires : progression et limite quotidienne.
   Lancement : node --test tests/ad-rewards.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AD_FORMAT, AD_SECONDS, AD_REWARDS, ADS_PER_DAY, AD_TOTAL_COINS, adDay, adProgress, claimAdReward
} from '../js/ad-rewards.js';

test('le format rewarded reste rentable et les gains restent mesurés', () => {
  assert.equal(AD_FORMAT, 'rewarded-video');
  assert.equal(ADS_PER_DAY, 5);
  assert.equal(AD_REWARDS.length, 5);
  assert.equal(AD_TOTAL_COINS, 20);
  assert.equal(AD_SECONDS, 15);
  /* Un véhicule Premium à 260 pièces doit demander au moins 10 jours de pubs. */
  assert.ok(Math.ceil(260 / AD_TOTAL_COINS) >= 10);
});

test('la progression repart à zéro chaque jour', () => {
  const sameDay = adProgress(1000, adDay(1000), 2);
  assert.equal(sameDay.watched, 2);
  assert.equal(sameDay.remaining, 3);
  assert.equal(sameDay.nextReward, 4);

  const nextDay = adProgress(3000, adDay(1000), 2);
  assert.equal(nextDay.watched, 0);
  assert.equal(nextDay.nextReward, 2);
});

test('les récompenses augmentent puis s’arrêtent après cinq publicités', () => {
  let day = adDay(0);
  let watched = 0;
  const rewards = [];
  for (let index = 0; index < 5; index += 1) {
    const claim = claimAdReward(0, day, watched);
    assert.equal(claim.claimed, true);
    rewards.push(claim.reward);
    day = claim.day;
    watched = claim.watched;
  }
  assert.deepEqual(rewards, AD_REWARDS);
  const blocked = claimAdReward(0, day, watched);
  assert.equal(blocked.claimed, false);
  assert.equal(blocked.reward, 0);
  assert.equal(blocked.nextReward, 0);
});
