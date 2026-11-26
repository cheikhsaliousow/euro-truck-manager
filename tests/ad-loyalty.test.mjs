import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOYALTY_DAYS, LOYALTY_REWARDS, LOYALTY_VEHICLES,
  claimLoyalty, loyaltyPhoto, loyaltyReward, loyaltySummary, unlockLoyalty
} from '../js/ad-loyalty.js';

test('le parcours de fidélité compte 30 jours et deux véhicules', () => {
  assert.equal(LOYALTY_DAYS, 30);
  assert.equal(LOYALTY_REWARDS.length, 30);
  assert.equal(loyaltyReward(15).vehicle, 'auvray-e10');
  assert.equal(loyaltyReward(30).vehicle, 'auvray-c35');
  assert.equal(LOYALTY_VEHICLES[15], 'auvray-e10');
  assert.equal(LOYALTY_VEHICLES[30], 'auvray-c35');
  assert.equal(loyaltyPhoto('auvray-e10'), 'assets/vehicles/auvray-e10-reward.png');
  assert.equal(loyaltyPhoto('auvray-c35'), 'assets/vehicles/auvray-c35-reward.png');
});

test('les jours intermédiaires donnent des pièces et de l’argent', () => {
  for (const reward of LOYALTY_REWARDS) {
    if (reward.day === 15 || reward.day === 30) continue;
    assert.equal(reward.vehicle, null);
    assert.ok(reward.coins > 0, `pièces manquantes au jour ${reward.day}`);
    assert.ok(reward.money > 0, `argent manquant au jour ${reward.day}`);
  }
  assert.equal(loyaltyReward(7).coins, 25);
  assert.ok(loyaltyReward(7).money >= 3000);
});

test('une publicité débloque un seul jour par jour de jeu', () => {
  const start = { progress: 0, ready: false, lastDay: -1 };
  const first = unlockLoyalty(start, 100);
  assert.equal(first.changed, true);
  assert.equal(first.ready, true);
  assert.equal(first.lastDay, 0);
  assert.equal(first.day, 1);

  const again = unlockLoyalty(first, 900);
  assert.equal(again.changed, false);
  assert.equal(again.ready, true);

  const claim = claimLoyalty(first);
  assert.equal(claim.claimed, true);
  assert.equal(claim.progress, 1);
  assert.equal(claim.ready, false);

  const sameDay = unlockLoyalty(claim, 900);
  assert.equal(sameDay.changed, false);

  const nextDay = unlockLoyalty(claim, 1440);
  assert.equal(nextDay.changed, true);
  assert.equal(nextDay.day, 2);
});

test('la récompense ne peut pas être récupérée sans publicité', () => {
  const result = claimLoyalty({ progress: 0, ready: false, lastDay: -1 });
  assert.equal(result.claimed, false);
});

test('le jour 15 offre l’Auvray E-10 et le jour 30 l’Auvray C35', () => {
  const day15 = claimLoyalty({ progress: 14, ready: true, lastDay: 14 });
  assert.equal(day15.claimed, true);
  assert.equal(day15.day, 15);
  assert.equal(day15.reward.vehicle, 'auvray-e10');
  assert.equal(day15.reward.money, 5000);
  assert.equal(day15.reward.coins, 10);
  assert.equal(day15.progress, 15);

  const day30 = claimLoyalty({ progress: 29, ready: true, lastDay: 29 });
  assert.equal(day30.claimed, true);
  assert.equal(day30.day, 30);
  assert.equal(day30.reward.vehicle, 'auvray-c35');
  assert.equal(day30.reward.money, 10000);
  assert.equal(day30.reward.coins, 25);
  assert.equal(day30.progress, 30);
});

test('le parcours se termine au jour 30', () => {
  const finished = claimLoyalty({ progress: 30, ready: true, lastDay: 30 });
  assert.equal(finished.claimed, false);
  const summary = loyaltySummary({ progress: 30, ready: true });
  assert.equal(summary.complete, true);
  assert.equal(summary.percent, 100);
  assert.equal(summary.nextReward, null);
  assert.equal(unlockLoyalty({ progress: 30, ready: false, lastDay: -1 }, 5000).changed, false);
});
