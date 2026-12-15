const test = require('node:test');
const assert = require('node:assert/strict');
const { buildLeaderboardSnapshot } = require('../lib/leaderboardData');
const { closedSeasons, buildChampionships, withSeasonTitles, buildSeasonRecap } = require('../lib/seasonRecap');

const users = {
  userIdToUsername: new Map(['a', 'b', 'c', 'd', 'bot'].map(id => [id, id])),
  userIdToIsBot: new Map([['bot', true]]),
  userIdToPlayercard: new Map(),
  userIdToAvatarConfig: new Map(),
};
const card = (id, date, is_completed = true) => ({ id, date, is_completed, name: 'Event ' + id });
const result = (eventId, user_id, points, fight_id = 1) => ({
  event_id: String(eventId), fight_id, user_id, points, predicted_correctly: points > 0,
});
function seasons(events, results) {
  return buildChampionships(buildLeaderboardSnapshot({ events, results }), users);
}

test('only explicitly closed seasons with all cards final are eligible', () => {
  const events = [card(1, '2025-01-02'), card(2, '2025-12-03', false), card(3, '2027-01-01')];
  assert.deepEqual(closedSeasons(events), []);
  const data = seasons(events, [result(1, 'a', 4), result(3, 'a', 3)]);
  assert.equal(data.titles.size, 0);
  assert.equal(buildSeasonRecap(2025, data, users), null);
});

test('positive points ties share one title per year regardless of AI, accuracy or board period', () => {
  const data = seasons([card(1, '2025-12-31'), card(2, '2026-01-01')], [
    result(1, 'a', 4), result(1, 'b', 2), result(1, 'b', 2, 2), result(1, 'bot', 99),
    result(2, 'a', 2), result(2, 'b', 1), result(2, 'unknown', 100),
  ]);
  const board = withSeasonTitles(['b', 'a', 'bot'].map(user_id => ({ user_id })), data.titles);
  assert.deepEqual(board.map(p => p.season_win_count), [1, 2, 0]);
  assert.deepEqual(board[1].season_win_years, [2025, 2026]);
  const recap = buildSeasonRecap(2025, data, users);
  assert.deepEqual(recap.players.map(p => p.rank), [1, 1]);
  assert.equal(recap.turning_point, null);
  assert.equal(recap.records.length, 2);
  assert.equal(recap.total_pix, 3);
});

test('no champion for an empty season or a season without positive points', () => {
  const data = seasons([card(1, '2025-07-01'), card(2, '2026-01-01')], [
    result(1, 'bot', 8), result(2, 'a', 0), result(2, 'b', 0),
  ]);
  assert.equal(data.titles.size, 0);
  assert.deepEqual(buildSeasonRecap(2025, data, users).players, []);
  assert.deepEqual(buildSeasonRecap(2026, data, users).records, []);
});

test('shared wins count toward consecutive event wins and missed events end a run', () => {
  const data = seasons([4, 1, 2, 3].map(i => card(i, '2026-01-0' + i)), [
    result(1, 'a', 4), result(1, 'b', 0), result(1, 'c', 0),
    result(2, 'a', 2), result(2, 'b', 2), result(2, 'c', 0), result(2, 'bot', 20),
    result(3, 'b', 4), result(3, 'c', 0),
    result(4, 'a', 4), result(4, 'b', 0), result(4, 'c', 1),
  ]);
  const { players, awards } = buildSeasonRecap(2026, data, users);
  assert.deepEqual(awards.dead_heats, [{ event: card(2, '2026-01-02'), points: 2, winners: ['a', 'b'] }]);
  assert.deepEqual(awards.event_win_streak, ['a', 'b']);
  assert.equal(players[0].event_wins, 3);
  assert.equal(players[0].event_win_streak, 2);
  assert.deepEqual(awards.losing_streak, ['c']);
  assert.equal(players[2].longest_losing_streak, 3);
});

test('projections use distinct fights on entirely missed cards and never adjust actual rankings', () => {
  const data = seasons([1, 2, 3].map(i => card(i, '2026-01-0' + i)), [
    result(1, 'a', 3), result(1, 'a', 0, 2), result(1, 'b', 2), result(1, 'c', 0),
    result(2, 'b', 2), result(2, 'd', 2), result(2, 'bot', 12, 2),
    result(3, 'b', 2), result(3, 'd', 0),
  ]);
  const { players, projections } = buildSeasonRecap(2026, data, users);
  // a hit 50% at 3 points per hit. Two missed fights add 3, not 2 rounded bonuses of 2.
  assert.deepEqual(projections, [
    { user_id: 'b', missed_fights: 0, points: 6, solo_rank: 1 },
    { user_id: 'a', missed_fights: 2, points: 6, solo_rank: 1 },
    { user_id: 'd', missed_fights: 2, points: 4, solo_rank: 2 },
    { user_id: 'c', missed_fights: 2, points: 0, solo_rank: 4 },
  ]);
  assert.deepEqual(players.map(p => [p.user_id, p.rank, p.total_points]),
    [['b', 1, 6], ['a', 2, 3], ['d', 3, 2], ['c', 4, 0]]);
});

test('replay carries missed cards forward, ignores empty events and finds the final lead change', () => {
  const data = seasons([
    card(3, '2026-05-01'), card(2, '2026-03-02'), card(1, '2026-01-01'), card(4, '2026-06-01'),
  ], [
    result(1, 'a', 1), result(1, 'b', 3), result(1, 'c', 4),
    result(2, 'a', 2), result(2, 'c', 0), result(2, 'd', 0), result(2, 'bot', 8),
    result(3, 'a', 5), result(3, 'b', 0), result(3, 'c', 0), result(3, 'd', 0),
    result(3, 'b', 2, 2), result(3, 'bot', 10),
  ]);
  const recap = buildSeasonRecap(2026, data, users);
  assert.equal(recap.event_count, 3);
  assert.deepEqual(recap.race.map(row => [row.leader, row.challenger]), [[1, 3], [3, 3], [8, 5]]);
  assert.equal(recap.turning_point, 2);
  assert.equal(recap.solo.voters, 4);
  assert.equal(recap.solo.user_id, 'a');
  assert.equal(recap.records[0].points, 5);
  assert.equal(recap.players[0].best_points, 5);
  assert.equal(recap.players[0].event_wins, 2);
  assert.deepEqual(buildSeasonRecap(2026, data, users), recap);
});
