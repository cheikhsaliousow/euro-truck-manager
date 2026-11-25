/* ============================================================
   Objectifs et récompenses : cohérence des paliers et de l'état.
   Lancement : node --test tests/objectives.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import { S } from '../js/store.js';
import { objectives, objectivesSummary } from '../js/objectives.js';

function reset() {
  S.company = {
    zones: ['national'],
    hubs: ['Lille']
  };
  S.totals = { revenue: 0, cost: 0, missions: 0, km: 0 };
  S.history = [];
  S.deliveredCities = [];
  S.fleet = [];
  S.drivers = [];
  S.truck = null;
  S.objectivesClaimed = {};
}

test('le parcours contient 57 objectifs répartis en 7 sections', () => {
  reset();
  const list = objectives();
  assert.equal(list.length, 57);
  const sections = new Set(list.map(item => item.section));
  assert.deepEqual(
    [...sections].sort(),
    ['Excellence', 'Finance', 'Flotte', 'International', 'Spécialités', 'Transport', 'Équipe'].sort()
  );
});

test('chaque objectif promet une récompense en argent ou en pièces', () => {
  reset();
  const list = objectives();
  for (const item of list) {
    assert.ok(item.reward.money > 0 || item.reward.coins > 0, item.id);
    assert.ok(item.reward.money >= 0, item.id);
    assert.ok(item.reward.coins >= 0, item.id);
  }
});

test('le parcours complet vaut 363 250 € et 323 pièces', () => {
  reset();
  const list = objectives();
  const money = list.reduce((sum, item) => sum + item.reward.money, 0);
  const coins = list.reduce((sum, item) => sum + item.reward.coins, 0);
  assert.equal(money, 363250);
  assert.equal(coins, 323);
});

test('le convoi d’exception récompense le Stetson King et l’Aerotrail A-EV', () => {
  reset();
  S.totals.revenue = 1000000;
  const rig = objectives().find(item => item.id === 'revenue1m');
  assert.equal(rig.done, true);
  assert.deepEqual(rig.reward.vehicles, ['stetson-king', 'aerotrail-aev']);
  assert.deepEqual(rig.rewardVehicles.map(v => v.label), ['Stetson King', 'AeroTrail A-EV']);
  assert.deepEqual(rig.rewardVehicles.map(v => v.kind), ['truck', 'trailer']);
  assert.match(rig.rewardLabel, /Stetson King/);
  assert.match(rig.rewardLabel, /AeroTrail/);
});

test('un objectif atteint devient réclamable, puis réclamé', () => {
  reset();
  S.totals.missions = 10;
  S.totals.revenue = 25000;
  S.totals.cost = 20000;
  const list = objectives();
  const first = list.find(item => item.id === 'first');
  const revenue = list.find(item => item.id === 'revenue25k');
  assert.equal(first.done, true);
  assert.equal(first.claimable, true);
  assert.equal(revenue.claimable, true);

  S.objectivesClaimed = { first: true };
  const after = objectives();
  const claimedFirst = after.find(item => item.id === 'first');
  assert.equal(claimedFirst.claimed, true);
  assert.equal(claimedFirst.claimable, false);

  const summary = objectivesSummary();
  assert.equal(summary.claimable, 2);
  assert.equal(summary.moneyAvailable, 2700);
  assert.equal(summary.coinsAvailable, 4);
});

test('les compteurs de flotte, chauffeurs, dépôts, zones et villes sont lus', () => {
  reset();
  S.fleet = [{ id: 'a' }, { id: 'b' }];
  S.drivers = [{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }];
  S.company.hubs = ['Lille', 'Paris', 'Lyon'];
  S.company.zones = ['national', 'west', 'south'];
  S.deliveredCities = ['Lille', 'Paris', 'Lyon', 'Metz', 'Reims'];
  const byId = new Map(objectives().map(item => [item.id, item]));
  assert.equal(byId.get('fleet2').done, true);
  assert.equal(byId.get('fleet5').done, false);
  assert.equal(byId.get('drivers3').done, true);
  assert.equal(byId.get('hubs3').done, true);
  assert.equal(byId.get('zones3').done, true);
  assert.equal(byId.get('cities5').done, true);
  assert.equal(byId.get('cities15').done, false);
});
