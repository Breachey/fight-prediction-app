import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonCarousel, seasonSelection } from '../src/utils/seasonCarousel.js';
import { buildWorkspaceSearch, resolveWorkspaceState } from '../src/utils/workspaceState.js';

const events = [
  { id: 10, date: '2025-04-01', is_completed: true, has_season_recap: true },
  { id: 11, date: '2025-12-01', is_completed: true, has_season_recap: true },
  { id: 20, date: '2026-12-01', is_completed: true, has_season_recap: true },
  { id: 30, date: '2027-01-01', is_completed: true },
  { id: 31, date: '2027-01-08', is_completed: false },
  { id: 32, date: '2027-02-01', is_completed: false },
];

test('year dropdown targets a finished season recap or the next open event', () => {
  assert.deepEqual(seasonSelection(events, 2025), { eventId: 11, tapeYear: 2025 });
  assert.deepEqual(seasonSelection(events, 2026), { eventId: 20, tapeYear: 2026 });
  assert.deepEqual(seasonSelection(events, 2027), { eventId: 31, tapeYear: null });
  assert.equal(seasonSelection(events, 2028), null);
  const carousel = seasonCarousel(events, null, null, 2026);
  assert.deepEqual(carousel.years, [2027, 2026, 2025]);
  assert.equal(carousel.index, 1);
  assert.equal(carousel.cards[1].tapeYear, 2026);
});

test('a recap is distinct from the finale and preserves the previous view in links', () => {
  const state = resolveWorkspaceState(buildWorkspaceSearch(11, 'props', 2025), '20');
  assert.equal(state.view, 'props');
  const carousel = seasonCarousel(events, state.eventId, state.tapeYear);
  assert.equal(carousel.index, 2);
  assert.equal(carousel.cards.length, 3);
  assert.equal(carousel.eventId, 11);
  assert.equal(carousel.cards.at(-1).id, undefined);
  const finale = seasonCarousel(events, '11', null);
  assert.equal(finale.index, 1);
  assert.equal(finale.tapeYear, null);
  assert.equal(seasonCarousel(events, '11', 2026).eventId, 20);
});

test('an unavailable recap falls back to a real event and never changes the event catalog', () => {
  const current = seasonCarousel(events, '31', 2027);
  assert.equal(current.eventId, 31);
  assert.equal(current.tapeYear, null);
  assert.equal(current.cards.length, 3);
  assert.equal(events.length, 6);
  assert.equal(seasonCarousel([], null, null).cards.length, 0);
});
