const STANDARD_WEIGHT_LIMITS = {
  flyweight: 125,
  bantamweight: 135,
  featherweight: 145,
  lightweight: 155,
  welterweight: 170,
  middleweight: 185,
  lightheavyweight: 205,
  heavyweight: 265,
  womensatomweight: 105,
  womensstrawweight: 115,
  womensflyweight: 125,
  womensbantamweight: 135,
  womensfeatherweight: 145,
};

function normalizeWeightclass(value) {
  return (value || '').toString().toLowerCase().replace(/[^a-z]/g, '');
}

function buildWeightclassMap(weightclasses = []) {
  const weightclassMap = new Map();

  weightclasses.forEach((weightclass) => {
    const normalizedKey = normalizeWeightclass(weightclass?.official_weightclass);
    if (!normalizedKey) {
      return;
    }

    weightclassMap.set(normalizedKey, {
      gay_weightclass: weightclass.gay_weightclass,
      official_weightclass: weightclass.official_weightclass,
      weight_lbs: weightclass.weight_lbs || STANDARD_WEIGHT_LIMITS[normalizedKey] || null,
    });
  });

  return weightclassMap;
}

function normalizeCardTier(cardTier) {
  if (cardTier === 'Prelims1') {
    return 'Prelims';
  }

  if (cardTier === 'Prelims2') {
    return 'Early Prelims';
  }

  return cardTier;
}

function resolveWeightclass(weightclassMap, rawWeightclass, rawWeightLbs) {
  const mapped = weightclassMap?.get(normalizeWeightclass(rawWeightclass));

  if (!mapped || typeof mapped !== 'object') {
    return {
      weightclass: rawWeightclass,
      weightclass_official: rawWeightclass,
      weightclass_lbs: rawWeightLbs || null,
    };
  }

  return {
    weightclass: mapped.gay_weightclass || mapped.official_weightclass || rawWeightclass,
    weightclass_official: mapped.official_weightclass || rawWeightclass,
    weightclass_lbs: mapped.weight_lbs || rawWeightLbs || null,
  };
}

function formatRecord(fighter) {
  const wins = fighter?.Record_Wins ?? 0;
  const losses = fighter?.Record_Losses ?? 0;
  const draws = Number(fighter?.Record_Draws) > 0 ? `-${fighter.Record_Draws}` : '';
  const noContests = Number(fighter?.Record_NoContests) > 0 ? ` (${fighter.Record_NoContests}NC)` : '';
  return `${wins}-${losses}${draws}${noContests}`;
}

function formatOdds(odds) {
  if (odds === null || odds === undefined) {
    return null;
  }

  const oddsNumber = Number.parseInt(odds, 10);
  return oddsNumber > 0 ? `+${odds}` : odds;
}

function transformFighterData(fighter) {
  return {
    id: fighter?.FighterId,
    name: `${fighter?.FirstName || ''} ${fighter?.LastName || ''}`.trim(),
    firstName: fighter?.FirstName,
    lastName: fighter?.LastName,
    nickname: fighter?.Nickname || null,
    record: formatRecord(fighter),
    stance: fighter?.Stance || 'N/A',
    style: fighter?.Style || fighter?.style || 'N/A',
    image: fighter?.ImageURL,
    rank: fighter?.Rank !== undefined && fighter?.Rank !== null ? fighter.Rank : null,
    odds: formatOdds(fighter?.odds),
    country: fighter?.FightingOutOf_Country || fighter?.Born_Country || 'N/A',
    fightingOutOfCity: fighter?.FightingOutOf_City || null,
    fightingOutOfState: fighter?.FightingOutOf_State || null,
    fightingOutOfCountry: fighter?.FightingOutOf_Country || null,
    bornCity: fighter?.Born_City || null,
    bornState: fighter?.Born_State || null,
    bornCountry: fighter?.Born_Country || null,
    age: fighter?.Age !== undefined ? fighter.Age : null,
    weight: fighter?.Weight_lbs || null,
    height: fighter?.Height_in || null,
    reach: fighter?.Reach_in || null,
    streak: fighter?.Streak,
    koTkoWins: fighter?.KO_TKO_Wins ?? null,
    koTkoLosses: fighter?.KO_TKO_Losses ?? null,
    submissionWins: fighter?.Submission_Wins ?? null,
    submissionLosses: fighter?.Submission_Losses ?? null,
    decisionWins: fighter?.Decision_Wins ?? null,
    decisionLosses: fighter?.Decision_Losses ?? null,
    sigStrLandedPerMin: fighter?.SigStrLandedPerMin ?? null,
    sigStrAbsorbedPerMin: fighter?.SigStrAbsorbedPerMin ?? null,
    sigStrikeAccuracyPct: fighter?.SigStrikeAccuracyPct ?? null,
    sigStrikeDefensePct: fighter?.SigStrikeDefensePct ?? null,
    takedownAvgPer15: fighter?.TakedownAvgPer15 ?? null,
    takedownAccuracyPct: fighter?.TakedownAccuracyPct ?? null,
    takedownDefensePct: fighter?.TakedownDefensePct ?? null,
    submissionAvgPer15: fighter?.SubmissionAvgPer15 ?? null,
    knockdownAvgPer15: fighter?.KnockdownAvgPer15 ?? null,
    averageFightTimeSeconds: fighter?.AverageFightTimeSeconds ?? null,
    recentForm: fighter?.RecentForm || null,
    lastFightDate: fighter?.LastFightDate || null,
  };
}

function buildFightStructureData(fighter) {
  const roundsValue = Number(fighter?.PossibleRounds);
  const titleFightName = typeof fighter?.TitleFightName === 'string'
    ? fighter.TitleFightName.trim()
    : '';
  const refereeName = [fighter?.Referee_FirstName, fighter?.Referee_LastName]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');

  return {
    scheduled_rounds: Number.isFinite(roundsValue) ? roundsValue : null,
    is_title_fight: fighter?.IsTitleFight === true || fighter?.IsTitleFight === 'true',
    title_fight_name: titleFightName || null,
    referee: refereeName || null,
  };
}

function resolveFightResult(result) {
  if (result && typeof result === 'object') {
    const winner = Object.prototype.hasOwnProperty.call(result, 'winner')
      ? result.winner
      : result.fighter_id;

    const isCompleted = result.is_completed ?? Boolean(winner);
    const resultType = result.result_type
      || (isCompleted && winner !== null && winner !== undefined ? 'winner' : null);

    return {
      winner: winner ?? null,
      is_completed: isCompleted,
      result_type: resultType,
    };
  }

  return {
    winner: result ?? null,
    is_completed: Boolean(result),
    result_type: result ? 'winner' : null,
  };
}

function buildFightResponse({
  fightId,
  eventId,
  eventDate = null,
  redFighter,
  blueFighter,
  result = null,
  weightclassMap = new Map(),
  overrides = {},
}) {
  const red = transformFighterData(redFighter);
  const blue = transformFighterData(blueFighter);
  const resolvedResult = resolveFightResult(result);
  const hasWinnerResult = resolvedResult.is_completed && resolvedResult.result_type === 'winner';
  const weightclass = resolveWeightclass(
    weightclassMap,
    redFighter?.FighterWeightClass,
    redFighter?.Weight_lbs
  );
  const fightStatus = redFighter?.FightStatus || blueFighter?.FightStatus || 'Scheduled';

  const response = {
    id: fightId,
    event_id: eventId,
    fighter1_id: red.id,
    fighter1_name: red.name,
    fighter1_firstName: red.firstName,
    fighter1_lastName: red.lastName,
    fighter1_nickname: red.nickname,
    fighter1_record: red.record,
    fighter1_height: red.height,
    fighter1_weight: red.weight,
    fighter1_reach: red.reach,
    fighter1_stance: red.stance,
    fighter1_style: red.style,
    fighter1_image: red.image,
    fighter1_country: red.country,
    fighter1_fighting_out_of_city: red.fightingOutOfCity,
    fighter1_fighting_out_of_state: red.fightingOutOfState,
    fighter1_fighting_out_of_country: red.fightingOutOfCountry,
    fighter1_born_city: red.bornCity,
    fighter1_born_state: red.bornState,
    fighter1_born_country: red.bornCountry,
    fighter1_age: red.age,
    fighter1_rank: red.rank,
    fighter1_odds: red.odds,
    fighter1_streak: red.streak,
    fighter1_ko_tko_wins: red.koTkoWins,
    fighter1_ko_tko_losses: red.koTkoLosses,
    fighter1_submission_wins: red.submissionWins,
    fighter1_submission_losses: red.submissionLosses,
    fighter1_decision_wins: red.decisionWins,
    fighter1_decision_losses: red.decisionLosses,
    fighter1_sig_str_landed_per_min: red.sigStrLandedPerMin,
    fighter1_sig_str_absorbed_per_min: red.sigStrAbsorbedPerMin,
    fighter1_sig_strike_accuracy_pct: red.sigStrikeAccuracyPct,
    fighter1_sig_strike_defense_pct: red.sigStrikeDefensePct,
    fighter1_takedown_avg_per_15: red.takedownAvgPer15,
    fighter1_takedown_accuracy_pct: red.takedownAccuracyPct,
    fighter1_takedown_defense_pct: red.takedownDefensePct,
    fighter1_submission_avg_per_15: red.submissionAvgPer15,
    fighter1_knockdown_avg_per_15: red.knockdownAvgPer15,
    fighter1_average_fight_time_seconds: red.averageFightTimeSeconds,
    fighter1_recent_form: red.recentForm,
    fighter1_last_fight_date: red.lastFightDate,
    fighter2_id: blue.id,
    fighter2_name: blue.name,
    fighter2_firstName: blue.firstName,
    fighter2_lastName: blue.lastName,
    fighter2_nickname: blue.nickname,
    fighter2_record: blue.record,
    fighter2_height: blue.height,
    fighter2_weight: blue.weight,
    fighter2_reach: blue.reach,
    fighter2_stance: blue.stance,
    fighter2_style: blue.style,
    fighter2_image: blue.image,
    fighter2_country: blue.country,
    fighter2_fighting_out_of_city: blue.fightingOutOfCity,
    fighter2_fighting_out_of_state: blue.fightingOutOfState,
    fighter2_fighting_out_of_country: blue.fightingOutOfCountry,
    fighter2_born_city: blue.bornCity,
    fighter2_born_state: blue.bornState,
    fighter2_born_country: blue.bornCountry,
    fighter2_age: blue.age,
    fighter2_rank: blue.rank,
    fighter2_odds: blue.odds,
    fighter2_streak: blue.streak,
    fighter2_ko_tko_wins: blue.koTkoWins,
    fighter2_ko_tko_losses: blue.koTkoLosses,
    fighter2_submission_wins: blue.submissionWins,
    fighter2_submission_losses: blue.submissionLosses,
    fighter2_decision_wins: blue.decisionWins,
    fighter2_decision_losses: blue.decisionLosses,
    fighter2_sig_str_landed_per_min: blue.sigStrLandedPerMin,
    fighter2_sig_str_absorbed_per_min: blue.sigStrAbsorbedPerMin,
    fighter2_sig_strike_accuracy_pct: blue.sigStrikeAccuracyPct,
    fighter2_sig_strike_defense_pct: blue.sigStrikeDefensePct,
    fighter2_takedown_avg_per_15: blue.takedownAvgPer15,
    fighter2_takedown_accuracy_pct: blue.takedownAccuracyPct,
    fighter2_takedown_defense_pct: blue.takedownDefensePct,
    fighter2_submission_avg_per_15: blue.submissionAvgPer15,
    fighter2_knockdown_avg_per_15: blue.knockdownAvgPer15,
    fighter2_average_fight_time_seconds: blue.averageFightTimeSeconds,
    fighter2_recent_form: blue.recentForm,
    fighter2_last_fight_date: blue.lastFightDate,
    winner: resolvedResult.winner,
    is_completed: resolvedResult.is_completed,
    result_type: resolvedResult.result_type,
    finish_method: hasWinnerResult ? result?.finish_method ?? null : null,
    finish_round: hasWinnerResult ? result?.finish_round ?? null : null,
    is_canceled: redFighter?.FightStatus === 'Canceled' || blueFighter?.FightStatus === 'Canceled',
    fight_status: fightStatus,
    card_tier: normalizeCardTier(redFighter?.CardSegment),
    ...weightclass,
    bout_order: redFighter?.FightOrder,
    ...buildFightStructureData(redFighter),
  };

  if (eventDate !== null && eventDate !== undefined) {
    response.event_date = eventDate;
  }

  return {
    ...response,
    ...overrides,
  };
}

module.exports = {
  buildFightResponse,
  buildFightStructureData,
  buildWeightclassMap,
  normalizeCardTier,
  normalizeWeightclass,
  resolveWeightclass,
  transformFighterData,
};
