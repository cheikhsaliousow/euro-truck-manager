/* ============================================================
   Récompenses publicitaires : progression et limite quotidienne.
   Lancement : node --test tests/ad-rewards.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AD_REWARDS, ADS_PER_DAY, AD_TOTAL_COINS, adDay, adProgress, claimAdReward
} from '../js/ad-rewards.js';

test('le programme propose trois petites récompenses par jour', () => {
  assert.equal(ADS_PER_DAY, 3);
  assert.equal(AD_REWARDS.length, 3);
  assert.equal(AD_TOTAL_COINS, 6);
});

test('la progression repart à zéro chaque jour', () => {
  const sameDay = adProgress(1000, adDay(1000), 2);
  assert.equal(sameDay.watched, 2);
  assert.equal(sameDay.remaining, 1);
  assert.equal(sameDay.nextReward, 3);

  const nextDay = adProgress(3000, adDay(1000), 2);
  assert.equal(nextDay.watched, 0);
  assert.equal(nextDay.nextReward, 1);
});

test('les récompenses augmentent puis s’arrêtent après trois publicités', () => {
  let day = adDay(0);
  let watched = 0;
  const rewards = [];
  for (let index = 0; index < 3; index += 1) {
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
