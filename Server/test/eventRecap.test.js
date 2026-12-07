const test = require('node:test');
const assert = require('node:assert/strict');
const { buildEventRecap } = require('../lib/eventRecap');

const users = [
  { user_id: 1, username: 'Avery', is_bot: false, avatar_config: { character: 'squid' } },
  { user_id: 2, username: 'Blake', is_bot: false },
  { user_id: 3, username: 'Casey', is_bot: false },
  { user_id: 4, username: 'Robot', is_bot: true },
];

const fightRows = [
  { FightId: 10, FightOrder: 3, CardSegment: 'Prelims1', FighterId: 101, FirstName: 'Red', LastName: 'One' },
  { FightId: 10, FightOrder: 3, CardSegment: 'Prelims1', FighterId: 102, FirstName: 'Blue', LastName: 'One' },
  { FightId: 11, FightOrder: 2, CardSegment: 'Main', FighterId: 111, FirstName: 'Red', LastName: 'Two' },
  { FightId: 11, FightOrder: 2, CardSegment: 'Main', FighterId: 112, FirstName: 'Blue', LastName: 'Two' },
  { FightId: 12, FightOrder: 1, CardSegment: 'Main', FighterId: 121, FirstName: 'Red', LastName: 'Three' },
  { FightId: 12, FightOrder: 1, CardSegment: 'Main', FighterId: 122, FirstName: 'Blue', LastName: 'Three' },
];

const fightResults = [
  { fight_id: 10, fighter_id: 102, is_completed: true },
  { fight_id: 11, fighter_id: 111, is_completed: true },
  { fight_id: 12, fighter_id: 122, is_completed: true },
];

const predictions = [
  { fight_id: 10, fighter_id: 102, betting_odds: 350, user_id: 1 },
  { fight_id: 10, fighter_id: 101, betting_odds: -450, user_id: 2 },
  { fight_id: 10, fighter_id: 101, betting_odds: -450, user_id: 3 },
  { fight_id: 10, fighter_id: 102, betting_odds: 350, user_id: 4 },
  { fight_id: 11, fighter_id: 111, betting_odds: -120, user_id: 1 },
  { fight_id: 11, fighter_id: 111, betting_odds: -120, user_id: 2 },
  { fight_id: 11, fighter_id: 112, betting_odds: 100, user_id: 3 },
  { fight_id: 12, fighter_id: 122, betting_odds: 150, user_id: 1 },
  { fight_id: 12, fighter_id: 121, betting_odds: -175, user_id: 2 },
  { fight_id: 12, fighter_id: 121, betting_odds: -175, user_id: 3 },
];

const predictionResults = [
  { fight_id: 10, user_id: 1, username: 'Avery', predicted_correctly: true, points: 5 },
  { fight_id: 10, user_id: 2, username: 'Blake', predicted_correctly: false, points: 0 },
  { fight_id: 10, user_id: 3, username: 'Casey', predicted_correctly: false, points: 0 },
  { fight_id: 11, user_id: 1, username: 'Avery', predicted_correctly: true, points: 2 },
  { fight_id: 11, user_id: 2, username: 'Blake', predicted_correctly: true, points: 2 },
  { fight_id: 11, user_id: 3, username: 'Casey', predicted_correctly: false, points: 0 },
  { fight_id: 12, user_id: 1, username: 'Avery', predicted_correctly: true, points: 5 },
  { fight_id: 12, user_id: 2, username: 'Blake', predicted_correctly: false, points: 0 },
  { fight_id: 12, user_id: 3, username: 'Casey', predicted_correctly: false, points: 0 },
];

test('builds a human-only completed-event podium and social awards', () => {
  const recap = buildEventRecap({
    event: { id: 99, name: 'UFC Friends Night', is_completed: true },
    users,
    fightRows,
    fightResults,
    predictions,
    predictionResults,
    leaderboard: [
      { user_id: 4, username: 'Robot', is_bot: true, total_points: 99, correct_predictions: 3, total_predictions: 3, accuracy: 100 },
      { user_id: 1, username: 'Avery', is_bot: false, total_points: 12, correct_predictions: 3, total_predictions: 3, accuracy: 100 },
      { user_id: 2, username: 'Blake', is_bot: false, total_points: 2, correct_predictions: 1, total_predictions: 3, accuracy: 33 },
      { user_id: 3, username: 'Casey', is_bot: false, total_points: 0, correct_predictions: 0, total_predictions: 3, accuracy: 0 },
    ],
  });

  assert.equal(recap.status, 'complete');
  assert.equal(recap.participant_count, 3);
  assert.deepEqual(recap.podium.map((entry) => entry.username), ['Avery', 'Blake', 'Casey']);
  assert.equal(recap.winners[0].username, 'Avery');
  assert.equal(recap.awards.find((award) => award.id === 'biggest_upset').value, '+350');
  assert.equal(recap.awards.find((award) => award.id === 'contrarian_call').value, '33% of pix');
  assert.equal(recap.awards.find((award) => award.id === 'group_bad_beat').value, '2 burned');
  assert.equal(recap.awards.find((award) => award.id === 'hot_hand').value, '3 straight');
  assert.equal(recap.awards.find((award) => award.id === 'perfect_main_card').headline, 'Avery swept the main card');
  assert.equal(recap.awards.find((award) => award.id === 'perfect_card').value, '3/3');
  assert.equal(recap.awards.find((award) => award.id === 'underdog_hunter').value, '2 hits');
  assert.equal(recap.awards.find((award) => award.id === 'second_half_surge').value, '7 pts');
  assert.equal(recap.awards.find((award) => award.id === 'winning_margin').value, '10 pts');
  assert.match(recap.share_text, /Winner: Avery — 12 pts/);
  assert.doesNotMatch(recap.share_text, /Robot/);
  assert.deepEqual(recap.fight_replay.players.map((player) => player.username), ['Avery', 'Blake', 'Casey']);
  assert.deepEqual(recap.fight_replay.fights.map((fight) => fight.fight_id), ['10', '11', '12']);
  assert.deepEqual(recap.fight_replay.fights.at(-1).standings[0], {
    user_id: '1', rank: 1, total_points: 12, fight_points: 5, rank_change: 0,
  });
});

test('skips unsupported awards when picks or results are missing', () => {
  const recap = buildEventRecap({
    event: { id: 101, name: 'Sparse Card', is_completed: true },
    users,
    fightRows,
    fightResults,
    predictions: predictions.filter((prediction) => prediction.fight_id === 10),
    predictionResults: predictionResults.filter((result) => result.fight_id === 10),
    leaderboard: [
      { user_id: 1, username: 'Avery', total_points: 5 },
      { user_id: 2, username: 'Blake', total_points: 0 },
    ],
  });

  assert.equal(recap.awards.some((award) => award.id === 'perfect_card'), false);
  assert.equal(recap.awards.some((award) => award.id === 'underdog_hunter'), false);
  assert.equal(recap.awards.find((award) => award.id === 'winning_margin').value, '5 pts');
});

test('keeps pending and empty events stable', () => {
  const recap = buildEventRecap({ event: { id: 100, name: 'Future Card', is_completed: false } });

  assert.equal(recap.status, 'pending');
  assert.deepEqual(recap.podium, []);
  assert.deepEqual(recap.awards, []);
  assert.equal(recap.participant_count, 0);
  assert.equal(recap.fight_replay, null);
});

test('replays the recorded points and lead change on the final bout in red-blue corner order', () => {
  const recap = buildEventRecap({
    event: { id: 99, is_completed: true },
    users,
    fightRows: [...fightRows].reverse().map((row) => ({ ...row, Corner: row.FirstName })),
    fightResults: [fightResults[2], fightResults[0], { fight_id: 11, is_completed: false }],
    predictionResults: [
      { fight_id: 12, user_id: 1, predicted_correctly: true, points: 6 },
      { fight_id: 10, user_id: 1, predicted_correctly: false, points: 0 },
      { fight_id: 12, user_id: 2, predicted_correctly: false, points: 0 },
      { fight_id: 10, user_id: 2, predicted_correctly: true, points: 4 },
      { fight_id: 12, user_id: 4, predicted_correctly: true, points: 8 },
    ],
    leaderboard: [
      { user_id: 1, username: 'Avery', total_points: 6, correct_predictions: 1, total_predictions: 2 },
      { user_id: 2, username: 'Blake', total_points: 4, correct_predictions: 1, total_predictions: 2 },
      { user_id: 4, username: 'Robot', is_bot: true, total_points: 8, total_predictions: 1 },
    ],
  });

  const { fights } = recap.fight_replay;
  assert.deepEqual(fights.map((fight) => fight.fight_id), ['10', '12']);
  assert.deepEqual(fights[0].standings.map((entry) => [entry.user_id, entry.total_points, entry.rank_change]), [
    ['2', 4, 0], ['1', 0, 0],
  ]);
  assert.deepEqual(fights[1].standings.map((entry) => [entry.user_id, entry.total_points, entry.fight_points, entry.rank_change]), [
    ['1', 6, 6, 1], ['2', 4, 0, -1],
  ]);
  assert.equal(fights[1].red_fighter, 'Red Three');
  assert.equal(fights[1].blue_fighter, 'Blue Three');
  assert.equal(fights[1].winner_corner, 'blue');
  assert.equal(recap.awards.find((award) => award.id === 'final_fight_leap').value, '+1 place');
});

test('keeps the recorded neutral final bout and withholds incomplete scoring histories', () => {
  const input = {
    event: { id: 99, is_completed: true },
    users,
    fightRows,
    fightResults: [fightResults[0], { fight_id: 12, is_completed: true, result_type: 'draw', fighter_id: 122 }],
    predictionResults: [
      { fight_id: 10, user_id: 1, predicted_correctly: true, points: 5 },
      { fight_id: 12, user_id: 1, predicted_correctly: false, points: 0 },
    ],
    leaderboard: [{ user_id: 1, username: 'Avery', total_points: 5, total_predictions: 2 }],
  };

  const neutral = buildEventRecap(input).fight_replay.fights.at(-1);
  assert.equal(neutral.result_type, 'draw');
  assert.equal(neutral.winner_name, null);
  assert.equal(neutral.standings[0].total_points, 5);
  assert.equal(neutral.standings[0].fight_points, 0);
  assert.equal(buildEventRecap({ ...input, predictionResults: input.predictionResults.slice(0, 1) }).fight_replay, null);
});
