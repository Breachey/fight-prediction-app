import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { createServer } from 'vite';

let vite;
let GroupHighlights;
let SeasonProjections;
before(async () => {
  vite = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: false,
    esbuild: { jsx: 'automatic' },
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  ({ GroupHighlights } = await vite.ssrLoadModule('/src/components/SeasonHighlights.jsx'));
  ({ default: SeasonProjections } = await vite.ssrLoadModule('/src/components/SeasonProjections.jsx'));
});
after(() => vite.close());

function renderHighlights(fields) {
  const recap = {
    players: [{ user_id: '1', username: 'Sam', event_wins: 2, longest_win_streak: 4,
      accuracy: 70, correct_predictions: 21, total_predictions: 30 }],
    event_count: 3, total_pix: 30, records: [],
    ...fields,
  };
  return renderToStaticMarkup(createElement(StaticRouter, null, createElement(GroupHighlights, { recap })));
}

test('a recap from before awards still shows totals and event wins', () => {
  const html = renderHighlights({});
  assert.match(html, /Scored pix/);
  assert.match(html, /Crown Collector/);
  assert.doesNotMatch(html, /Clean Sweep|undefined/);
});

test('partial award data shows available results without claiming nobody swept a card', () => {
  const html = renderHighlights({
    awards: { hot_hand: ['1'], sharpest_eye: ['1'], best_nights: [{ event: { id: 5, name: 'Finale' }, correct: 20, pix: 30 }] },
    fight_awards: { public_enemies: [{ name: 'Alex', votes: 8, misses: 6 }] },
  });
  assert.match(html, /Hot Hand/);
  assert.match(html, /Sharpest Eye/);
  assert.match(html, /Finale/);
  assert.match(html, /Alex/);
  assert.doesNotMatch(html, /Worst Night|Clean Sweep|undefined/);
});

test('shared event wins and streaks name the players involved', () => {
  const html = renderHighlights({
    players: [
      { user_id: '1', username: 'Sam', event_wins: 3, event_win_streak: 3 },
      { user_id: '2', username: 'Lee', event_wins: 1, longest_losing_streak: 8 },
    ],
    awards: {
      dead_heats: [{ event: { id: 5, name: 'Finale' }, winners: ['1', '2'], points: 17 }],
      event_win_streak: ['1'], losing_streak: ['2'],
    },
  });
  assert.match(html, /Dead Heat/);
  assert.match(html, /17 pts each/);
  assert.match(html, /3 consecutive events/);
  assert.match(html, /8 pix wrong/);
});

test('projected ranks reflect the selected field and share ties without affecting actual results', () => {
  const render = recap => renderToStaticMarkup(createElement(SeasonProjections, { recap }));
  assert.equal(render({}), '');
  const players = ['Sam', 'Lee', 'Ada', 'Kai'].map((username, i) => ({
    user_id: String(i), username, rank: i + 1, events_played: 10, accuracy: 60,
    total_points: 300 - i * 20, total_predictions: i === 3 ? 1 : 100,
  }));
  const html = render({
    players, awards: { minimum_pix: 100 }, event_count: 15,
    projections: [3, 0, 1, 2].map(i => ({
      user_id: String(i), points: [300, 300, 275, 500][i], missed_fights: 30, solo_rank: i === 2 ? 3 : 1,
    })),
  });
  assert.doesNotMatch(html, /Kai|undefined/);
  assert.match(html, /tie for <b>#1/);
  assert.deepEqual([...html.matchAll(/class="tape-place">(\d+)/g)].map(m => m[1]), ['1', '1', '3']);
});
