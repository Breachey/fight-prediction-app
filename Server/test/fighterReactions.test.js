const assert = require('node:assert/strict');
const test = require('node:test');
const { summarizeFighterReactions } = require('../lib/fighterReactions');

test('community rankings count each side separately and break ties by fighter name', () => {
  const rows = [
    { fighter_id: 1, fighter_name: 'Zion Cruz', reminder_type: 'heart_eyes' },
    { fighter_id: '1', fighter_name: 'Zion Cruz', reminder_type: 'heart_eyes' },
    { fighter_id: 1, fighter_name: 'Zion Cruz', reminder_type: 'broken_heart' },
    { fighter_id: 2, fighter_name: 'Avery Vale', reminder_type: 'heart_eyes' },
    { fighter_id: 3, fighter_name: 'Blake Perez', reminder_type: 'heart_eyes' },
    { fighter_id: 3, fighter_name: 'Blake Perez', reminder_type: 'broken_heart' },
    { fighter_id: 4, fighter_name: 'Casey Price', reminder_type: 'broken_heart' },
    { fighter_id: 4, fighter_name: 'Casey Price', reminder_type: 'broken_heart' },
  ];

  const ranking = summarizeFighterReactions(rows, { ranked: true });
  assert.deepEqual(ranking.liked.map(({ fighter_id, count }) => [fighter_id, count]), [[1, 2], [2, 1], [3, 1]]);
  assert.deepEqual(ranking.disliked.map(({ fighter_id, count }) => [fighter_id, count]), [[4, 2], [3, 1], [1, 1]]);
});

test('profile preferences include legacy dislikes and omit private reminder fields', () => {
  const profile = summarizeFighterReactions([
    { fighter_id: 1, fighter_name: 'Avery Vale', reminder_type: 'heart_eyes', user_id: 10, updated_at: '2026-12-06' },
    { fighter_id: 2, fighter_name: ' Blake Perez ', user_id: 10, updated_at: '2025-05-19' },
    { fighter_id: 3, fighter_name: null, reminder_type: 'broken_heart', user_id: 10 },
    { fighter_id: 4, fighter_name: 'Casey Lee', reminder_type: 'unknown', user_id: 10 },
  ]);
  assert.deepEqual(profile, {
    liked: [{ fighter_id: 1, fighter_name: 'Avery Vale' }],
    disliked: [{ fighter_id: 2, fighter_name: 'Blake Perez' }, { fighter_id: 3, fighter_name: 'Fighter 3' }],
  });
});

test('community lists show five leaders and profiles keep the full list', () => {
  const rows = Array.from({ length: 7 }, (_, index) => ({
    fighter_id: index + 1, fighter_name: `Fighter ${index + 1}`, reminder_type: 'heart_eyes',
  }));
  assert.equal(summarizeFighterReactions(rows, { ranked: true }).liked.length, 5);
  assert.equal(summarizeFighterReactions(rows).liked.length, 7);
  assert.deepEqual(summarizeFighterReactions([]), { liked: [], disliked: [] });
});
