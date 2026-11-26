/* ============================================================
   Récompenses publicitaires : progression et limite quotidienne.
   Lancement : node --test tests/ad-rewards.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AD_FORMAT, AD_SECONDS, AD_REWARDS, ADS_PER_DAY, AD_TOTAL_COINS, AD_CHEST_CASH,
  AD_CHEST_COINS, AD_STREAK_DAYS, AD_STREAK_COINS, REPAIR_ADS_PER_DAY, REPAIR_WEAR_PERCENT,
  adDay, adChestProgress, adProgress, repairAdProgress, claimAdReward, claimAdChest, claimRepairAd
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

test('le coffre quotidien exige les cinq publicités et ne s’ouvre qu’une fois', () => {
  const day = 0;
  const tooEarly = claimAdChest(0, day, 4, -1, 0, -1);
  assert.equal(tooEarly.claimed, false);

  const first = claimAdChest(0, day, 5, -1, 0, -1);
  assert.equal(first.claimed, true);
  assert.equal(first.cash, AD_CHEST_CASH);
  assert.equal(first.coins, AD_CHEST_COINS);
  assert.equal(first.streak, 1);
  assert.equal(adChestProgress(0, 0).claimed, true);

  const again = claimAdChest(0, day, 5, 0, 1, 0);
  assert.equal(again.claimed, false);
  assert.match(again.reason, /déjà/);
});

test('la série continue jour après jour et offre un bonus tous les sept jours', () => {
  let streak = 0;
  let last = -1;
  let chest = -1;
  let weekly = false;
  for (let day = 0; day < AD_STREAK_DAYS; day += 1) {
    const result = claimAdChest(day * 1440, day, 5, chest, streak, last);
    assert.equal(result.claimed, true);
    streak = result.streak;
    last = result.day;
    chest = result.day;
    weekly = result.weekly;
  }
  assert.equal(streak, AD_STREAK_DAYS);
  assert.equal(weekly, true);
  assert.equal(claimAdChest(AD_STREAK_DAYS * 1440, AD_STREAK_DAYS, 5, chest, streak, -1).streak, 1);
});

test('les réparations publicitaires sont limitées et réparent 25 % d’usure', () => {
  assert.equal(REPAIR_ADS_PER_DAY, 3);
  assert.equal(REPAIR_WEAR_PERCENT, 25);
  let day = 0;
  let watched = 0;
  for (let index = 0; index < REPAIR_ADS_PER_DAY; index += 1) {
    const result = claimRepairAd(0, day, watched);
    assert.equal(result.claimed, true);
    day = result.day;
    watched = result.watched;
  }
  assert.equal(repairAdProgress(0, day, watched).remaining, 0);
  assert.equal(claimRepairAd(0, day, watched).claimed, false);

  const nextDay = claimRepairAd(1440, 0, watched);
  assert.equal(nextDay.claimed, true);
  assert.equal(nextDay.watched, 1);
});
