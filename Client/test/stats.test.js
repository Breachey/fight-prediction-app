import assert from 'node:assert/strict';
import test from 'node:test';
import { formatStatsDate, getStatsChartSeries, groupEventTiers, normalizeStatsPeriod, sortStatsEvents } from '../src/utils/stats.js';

test('the chart leaves gaps for missing group averages and keeps a real zero', () => {
  const { positions, averagePath } = getStatsChartSeries([
    { total_points: 10, average_points_all_users: 0 },
    { total_points: 5, average_points_all_users: null },
    { total_points: 20, average_points_all_users: 12 },
    { total_points: 12, average_points_all_users: '8' },
  ]);
  assert.equal(positions[0].averageY, 95);
  assert.equal(positions[1].averageY, null);
  assert.deepEqual(averagePath.match(/[ML]/g), ['M', 'M', 'L']);
});

test('single-event chart has a centered score and readable distinct tick values', () => {
  const { positions, averagePath, trend, ticks } = getStatsChartSeries([{ total_points: 1 }]);
  assert.equal(positions[0].x, 50);
  assert.equal(averagePath, '');
  assert.equal(trend, null);
  assert.deepEqual(ticks.map(({ value }) => value), [1, 0]);
});

test('tier list gives equal scores a tie and sorts different scores into relative tiers', () => {
  const top = { event_id: 1, total_points: 60 };
  const low = { event_id: 2, total_points: 15 };
  const tie = { event_id: 3, total_points: 60 };
  assert.deepEqual(groupEventTiers([low, top]), [
    { tier: 'S', events: [top] },
    { tier: 'F', events: [low] },
  ]);
  assert.deepEqual(groupEventTiers([top, tie]), [{ tier: 'Tied', events: [top, tie] }]);
});

test('calendar event dates stay on the correct day in western time zones', () => {
  const value = '2026-01-01';
  const expected = new Date(value).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  assert.equal(formatStatsDate(value), expected);
  const events = [{ event_date: '2026-12-01', event_id: 2 }, { event_date: value, event_id: 1 }];
  assert.deepEqual(sortStatsEvents(events).map(({ event_id }) => event_id), [1, 2]);
});

test('stats keeps legacy all-time aliases and explicit historical periods', () => {
  assert.equal(normalizeStatsPeriod('all', 2026), 'all-time');
  assert.equal(normalizeStatsPeriod('2023', 2026), '2023');
  assert.equal(normalizeStatsPeriod('2e3', 2026), '2026');
});
