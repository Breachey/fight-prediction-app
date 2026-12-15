const { buildSeasonAwards } = require('./seasonAwards');
const { buildLeaderboardFromResults, getEventsInYear } = require('./leaderboardData');

// Closing a season is explicit. A gap in scheduled events must never award a title.
const CLOSED_SEASONS = [2025, 2026];

function closedSeasons(events) {
  return CLOSED_SEASONS.filter(year => {
    const cards = getEventsInYear({ events }, year);
    return cards.length && cards.every(card => card.is_completed);
  });
}

function humanResults(snapshot, userCache, event) {
  return (snapshot.resultsByEvent.get(String(event.id)) || []).filter(result => {
    const id = String(result.user_id);
    return userCache.userIdToUsername.has(id) && !userCache.userIdToIsBot.get(id);
  });
}

function buildChampionships(snapshot, userCache) {
  const seasons = new Map();
  const titles = new Map();
  for (const year of closedSeasons(snapshot.events)) {
    const events = getEventsInYear(snapshot, year)
      .sort((a, b) => a.date.localeCompare(b.date) || Number(a.id) - Number(b.id));
    const cards = events.map(event => ({ event, results: humanResults(snapshot, userCache, event) }))
      .filter(card => card.results.length);
    const standings = buildLeaderboardFromResults(cards.flatMap(card => card.results), userCache);
    const top = standings[0]?.total_points;
    if (top > 0) {
      for (const player of standings) {
        if (player.total_points !== top) break;
        const years = titles.get(player.user_id) || [];
        years.push(year);
        titles.set(player.user_id, years);
      }
    }
    seasons.set(year, { cards, standings });
  }
  return { seasons, titles };
}

function withSeasonTitles(entries, titles) {
  return entries.map(entry => {
    const years = titles.get(String(entry.user_id)) || [];
    return { ...entry, season_win_count: years.length, season_win_years: years };
  });
}

function findSoloCall(card, previous) {
  const votes = new Map();
  for (const row of card.results) {
    if (row.fight_id == null) continue;
    const id = String(row.fight_id);
    const fight = votes.get(id) || { fight_id: id, voters: 0, correct: 0 };
    fight.voters++;
    if (row.predicted_correctly) {
      fight.correct++;
      fight.user_id = String(row.user_id);
      fight.points = Number(row.points);
    }
    votes.set(id, fight);
  }
  let best = previous;
  for (const fight of votes.values()) {
    if (fight.correct !== 1 || fight.voters < 4) continue;
    if (!best || fight.voters > best.voters ||
        (fight.voters === best.voters && fight.points > best.points)) {
      best = { ...fight, event: card.event };
    }
  }
  return best;
}

function projectFullSeason(players, missedFights) {
  return players.map(player => {
    const missed = missedFights.get(player.user_id);
    // Accuracy × average points per correct pix reduces to points per scored
    // pix, including bonuses. Round once, after combining all missed cards.
    const extra = Math.round(missed * player.total_points / player.total_predictions);
    const points = player.total_points + extra;
    return {
      user_id: player.user_id, points, missed_fights: missed,
      solo_rank: 1 + players.filter(other => other.total_points > points).length,
    };
  }).sort((a, b) => b.points - a.points);
}

function buildSeasonRecap(year, championships, userCache) {
  const season = championships.seasons.get(year);
  if (!season) return null;
  const { cards, standings } = season;
  const players = withSeasonTitles(standings, championships.titles);
  const byId = new Map();
  players.forEach((player, i) => {
    player.rank = i && player.total_points === players[i - 1].total_points ? players[i - 1].rank : i + 1;
    player.event_wins = 0;
    player.event_win_streak = 0;
    player.best_points = 0;
    byId.set(player.user_id, player);
  });

  const totals = new Map(players.map(p => [p.user_id, 0]));
  const missedFights = new Map(players.map(p => [p.user_id, 0]));
  let winRuns = new Map();
  const deadHeats = [];
  const race = [];
  const [first, second] = players;
  let turningPoint = 0;
  let solo = null;
  let records = [];
  let recordScore = 0;
  for (const card of cards) {
    const { event, results } = card;
    const board = buildLeaderboardFromResults(results, userCache);
    const high = board[0].total_points;
    const nextRuns = new Map();
    const entrants = new Set(board.map(row => row.user_id));
    const fightCount = new Set(results.filter(row => row.fight_id != null).map(row => String(row.fight_id))).size;
    for (const player of players) {
      const id = player.user_id;
      if (!entrants.has(id)) missedFights.set(id, missedFights.get(id) + fightCount);
    }
    for (const row of board) {
      const player = byId.get(row.user_id);
      const score = row.total_points;
      totals.set(row.user_id, totals.get(row.user_id) + score);
      player.best_points = Math.max(player.best_points, score);
      if (score !== high) continue;
      player.event_wins++;
      const run = (winRuns.get(row.user_id) || 0) + 1;
      nextRuns.set(row.user_id, run);
      player.event_win_streak = Math.max(player.event_win_streak, run);
      if (score <= 0 || score < recordScore) continue;
      if (score > recordScore) {
        records = [];
        recordScore = score;
      }
      records.push({
        event, user_id: row.user_id, points: score,
        correct: row.correct_predictions, pix: row.total_predictions,
      });
    }
    winRuns = nextRuns;
    if (winRuns.size > 1) deadHeats.push({ event, points: high, winners: [...winRuns.keys()] });
    solo = findSoloCall(card, solo);
    if (second) {
      const leader = totals.get(first.user_id);
      const challenger = totals.get(second.user_id);
      race.push({ event, leader, challenger });
      if (players.slice(1).some(p => totals.get(p.user_id) >= leader)) turningPoint = race.length;
    }
  }
  return {
    year, players, records, solo, race,
    awards: {
      ...buildSeasonAwards(cards, players, championships.seasons.get(year - 1)),
      dead_heats: deadHeats,
    },
    projections: projectFullSeason(players, missedFights),
    event_count: cards.length,
    total_pix: players.reduce((sum, player) => sum + player.total_predictions, 0),
    turning_point: turningPoint < race.length ? turningPoint : null,
  };
}

module.exports = { CLOSED_SEASONS, closedSeasons, buildChampionships, withSeasonTitles, buildSeasonRecap };
