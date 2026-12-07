function normalizeId(value) {
  return value === null || value === undefined ? null : String(value);
}

function normalizeNumber(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function compareStandings(a, b) {
  return (
    normalizeNumber(b.total_points) - normalizeNumber(a.total_points) ||
    normalizeNumber(b.correct_predictions) - normalizeNumber(a.correct_predictions) ||
    normalizeNumber(b.accuracy) - normalizeNumber(a.accuracy) ||
    String(a.username || '').localeCompare(String(b.username || ''))
  );
}

function buildUserLookups(users = []) {
  return {
    byId: new Map(users.map((user) => [normalizeId(user.user_id), user])),
    byUsername: new Map(
      users
        .filter((user) => user?.username)
        .map((user) => [String(user.username), user])
    ),
  };
}

function resolveUser(record, lookups) {
  const userId = normalizeId(record?.user_id);
  if (userId && lookups.byId.has(userId)) return lookups.byId.get(userId);
  if (record?.username && lookups.byUsername.has(String(record.username))) {
    return lookups.byUsername.get(String(record.username));
  }
  return null;
}

function formatFighterName(row) {
  return [row?.FirstName, row?.LastName].filter(Boolean).join(' ').trim() || 'Unknown fighter';
}

function buildFightLookup(fightRows = []) {
  const fights = new Map();

  fightRows.forEach((row) => {
    const fightId = normalizeId(row?.FightId ?? row?.fight_id);
    if (!fightId) return;
    const fight = fights.get(fightId) || {
      fight_id: fightId,
      fight_order: normalizeNumber(row?.FightOrder ?? row?.bout_order, Number.MAX_SAFE_INTEGER),
      card_segment: row?.CardSegment ?? row?.card_segment ?? '',
      fighters: new Map(),
      corners: {},
    };
    const fighterId = normalizeId(row?.FighterId ?? row?.fighter_id);
    if (fighterId) {
      fight.fighters.set(fighterId, formatFighterName(row));
      const corner = String(row?.Corner ?? row?.corner ?? '').trim().toLowerCase();
      if (corner === 'red' || corner === 'blue') fight.corners[corner] = fighterId;
    }
    fights.set(fightId, fight);
  });

  return fights;
}

function getOpponentName(fight, fighterId) {
  const selectedId = normalizeId(fighterId);
  for (const [candidateId, fighterName] of fight?.fighters || []) {
    if (candidateId !== selectedId) return fighterName;
  }
  return 'their opponent';
}

function joinNames(recipients = []) {
  const names = recipients.map((recipient) => recipient.username).filter(Boolean);
  if (names.length === 0) return 'Nobody';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]}, ${names[1]} +${names.length - 2}`;
}

function buildFightReplay({ fights, fightResults, humanLeaderboard, humanResultRows, toRecipient }) {
  if (humanLeaderboard.length === 0 || humanResultRows.length === 0) return null;

  const outcomes = new Map();
  fightResults.forEach((result) => {
    if (!result?.is_completed) return;
    const fightId = normalizeId(result.fight_id);
    const winnerId = normalizeId(result.fighter_id);
    const type = result.result_type || (winnerId ? 'winner' : null);
    if (fightId && (type === 'draw' || type === 'no_contest' || (type === 'winner' && winnerId))) {
      outcomes.set(fightId, { type, winnerId: type === 'winner' ? winnerId : null });
    }
  });
  const orderedFights = [...fights.values()]
    .filter((fight) => outcomes.has(fight.fight_id) && Number.isSafeInteger(fight.fight_order)
      && fight.fight_order >= 0 && fight.fight_order < Number.MAX_SAFE_INTEGER)
    .sort((a, b) => b.fight_order - a.fight_order || a.fight_id.localeCompare(b.fight_id, undefined, { numeric: true }));
  if (orderedFights.length === 0) return null;

  const players = humanLeaderboard.map((entry) => {
    const { user_id, username, avatar_config } = toRecipient(entry.user_id);
    return { user_id, username, avatar_config };
  }).sort((a, b) => a.username.localeCompare(b.username));
  const statsByUser = new Map(players.map((player) => [player.user_id, {
    user_id: player.user_id,
    username: player.username,
    total_points: 0,
    correct_predictions: 0,
    total_predictions: 0,
    accuracy: 0,
  }]));
  const resultsByFight = new Map();
  humanResultRows.forEach((result) => {
    if (!statsByUser.has(result.user_id)) return;
    const rows = resultsByFight.get(result.fight_id) || [];
    rows.push(result);
    resultsByFight.set(result.fight_id, rows);
  });

  let previousRanks = new Map();
  const frames = orderedFights.map((fight) => {
    const pointsByUser = new Map();
    for (const result of resultsByFight.get(fight.fight_id) || []) {
      const stats = statsByUser.get(result.user_id);
      stats.total_points += result.points;
      stats.total_predictions += 1;
      stats.correct_predictions += Number(result.predicted_correctly);
      stats.accuracy = ((stats.correct_predictions / stats.total_predictions) * 100).toFixed(2);
      pointsByUser.set(result.user_id, (pointsByUser.get(result.user_id) || 0) + result.points);
    }

    const standings = [...statsByUser.values()].sort(compareStandings).map((stats, index) => ({
      user_id: stats.user_id,
      rank: index + 1,
      total_points: stats.total_points,
      fight_points: pointsByUser.get(stats.user_id) || 0,
      rank_change: (previousRanks.get(stats.user_id) ?? index + 1) - (index + 1),
    }));
    previousRanks = new Map(standings.map((entry) => [entry.user_id, entry.rank]));

    const { type, winnerId } = outcomes.get(fight.fight_id);
    const redId = fight.corners.red;
    const blueId = fight.corners.blue;
    const winnerCorner = winnerId && (winnerId === redId ? 'red' : winnerId === blueId ? 'blue' : null);
    return {
      fight_id: fight.fight_id,
      red_fighter: fight.fighters.get(redId) || null,
      blue_fighter: fight.fighters.get(blueId) || null,
      result_type: type,
      winner_corner: winnerCorner,
      winner_name: fight.fighters.get(winnerId) || null,
      standings,
    };
  });

  // Archives with incomplete scoring or missing bout order cannot reconstruct the final standings.
  const finalStandings = frames.at(-1).standings;
  if (humanLeaderboard.some((entry, index) => {
    const userId = normalizeId(entry.user_id);
    const stats = statsByUser.get(userId);
    return finalStandings[index].user_id !== userId
      || stats.total_points !== normalizeNumber(entry.total_points)
      || (entry.total_predictions != null && stats.total_predictions !== normalizeNumber(entry.total_predictions))
      || (entry.correct_predictions != null && stats.correct_predictions !== normalizeNumber(entry.correct_predictions));
  })) return null;

  return { players, fights: frames };
}

function buildEventRecap({
  event = {},
  leaderboard = [],
  predictions = [],
  predictionResults = [],
  fightRows = [],
  fightResults = [],
  users = [],
} = {}) {
  const userLookups = buildUserLookups(users);
  const humanLeaderboard = leaderboard
    .filter((entry) => {
      const user = resolveUser(entry, userLookups);
      return entry?.is_bot !== true && user?.is_bot !== true;
    })
    .sort(compareStandings);
  const leaderboardByUserId = new Map(
    humanLeaderboard.map((entry) => [normalizeId(entry.user_id), entry])
  );

  const toRecipient = (userId) => {
    const normalizedUserId = normalizeId(userId);
    const leaderboardEntry = leaderboardByUserId.get(normalizedUserId);
    const user = userLookups.byId.get(normalizedUserId);
    if (!leaderboardEntry && !user) return null;
    return {
      user_id: normalizedUserId,
      username: leaderboardEntry?.username || user?.username || 'Unknown',
      avatar_config: leaderboardEntry?.avatar_config || user?.avatar_config || null,
      playercard: leaderboardEntry?.playercard || user?.playercards || null,
    };
  };
  const recipientsFor = (userIds) => [...new Set(userIds.map(normalizeId).filter(Boolean))]
    .map(toRecipient)
    .filter(Boolean);

  const podium = humanLeaderboard.slice(0, 3).map((entry, index) => ({
    place: index + 1,
    ...toRecipient(entry.user_id),
    total_points: normalizeNumber(entry.total_points),
    correct_predictions: normalizeNumber(entry.correct_predictions),
    total_predictions: normalizeNumber(entry.total_predictions),
  }));
  const topPoints = podium[0]?.total_points ?? null;
  const winners = topPoints === null
    ? []
    : recipientsFor(
        humanLeaderboard
          .filter((entry) => normalizeNumber(entry.total_points) === topPoints)
          .map((entry) => entry.user_id)
      );

  const fights = buildFightLookup(fightRows);
  const completedWinnerByFightId = new Map(
    fightResults
      .filter((result) => result?.is_completed && result?.fighter_id !== null && result?.fighter_id !== undefined)
      .map((result) => [normalizeId(result.fight_id), normalizeId(result.fighter_id)])
  );
  const completedFights = [...fights.values()]
    .filter((fight) => completedWinnerByFightId.has(fight.fight_id))
    .sort((a, b) => b.fight_order - a.fight_order || normalizeNumber(a.fight_id) - normalizeNumber(b.fight_id));

  const humanPredictions = predictions.flatMap((prediction) => {
    const user = resolveUser(prediction, userLookups);
    const fightId = normalizeId(prediction?.fight_id);
    const fighterId = normalizeId(prediction?.fighter_id);
    const winnerId = completedWinnerByFightId.get(fightId);
    if (!user || user.is_bot || !fightId || !fighterId || !winnerId || !fights.has(fightId)) return [];
    const fight = fights.get(fightId);
    return [{
      ...prediction,
      user_id: normalizeId(user.user_id),
      username: user.username,
      fight_id: fightId,
      fighter_id: fighterId,
      winner_id: winnerId,
      is_correct: fighterId === winnerId,
      betting_odds: Number.isFinite(Number(prediction.betting_odds)) ? Number(prediction.betting_odds) : null,
      fighter_name: fight.fighters.get(fighterId) || 'Unknown fighter',
      opponent_name: getOpponentName(fight, fighterId),
    }];
  });

  const humanResultRows = predictionResults.flatMap((result) => {
    const user = resolveUser(result, userLookups);
    if (!user || user.is_bot) return [];
    return [{
      ...result,
      user_id: normalizeId(user.user_id),
      fight_id: normalizeId(result.fight_id),
      predicted_correctly: Boolean(result.predicted_correctly),
      points: normalizeNumber(result.points),
    }];
  });
  const resultByUserFight = new Map(
    humanResultRows.map((result) => [`${result.user_id}:${result.fight_id}`, result])
  );

  const awardList = [];
  const addAward = (award) => {
    if (award) awardList.push(award);
  };

  const upsetPick = humanPredictions
    .filter((prediction) => prediction.is_correct && prediction.betting_odds > 0)
    .sort((a, b) => b.betting_odds - a.betting_odds || a.fight_id.localeCompare(b.fight_id))[0];
  if (upsetPick) {
    const upsetRecipients = recipientsFor(
      humanPredictions
        .filter((prediction) => (
          prediction.fight_id === upsetPick.fight_id &&
          prediction.fighter_id === upsetPick.fighter_id &&
          prediction.betting_odds === upsetPick.betting_odds
        ))
        .map((prediction) => prediction.user_id)
    );
    addAward({
      id: 'biggest_upset',
      title: 'Upset Call',
      headline: `${joinNames(upsetRecipients)} called ${upsetPick.fighter_name}`,
      value: `+${upsetPick.betting_odds}`,
      detail: `The biggest underdog pix that hit, over ${upsetPick.opponent_name}.`,
      recipients: upsetRecipients,
      fight_id: upsetPick.fight_id,
    });
  }

  const predictionsByFight = new Map();
  humanPredictions.forEach((prediction) => {
    if (!predictionsByFight.has(prediction.fight_id)) predictionsByFight.set(prediction.fight_id, []);
    predictionsByFight.get(prediction.fight_id).push(prediction);
  });
  const contrarianCandidates = [];
  const badBeatCandidates = [];
  predictionsByFight.forEach((fightPredictions, fightId) => {
    const totalPicks = fightPredictions.length;
    if (totalPicks < 2) return;
    const winnerId = completedWinnerByFightId.get(fightId);
    const winnerPicks = fightPredictions.filter((prediction) => prediction.fighter_id === winnerId);
    if (winnerPicks.length > 0 && winnerPicks.length < totalPicks) {
      contrarianCandidates.push({
        picks: winnerPicks,
        share: winnerPicks.length / totalPicks,
        totalPicks,
        bestOdds: Math.max(...winnerPicks.map((prediction) => prediction.betting_odds ?? Number.NEGATIVE_INFINITY)),
      });
    }

    const losingGroups = new Map();
    fightPredictions.filter((prediction) => !prediction.is_correct).forEach((prediction) => {
      if (!losingGroups.has(prediction.fighter_id)) losingGroups.set(prediction.fighter_id, []);
      losingGroups.get(prediction.fighter_id).push(prediction);
    });
    losingGroups.forEach((picks) => {
      badBeatCandidates.push({ picks, share: picks.length / totalPicks, totalPicks });
    });
  });

  const contrarian = contrarianCandidates.sort((a, b) => (
    a.share - b.share || b.bestOdds - a.bestOdds || b.totalPicks - a.totalPicks
  ))[0];
  if (contrarian) {
    const pick = contrarian.picks[0];
    const contrarianRecipients = recipientsFor(contrarian.picks.map((prediction) => prediction.user_id));
    addAward({
      id: 'contrarian_call',
      title: 'Against the Room',
      headline: `${joinNames(contrarianRecipients)} backed ${pick.fighter_name}`,
      value: `${Math.round(contrarian.share * 100)}% of pix`,
      detail: `${contrarian.picks.length} of ${contrarian.totalPicks} friends got this one right.`,
      recipients: contrarianRecipients,
      fight_id: pick.fight_id,
    });
  }

  const badBeat = badBeatCandidates.sort((a, b) => (
    b.picks.length - a.picks.length || b.share - a.share
  ))[0];
  if (badBeat) {
    const pick = badBeat.picks[0];
    const badBeatRecipients = recipientsFor(badBeat.picks.map((prediction) => prediction.user_id));
    addAward({
      id: 'group_bad_beat',
      title: 'Group Bad Beat',
      headline: `${joinNames(badBeatRecipients)} backed ${pick.fighter_name}`,
      value: `${badBeat.picks.length} burned`,
      detail: `${Math.round(badBeat.share * 100)}% of the room was on the losing side.`,
      recipients: badBeatRecipients,
      fight_id: pick.fight_id,
    });
  }

  let longestStreak = 0;
  const streakByUserId = new Map();
  humanLeaderboard.forEach((entry) => {
    const userId = normalizeId(entry.user_id);
    let current = 0;
    let longest = 0;
    completedFights.forEach((fight) => {
      const result = resultByUserFight.get(`${userId}:${fight.fight_id}`);
      if (result?.predicted_correctly) {
        current += 1;
        longest = Math.max(longest, current);
      } else {
        current = 0;
      }
    });
    streakByUserId.set(userId, longest);
    longestStreak = Math.max(longestStreak, longest);
  });
  if (longestStreak >= 2) {
    const hotHandRecipients = recipientsFor(
      [...streakByUserId.entries()]
        .filter(([, streak]) => streak === longestStreak)
        .map(([userId]) => userId)
    );
    addAward({
      id: 'hot_hand',
      title: 'Hot Hand',
      headline: `${joinNames(hotHandRecipients)} ran hot`,
      value: `${longestStreak} straight`,
      detail: 'The longest run of correct pix on the card.',
      recipients: hotHandRecipients,
    });
  }

  const mainCardFightIds = completedFights
    .filter((fight) => String(fight.card_segment).trim().toLowerCase() === 'main')
    .map((fight) => fight.fight_id);
  if (mainCardFightIds.length > 0) {
    const perfectMainCardUserIds = humanLeaderboard
      .map((entry) => normalizeId(entry.user_id))
      .filter((userId) => mainCardFightIds.every((fightId) => (
        resultByUserFight.get(`${userId}:${fightId}`)?.predicted_correctly === true
      )));
    if (perfectMainCardUserIds.length > 0) {
      const perfectRecipients = recipientsFor(perfectMainCardUserIds);
      addAward({
        id: 'perfect_main_card',
        title: 'Perfect Main Card',
        headline: `${joinNames(perfectRecipients)} swept the main card`,
        value: `${mainCardFightIds.length}/${mainCardFightIds.length}`,
        detail: 'Every main-card winner called correctly.',
        recipients: perfectRecipients,
      });
    }
  }

  if (completedFights.length >= 2) {
    const perfectCardUserIds = humanLeaderboard
      .map((entry) => normalizeId(entry.user_id))
      .filter((userId) => completedFights.every((fight) => (
        resultByUserFight.get(`${userId}:${fight.fight_id}`)?.predicted_correctly === true
      )));
    if (perfectCardUserIds.length > 0) {
      const perfectRecipients = recipientsFor(perfectCardUserIds);
      addAward({
        id: 'perfect_card',
        title: 'Clean Sweep',
        headline: `${joinNames(perfectRecipients)} got every winner right`,
        value: `${completedFights.length}/${completedFights.length}`,
        detail: 'Every completed fight on the card called correctly.',
        recipients: perfectRecipients,
      });
    }
  }

  const underdogWinsByUserId = new Map();
  humanPredictions
    .filter((prediction) => prediction.is_correct && prediction.betting_odds > 0)
    .forEach((prediction) => {
      underdogWinsByUserId.set(
        prediction.user_id,
        (underdogWinsByUserId.get(prediction.user_id) || 0) + 1
      );
    });
  const mostUnderdogs = Math.max(0, ...underdogWinsByUserId.values());
  if (mostUnderdogs >= 2) {
    const underdogRecipients = recipientsFor(
      [...underdogWinsByUserId.entries()]
        .filter(([, count]) => count === mostUnderdogs)
        .map(([userId]) => userId)
    );
    addAward({
      id: 'underdog_hunter',
      title: 'Underdog Hunter',
      headline: `${joinNames(underdogRecipients)} found the live dogs`,
      value: `${mostUnderdogs} hits`,
      detail: 'The most correct pix on fighters with positive odds.',
      recipients: underdogRecipients,
    });
  }

  if (completedFights.length >= 3) {
    const lateFightIds = completedFights.slice(Math.floor(completedFights.length / 2))
      .map((fight) => fight.fight_id);
    const latePointsByUserId = humanLeaderboard.map((entry) => {
      const userId = normalizeId(entry.user_id);
      return {
        userId,
        points: lateFightIds.reduce((total, fightId) => (
          total + (resultByUserFight.get(`${userId}:${fightId}`)?.points || 0)
        ), 0),
      };
    });
    const topLatePoints = Math.max(0, ...latePointsByUserId.map((entry) => entry.points));
    if (topLatePoints > 0) {
      const surgeRecipients = recipientsFor(
        latePointsByUserId
          .filter((entry) => entry.points === topLatePoints)
          .map((entry) => entry.userId)
      );
      addAward({
        id: 'second_half_surge',
        title: 'Strong Finish',
        headline: `${joinNames(surgeRecipients)} owned the second half`,
        value: `${topLatePoints} pts`,
        detail: `Most fight points across the final ${lateFightIds.length} bouts.`,
        recipients: surgeRecipients,
      });
    }
  }

  if (humanLeaderboard.length >= 2) {
    const margin = normalizeNumber(humanLeaderboard[0].total_points)
      - normalizeNumber(humanLeaderboard[1].total_points);
    addAward({
      id: 'winning_margin',
      title: margin === 0 ? 'Dead Heat' : 'Winning Margin',
      headline: margin === 0
        ? `${joinNames(winners)} finished level`
        : `${joinNames(winners)} topped the field`,
      value: margin === 0 ? 'Tied' : `${margin} ${margin === 1 ? 'pt' : 'pts'}`,
      detail: margin === 0
        ? 'The event ended with a tie for first place.'
        : 'The gap between first and second on the final leaderboard.',
      recipients: winners,
    });
  }

  const fightReplay = event.is_completed
    ? buildFightReplay({ fights, fightResults, humanLeaderboard, humanResultRows, toRecipient })
    : null;
  const finalFrame = fightReplay?.fights.at(-1);
  if (finalFrame && humanLeaderboard.length > 1) {
    const biggestMove = Math.max(...finalFrame.standings.map((entry) => entry.rank_change));
    if (biggestMove > 0) {
      const leapRecipients = recipientsFor(
        finalFrame.standings.filter((entry) => entry.rank_change === biggestMove).map((entry) => entry.user_id)
      );
      addAward({
        id: 'final_fight_leap',
        title: 'Final-Fight Leap',
        headline: `${joinNames(leapRecipients)} made the late move`,
        value: `+${biggestMove} ${biggestMove === 1 ? 'place' : 'places'}`,
        detail: 'Leaderboard movement after the final result.',
        recipients: leapRecipients,
        fight_id: finalFrame.fight_id,
      });
    }
  }

  const winnerNames = joinNames(winners);
  const shareLines = [
    `Fight Pix — ${event.name || 'Event'} Recap`,
    ...(winners.length > 0 ? [`Winner${winners.length > 1 ? 's' : ''}: ${winnerNames} — ${topPoints} pts`] : []),
    ...podium.map((entry) => `${entry.place}. ${entry.username} — ${entry.total_points} pts`),
    ...awardList.slice(0, 4).map((award) => `${award.title}: ${award.headline} (${award.value})`),
  ];

  return {
    status: event.is_completed ? 'complete' : 'pending',
    event: {
      id: event.id ?? null,
      name: event.name || 'Fight Pix Event',
      date: event.date || null,
      image_url: event.image_url || null,
    },
    participant_count: humanLeaderboard.length,
    completed_fight_count: completedFights.length,
    winners,
    podium,
    awards: awardList,
    fight_replay: fightReplay,
    share_text: shareLines.join('\n'),
  };
}

module.exports = {
  buildEventRecap,
  compareStandings,
  joinNames,
};
