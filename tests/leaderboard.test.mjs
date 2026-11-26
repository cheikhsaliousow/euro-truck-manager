/* ============================================================
   Classement mondial : points de trajet, saisons et récompenses.
   Lancement : node --test tests/leaderboard.test.mjs
   ============================================================ */

import assert from 'node:assert/strict';
import test from 'node:test';

import core from '../server/leaderboard-core.js';

function submission(overrides = {}) {
  return {
    playerId: 'player_abc123',
    playerSecret: 'secret-abc-123',
    name: 'Alex',
    company: 'Alex Transport',
    country: 'FR',
    deliveries: 20,
    km: 5000,
    points: 60,
    gameMinutes: 3000,
    reputation: 60,
    ...overrides
  };
}

test('les points cumulent les livraisons terminées', () => {
  assert.equal(core.computePoints(0), 0);
  assert.equal(core.computePoints(10), 30);
  assert.equal(core.computePoints(20), 60);
});

test('un envoi valide est accepté et normalisé', () => {
  const result = core.validateAndNormalize(submission(), 1000000);
  assert.equal(result.ok, true);
  assert.equal(result.entry.points, 60);
  assert.equal(result.entry.deliveries, 20);
  assert.equal(result.entry.km, 5000);
  assert.equal(result.entry.updatedAt, 1000000);
});

test('les points ou la progression incohérents sont refusés', () => {
  assert.equal(core.validateAndNormalize(submission({ points: 999999 })).ok, false);
  assert.equal(core.validateAndNormalize(submission({ km: 100000000 })).ok, false);
  assert.equal(core.validateAndNormalize(submission({ deliveries: 99999 })).ok, false);
  assert.equal(core.validateAndNormalize(submission({ playerId: 'x' })).ok, false);
});

test('le classement trie par points puis par livraisons', () => {
  const entries = {};
  const first = core.validateAndNormalize(submission({ playerId: 'player_aaaaaa', points: 60 }), 1);
  const second = core.validateAndNormalize(submission({ playerId: 'player_bbbbbb', deliveries: 25, km: 6000, points: 75 }), 2);
  core.upsertEntry(entries, first, 'hash-a', 10);
  core.upsertEntry(entries, second, 'hash-b', 20);
  const ranked = core.rankEntries(entries, 10, 'player_aaaaaa');
  assert.equal(ranked.entries[0].playerId, 'player_bbbbbb');
  assert.equal(ranked.entries[1].playerId, 'player_aaaaaa');
  assert.equal(ranked.me.rank, 2);
});

test('un identifiant ne peut pas être repris avec un autre secret', () => {
  const entries = {};
  const first = core.validateAndNormalize(submission(), 1);
  core.upsertEntry(entries, first, 'hash-a', 10);
  const stolen = core.validateAndNormalize(submission({ name: 'Pirate' }), 2);
  const result = core.upsertEntry(entries, stolen, 'hash-b', 20);
  assert.equal(result.ok, false);
  assert.match(result.reason, /déjà utilisé/);
});

test('les points de saison repartent à zéro à chaque nouvelle saison', () => {
  const entries = {};
  const first = core.validateAndNormalize(submission({ deliveries: 20, km: 5000, points: 60 }), 1);
  core.upsertEntry(entries, first, 'hash-a', 10, 1);
  assert.equal(entries.player_abc123.points, 60);

  const second = core.validateAndNormalize(submission({ deliveries: 30, km: 7000, points: 90 }), 2);
  core.upsertEntry(entries, second, 'hash-a', 20, 1);
  assert.equal(entries.player_abc123.points, 90);
  assert.equal(entries.player_abc123.careerPoints, 90);

  const third = core.validateAndNormalize(submission({ deliveries: 40, km: 9000, points: 120 }), 3);
  core.upsertEntry(entries, third, 'hash-a', 30, 2);
  assert.equal(entries.player_abc123.points, 30);
  assert.equal(entries.player_abc123.careerPoints, 120);
  assert.equal(entries.player_abc123.seasonId, 2);
});

test('les saisons durent 15 jours et la récompense dépend du rang', () => {
  const season = core.seasonInfo(Date.UTC(2026, 0, 1));
  assert.equal(season.days, 15);
  assert.equal(season.id, 1);
  assert.equal(core.seasonInfo(Date.UTC(2026, 0, 16)).id, 2);

  assert.deepEqual(core.seasonRewardForRank(1).vehicles, ['stetson-king']);
  assert.deepEqual(core.seasonRewardForRank(2).vehicles, ['stetson-titan']);
  assert.deepEqual(core.seasonRewardForRank(3).vehicles, ['stetson-ranger']);
  assert.ok(core.seasonRewardForRank(4).coins > 0);
  assert.equal(core.seasonRewardForRank(4).vehicles.length, 0);
  assert.ok(core.seasonRewardForRank(10).coins > 0);
  assert.equal(core.seasonRewardForRank(11).cash, 20000);
  assert.equal(core.seasonRewardForRank(20).cash, 2000);
  assert.equal(core.seasonRewardForRank(21).coins + core.seasonRewardForRank(21).cash, 0);
});

test('la fin de saison récompense uniquement les 20 premiers actifs', () => {
  const season = core.seasonInfo(Date.UTC(2026, 0, 1));
  const entries = {};
  for (let index = 1; index <= 25; index += 1) {
    const playerId = `player_${String(index).padStart(6, '0')}`;
    const validated = core.validateAndNormalize(submission({
      playerId,
      deliveries: index * 10,
      km: index * 1000,
      points: index * 30,
      gameMinutes: 20000
    }), index);
    core.upsertEntry(entries, validated, `hash-${index}`, season.startedAt + index);
  }
  /* Un joueur inactif pendant la saison ne doit pas être récompensé. */
  const inactive = core.validateAndNormalize(submission({ playerId: 'player_inactive' }), 1);
  core.upsertEntry(entries, inactive, 'hash-inactive', season.startedAt - 100000);

  const result = core.finalizeSeason(entries, season, season.endsAt);
  assert.equal(result.lastSeason.participantCount, 25);
  assert.equal(Object.keys(result.rewards).length, 20);
  assert.equal(result.rewards.player_000025.vehicles[0], 'stetson-king');
  assert.equal(result.rewards.player_000024.vehicles[0], 'stetson-titan');
  assert.ok(result.rewards.player_000020.coins > 0);
  assert.ok(result.rewards.player_000015.cash > 0);
  assert.equal(result.rewards.player_inactive, undefined);
  assert.equal(result.lastSeason.top[0].playerId, 'player_000025');
});
