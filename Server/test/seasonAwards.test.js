const assert = require('node:assert/strict');
const test = require('node:test');
const { buildSeasonAwards, buildFightAwards } = require('../lib/seasonAwards');

const player = (user_id, correct_predictions, total_predictions = 100) =>
  ({ user_id, correct_predictions, total_predictions });
const event = id => ({ id, date: '2026-01-0' + id });
const result = (user_id, fight_id, points, event_id = 1) =>
  ({ user_id, event_id, fight_id, points, predicted_correctly: points > 0 });

test('accuracy awards use sample sizes, include ties and keep individual changes for occasional players', () => {
  const players = [player('a', 70), player('b', 140, 200), player('c', 99, 99), player('d', 60)];
  const previous = { standings: [player('a', 50), player('b', 75), player('c', 25), player('d', 10, 99)] };
  const awards = buildSeasonAwards([], players, previous);
  assert.deepEqual(awards.sharpest_eye, ['a', 'b']);
  assert.deepEqual(awards.most_improved, ['a']);
  assert.equal(players[0].accuracy_change, 20);
  assert.equal(players[1].accuracy_change, -5);
  assert.equal(players[2].accuracy_change, 75);
  assert.ok(players[3].accuracy_change > 49);
  const newcomers = [player('new', 98)];
  const first = buildSeasonAwards([], newcomers);
  assert.deepEqual(first.most_improved, []);
  assert.equal(first.has_previous_season, false);
  assert.equal(newcomers[0].accuracy_change, undefined);
});

test('Hot Hand orders by event and scoring time, counts across events and credits tied players', () => {
  const players = [player('a', 3, 4), player('b', 3, 3)];
  const cards = [
    { event: event(2), results: [result('a', 4, 1, 2), result('b', 4, 1, 2)] },
    { event: event(1), results: [
      { ...result('a', 3, 0), created_at: '2026-01-01T10:00:00Z' },
      { ...result('a', 1, 1), created_at: '2026-01-01T11:00:00Z' },
      { ...result('a', 2, 1), created_at: '2026-01-01T11:00:00Z' },
      result('b', 1, 1), result('b', 3, 1),
    ] },
  ];
  const awards = buildSeasonAwards(cards, players);
  assert.deepEqual(awards.hot_hand, ['a', 'b']);
  assert.equal(players[0].longest_win_streak, 3);
});

test('group nights rank collective accuracy and exclude small fields and low participation', () => {
  const players = ['a', 'b', 'c', 'd'].map(id => player(id, 10, 20));
  const night = (id, count, correct, people = 4) => ({
    event: event(id),
    results: Array.from({ length: count }, (_, i) =>
      result(players[i % people].user_id, Math.floor(i / people), i < correct ? 1 : 0, id)),
  });
  const awards = buildSeasonAwards([
    night(1, 20, 15), night(2, 40, 22), night(3, 20, 20, 3), night(4, 19, 0), night(5, 40, 30),
  ], players);
  assert.deepEqual(awards.best_nights.map(n => n.event.id), [1, 5]);
  assert.deepEqual(awards.worst_nights.map(n => n.event.id), [2]);
});

const fighter = (FightId, FighterId, FirstName, odds) => ({ EventId: 1, FightId, FighterId, FirstName, odds });
const pick = (user_id, fight_id, fighter_id, betting_odds) => ({ user_id, fight_id, fighter_id, betting_odds });
const outcomes = [
  { fight_id: 1, fighter_id: 10, is_completed: true, result_type: 'winner' },
  { fight_id: 2, fighter_id: 20, is_completed: true, result_type: 'winner' },
  { fight_id: 3, fighter_id: null, is_completed: true, result_type: 'no_contest' },
];
const rows = [
  fighter(1, 10, 'Red', -120), fighter(1, 11, 'Blue', 110),
  fighter(2, 20, 'Green', 230), fighter(3, 30, 'Gold', 160),
];
const cards = [{ event: event(1), results: [
  result('a', 1, 4), result('a', 2, 3), result('a', 3, 0),
  result('b', 1, 0), result('b', 3, 0), result('c', 1, 4), result('d', 1, 0),
] }];
const picks = [
  pick('a', 1, 10, 250), pick('a', 2, 20, null), pick('a', 3, 30, 160),
  pick('b', 1, 11, 110), pick('b', 3, 30, 160), pick('c', 1, 10, -150), pick('d', 1, 11, 110),
  pick('bot', 2, 20, 210),
];

test('underdog awards prioritize saved odds, ignore void fights and count points from winning pix', () => {
  const awards = buildFightAwards(cards, rows, outcomes, picks);
  assert.deepEqual(awards.underdog_hunters, [{ user_id: 'a', attempts: 2, wins: 2, points: 7 }]);
  assert.deepEqual(awards.favorites.map(f => f.name).sort(), ['Blue', 'Gold', 'Red']);
  assert.deepEqual(awards.public_enemies, [{ name: 'Blue', votes: 2, misses: 2 }]);
});

test('Clean Sweep checks every decided fight, including cards below the scoring record', () => {
  const awards = buildFightAwards(cards, rows, outcomes, picks);
  assert.deepEqual(awards.sweeps, [{ user_id: 'a', event: event(1), correct: 2 }]);
  assert.deepEqual(buildFightAwards(cards, rows, outcomes.slice(0, 2), picks).sweeps, []);
  const extra = [...rows, fighter(4, 40, 'Four', 100)];
  assert.deepEqual(buildFightAwards(cards, extra, [...outcomes, { fight_id: 4, fighter_id: 40, is_completed: true }], picks).sweeps, []);
  assert.equal(buildFightAwards(cards, [...rows, { ...extra.at(-1), FightStatus: 'Cancelled' }], outcomes, picks).sweeps.length, 1);
});
