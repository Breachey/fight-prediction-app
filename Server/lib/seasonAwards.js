// The same ordering is used by Stats and the season awards, including historical
// events where several fights were scored together.
function orderSeasonResults(results, eventMap) {
  const time = value => value ? Date.parse(value) : -Infinity;
  return [...results].sort((a, b) =>
    time(eventMap.get(Number(a.event_id))?.date) - time(eventMap.get(Number(b.event_id))?.date) ||
    time(a.created_at) - time(b.created_at) ||
    Number(a.fight_id) - Number(b.fight_id)
  );
}

function longestPixStreak(results, correct) {
  let current = 0;
  let longest = 0;
  for (const row of results) {
    current = row.predicted_correctly === correct ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return longest;
}

function calculateLongestWinStreak(results) {
  return longestPixStreak(results, true);
}

const accuracy = player => 100 * player.correct_predictions / player.total_predictions;

function leaders(rows, metric) {
  if (!rows.length) return [];
  const best = Math.max(...rows.map(metric));
  return rows.filter(row => metric(row) === best);
}

function buildSeasonAwards(cards, players, previous) {
  const minimum = 100;
  const prior = new Map((previous?.standings || []).map(p => [p.user_id, p]));
  const events = new Map(cards.map(card => [Number(card.event.id), card.event]));
  const resultsByUser = new Map(players.map(p => [p.user_id, []]));
  const nights = [];
  for (const { event, results } of cards) {
    const participants = new Set();
    let correct = 0;
    for (const result of results) {
      const userId = String(result.user_id);
      resultsByUser.get(userId).push(result);
      participants.add(userId);
      if (result.predicted_correctly) correct++;
    }
    if (participants.size >= 4 && results.length >= 20) {
      nights.push({ event, correct, pix: results.length, players: participants.size });
    }
  }

  for (const player of players) {
    const rows = orderSeasonResults(resultsByUser.get(player.user_id), events);
    player.longest_win_streak = calculateLongestWinStreak(rows);
    player.longest_losing_streak = longestPixStreak(rows, false);
    const last = prior.get(player.user_id);
    if (last) {
      player.previous_accuracy = accuracy(last);
      player.accuracy_change = accuracy(player) - accuracy(last);
    }
  }
  const qualified = players.filter(p => p.total_predictions >= minimum);
  const improved = qualified.filter(p => prior.get(p.user_id)?.total_predictions >= minimum && p.accuracy_change > 0);
  const ids = list => list.map(p => p.user_id);
  return {
    minimum_pix: minimum,
    has_previous_season: Boolean(previous),
    hot_hand: ids(leaders(players.filter(p => p.longest_win_streak > 0), p => p.longest_win_streak)),
    losing_streak: ids(leaders(players.filter(p => p.longest_losing_streak > 0), p => p.longest_losing_streak)),
    event_win_streak: ids(leaders(players.filter(p => p.event_win_streak > 0), p => p.event_win_streak)),
    sharpest_eye: ids(leaders(qualified, accuracy)),
    most_improved: ids(leaders(improved, p => p.accuracy_change)),
    best_nights: leaders(nights, n => n.correct / n.pix),
    worst_nights: leaders(nights, n => -n.correct / n.pix),
  };
}

// Only scored human pix enter these totals. A draw or no contest has no losing
// fighter and cannot give a fighter the Public Enemy award.
function buildFightAwards(cards, fightRows, outcomes, predictions) {
  const outcomesByFight = new Map(outcomes.map(row => [String(row.fight_id), row]));
  const picks = new Map(predictions.map(p => [p.user_id + ':' + p.fight_id, p]));
  const cardsById = new Map();
  for (const row of fightRows) {
    if (/^cancel/i.test(row.FightStatus || '')) continue;
    const eventId = String(row.EventId);
    const fightId = String(row.FightId);
    if (!cardsById.has(eventId)) cardsById.set(eventId, new Map());
    const fights = cardsById.get(eventId);
    if (!fights.has(fightId)) fights.set(fightId, new Map());
    fights.get(fightId).set(String(row.FighterId), row);
  }

  const fighters = new Map();
  const hunters = new Map();
  const sweeps = [];
  for (const { event, results } of cards) {
    const fights = cardsById.get(String(event.id));
    if (!fights) continue;
    const eligible = new Set();
    const hits = new Map();
    let complete = true;
    for (const fightId of fights.keys()) {
      const outcome = outcomesByFight.get(fightId);
      if (!outcome?.is_completed) {
        complete = false;
      } else if (outcome.fighter_id != null && (!outcome.result_type || outcome.result_type === 'winner')) {
        eligible.add(fightId);
      } else if (!['draw', 'no_contest'].includes(outcome.result_type)) {
        complete = false;
      }
    }

    for (const row of results) {
      const user = String(row.user_id);
      const fight = String(row.fight_id);
      if (!fights.has(fight)) {
        complete = false;
        continue;
      }
      const decided = eligible.has(fight);
      if (decided && row.predicted_correctly) {
        if (!hits.has(user)) hits.set(user, new Set());
        hits.get(user).add(fight);
      }
      const pick = picks.get(user + ':' + fight);
      if (!pick) continue;
      const id = String(pick.fighter_id);
      const fighter = fights.get(fight).get(id);
      if (!fighter) continue;
      const name = [fighter.FirstName, fighter.LastName].filter(Boolean).join(' ');
      if (name) {
        const stat = fighters.get(id) || { name, votes: 0, misses: 0 };
        stat.votes++;
        if (decided && !row.predicted_correctly) stat.misses++;
        fighters.set(id, stat);
      }
      if (decided && Number(pick.betting_odds ?? fighter.odds) > 0) {
        const stat = hunters.get(user) || { user_id: user, attempts: 0, wins: 0, points: 0 };
        stat.attempts++;
        if (row.predicted_correctly) {
          stat.wins++;
          stat.points += Number(row.points) || 0;
        }
        hunters.set(user, stat);
      }
    }
    if (complete && eligible.size >= 2) {
      for (const [user_id, correct] of hits) {
        if (correct.size === eligible.size) sweeps.push({ event, user_id, correct: correct.size });
      }
    }
  }
  return {
    sweeps,
    underdog_hunters: leaders([...hunters.values()].filter(h => h.wins > 0), h => h.wins),
    favorites: leaders([...fighters.values()], fighter => fighter.votes),
    public_enemies: leaders([...fighters.values()].filter(f => f.misses > 0), fighter => fighter.misses),
  };
}

module.exports = { orderSeasonResults, calculateLongestWinStreak, buildSeasonAwards, buildFightAwards };
