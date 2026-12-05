export function parseFighterMetric(value) {
  if (value == null || String(value).trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function parseSignedMetric(value) {
  if (value == null || String(value).trim() === '') return null;
  const parsed = Number(String(value).trim().replace(/^−/, '-'));
  return Number.isFinite(parsed) ? parsed : null;
}

function parsePhysicalMeasure(value) {
  const amount = parseFighterMetric(value);
  return amount > 0 ? amount : null;
}

function getRecordWinRate(value) {
  const match = String(value || '').trim().match(/^(\d+)\s*[-–]\s*(\d+)(?:\s*[-–]\s*(\d+))?(?:\s*\(\d+\s*NC\))?$/i);
  if (!match) return null;
  const [wins, losses, draws] = match.slice(1).map((count) => Number(count || 0));
  const total = wins + losses + draws;
  return total > 0 ? wins / total : null;
}

function getMarketImpliedProbability(value) {
  if (/^(even|evens)$/i.test(String(value || '').trim())) return 0.5;
  const odds = parseSignedMetric(value);
  if (odds === null || Math.abs(odds) < 100) return null;
  return odds < 0 ? -odds / (100 - odds) : 100 / (100 + odds);
}

export function getFighterStatAdvantages(fight) {
  const comparisons = [
    ['rank', parseFighterMetric, 'lower'],
    ['record', getRecordWinRate],
    ['odds', getMarketImpliedProbability],
    ['height', parsePhysicalMeasure],
    ['reach', parsePhysicalMeasure],
    ['streak', parseSignedMetric],
  ];

  return Object.fromEntries(comparisons.map(([key, parse, direction]) => {
    const red = parse(fight?.[`fighter1_${key}`]);
    const blue = parse(fight?.[`fighter2_${key}`]);
    if (red === null || blue === null || red === blue) return [key, null];
    const redLeads = direction === 'lower' ? red < blue : red > blue;
    return [key, redLeads ? 'fighter1' : 'fighter2'];
  }));
}

export function getComparisonWidth(value, opponentValue, minimumMax = 1) {
  const parsed = parseFighterMetric(value);
  if (parsed === null) return 0;
  const opponent = parseFighterMetric(opponentValue) ?? 0;
  const maximum = Math.max(parsed, opponent, minimumMax);
  return Math.min(100, (parsed / maximum) * 100);
}

export function getMatchupComparison(redValue, blueValue, direction = 'higher') {
  const red = parseFighterMetric(redValue);
  const blue = parseFighterMetric(blueValue);
  const comparable = red !== null && blue !== null;

  if (!comparable) {
    return {
      comparable: false,
      leader: null,
      delta: null,
      edgePosition: 50,
    };
  }

  if (red === blue) {
    return {
      comparable: true,
      leader: 'tie',
      delta: 0,
      edgePosition: 50,
    };
  }

  const maximum = Math.max(red, blue);
  const leader = direction === 'lower'
    ? (red < blue ? 'red' : 'blue')
    : (red > blue ? 'red' : 'blue');
  const delta = Math.abs(red - blue);
  const relativeEdge = maximum === 0 ? 0 : delta / maximum;
  const edgeOffset = Math.min(40, relativeEdge * 40);

  return {
    comparable: true,
    leader,
    delta,
    edgePosition: leader === 'red' ? 50 - edgeOffset : 50 + edgeOffset,
  };
}

export function getMetricScaleRatio(value, maximum) {
  const parsed = parseFighterMetric(value);
  const parsedMaximum = parseFighterMetric(maximum);
  if (parsed === null || parsedMaximum === null || parsedMaximum === 0) return null;
  return Math.min(1, parsed / parsedMaximum);
}

export function getMetricScalePosition(value, maximum, inset = 4) {
  const ratio = getMetricScaleRatio(value, maximum);
  if (ratio === null) return null;
  const safeInset = Math.max(0, Math.min(49, Number(inset) || 0));
  return safeInset + (ratio * (100 - (safeInset * 2)));
}

export function parseRecentForm(value) {
  return String(value || '')
    .split(',')
    .map((result) => result.trim().toUpperCase())
    .filter((result) => ['W', 'L', 'D', 'NC'].includes(result))
    .slice(0, 5);
}

export function formatAverageFightTime(seconds) {
  const parsed = parseFighterMetric(seconds);
  if (parsed === null) return 'N/A';
  const wholeSeconds = Math.round(parsed);
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
}

export function formatLastFightRecency(value, now = new Date()) {
  if (!value) return 'Last fight unavailable';
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return 'Last fight unavailable';
  const days = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 86400000));
  if (days < 14) return `${days}d since last fight`;
  if (days < 70) return `${Math.round(days / 7)}w since last fight`;
  if (days < 730) return `${Math.round(days / 30.4375)}mo since last fight`;
  return `${(days / 365.25).toFixed(1)}y since last fight`;
}
