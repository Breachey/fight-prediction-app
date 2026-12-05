import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatAverageFightTime,
  formatLastFightRecency,
  getComparisonWidth,
  getFighterStatAdvantages,
  getMatchupComparison,
  getMetricScalePosition,
  getMetricScaleRatio,
  parseRecentForm,
} from '../src/utils/fighterStats.js';

test('stat advantages account for rank, win rate, American odds, and signed streaks', () => {
  assert.deepEqual(getFighterStatAdvantages({
    fighter1_rank: '6', fighter2_rank: 3,
    fighter1_record: '8-0', fighter2_record: '18-8-1',
    fighter1_odds: '−270', fighter2_odds: '+257',
    fighter1_height: 74, fighter2_height: 72,
    fighter1_reach: 76, fighter2_reach: 75,
    fighter1_streak: 3, fighter2_streak: -2,
  }), {
    rank: 'fighter2', record: 'fighter1', odds: 'fighter1',
    height: 'fighter1', reach: 'fighter1', streak: 'fighter1',
  });
});

test('stat advantages leave missing values and ties unmarked', () => {
  assert.deepEqual(getFighterStatAdvantages({
    fighter1_rank: ' ', fighter2_rank: 49,
    fighter1_record: '0-0', fighter2_record: '3-1',
    fighter1_odds: 'EVEN', fighter2_odds: '+100',
    fighter1_height: 0, fighter2_height: 72,
    fighter1_reach: 75, fighter2_reach: null,
    fighter1_streak: -2, fighter2_streak: -2,
  }), {
    rank: null, record: null, odds: null, height: null, reach: null, streak: null,
  });
});

test('comparison widths use the same matchup scale', () => {
  assert.equal(getComparisonWidth(4, 5, 1), 80);
  assert.equal(getComparisonWidth(5, 4, 1), 100);
  assert.equal(getComparisonWidth(null, 4, 1), 0);
});

test('metric plot positions use explicit scales and keep dots inside the lane', () => {
  assert.equal(getMetricScaleRatio(4, 8), 0.5);
  assert.equal(getMetricScaleRatio(12, 8), 1);
  assert.equal(getMetricScaleRatio(null, 8), null);
  assert.equal(getMetricScalePosition(0, 100), 4);
  assert.equal(getMetricScalePosition(50, 100), 50);
  assert.equal(getMetricScalePosition(100, 100), 96);
});

test('matchup edge positions show the leading side and preserve lower-is-better meaning', () => {
  assert.deepEqual(getMatchupComparison(4, 5), {
    comparable: true,
    leader: 'blue',
    delta: 1,
    edgePosition: 58,
  });

  const absorbed = getMatchupComparison(8.13, 5.18, 'lower');
  assert.equal(absorbed.leader, 'blue');
  assert.equal(Number(absorbed.delta.toFixed(2)), 2.95);
  assert.ok(absorbed.edgePosition > 50);

  assert.deepEqual(getMatchupComparison(null, 5), {
    comparable: false,
    leader: null,
    delta: null,
    edgePosition: 50,
  });
});

test('fighter stat formatters keep compact display values', () => {
  assert.deepEqual(parseRecentForm('W,L,NC,D,W,L'), ['W', 'L', 'NC', 'D', 'W']);
  assert.equal(formatAverageFightTime(811), '13:31');
  assert.equal(
    formatLastFightRecency('2026-07-11', new Date('2026-08-24T12:00:00Z')),
    '6w since last fight'
  );
});
