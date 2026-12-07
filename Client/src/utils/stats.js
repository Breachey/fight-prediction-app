export function statsNumber(value) {
  if (value == null || (typeof value === 'string' && !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const signedFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, signDisplay: 'exceptZero' });

export function formatStat(value, missing = '—') {
  const number = statsNumber(value);
  return number === null ? missing : numberFormatter.format(number);
}

export function formatSignedStat(value) {
  const number = statsNumber(value);
  return number === null ? '—' : signedFormatter.format(number);
}

export function formatStatsDate(value, includeYear = true) {
  if (!value) return '';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(includeYear && { year: 'numeric' }),
    ...(dateOnly && { timeZone: 'UTC' }),
  });
}

export function normalizeStatsPeriod(period, fallback) {
  const value = String(period ?? '').trim().toLowerCase();
  if (['all-time', 'alltime', 'all'].includes(value)) return 'all-time';
  if (/^(20\d{2}|2100)$/.test(value)) return value;
  return String(fallback);
}

export function sortStatsEvents(events) {
  const orderDate = (date) => statsNumber(Date.parse(date)) ?? -Infinity;
  return [...events].sort((a, b) => orderDate(a.event_date) - orderDate(b.event_date)
    || Number(a.event_id) - Number(b.event_id));
}

export function groupEventTiers(events) {
  if (!events.length) return [];
  const score = (event) => statsNumber(event.total_points) ?? 0;
  const ordered = [...events].sort((a, b) => score(b) - score(a)
    || Number(b.accuracy) - Number(a.accuracy)
    || Number(b.correct_predictions) - Number(a.correct_predictions));
  const max = score(ordered[0]);
  const min = score(ordered.at(-1));
  const tiers = new Map();
  const thresholds = [[0.88, 'S'], [0.72, 'A'], [0.56, 'B'], [0.4, 'C'], [0.22, 'D'], [0, 'F']];
  for (const event of ordered) {
    const tier = max === min
      ? (ordered.length === 1 ? 'S' : 'Tied')
      : thresholds.find(([threshold]) => (score(event) - min) / (max - min) >= threshold)[1];
    if (!tiers.has(tier)) tiers.set(tier, []);
    tiers.get(tier).push(event);
  }
  return [...tiers].map(([tier, items]) => ({ tier, events: items }));
}

export function getStatsChartSeries(points) {
  const averages = points.map((point) => statsNumber(point.average_points_all_users));
  const scores = points.map((point) => statsNumber(point.total_points) ?? 0);
  const values = [...scores, ...averages.filter((value) => value !== null)];
  const minimum = Math.min(0, ...values);
  const maximum = Math.max(1, ...values);
  const roughStep = (maximum - minimum) / 4;
  const scale = 10 ** Math.floor(Math.log10(roughStep));
  const step = Math.max(1, Math.ceil(roughStep / scale) * scale);
  const top = Math.ceil(maximum / step) * step;
  const bottom = Math.floor(minimum / step) * step;
  const ticks = Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, index) => top - step * index);

  const centerX = (index) => points.length < 2 ? 50 : 2 + (index / (points.length - 1)) * 96;
  const positionY = (value) => 5 + (top - value) / (top - bottom) * 90;
  const positions = scores.map((score, index) => ({
    x: centerX(index), y: positionY(score),
    averageY: averages[index] === null ? null : positionY(averages[index]),
  }));

  let averagePath = '';
  positions.forEach(({ x, averageY }, index) => {
    if (averageY !== null) {
      averagePath += `${positions[index - 1]?.averageY != null ? 'L' : 'M'}${x},${averageY} `;
    }
  });

  let trend = null;
  if (scores.length > 1) {
    const mid = (scores.length - 1) / 2;
    const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    const covariance = scores.reduce((sum, score, index) => sum + (index - mid) * (score - mean), 0);
    const variance = scores.reduce((sum, _, index) => sum + (index - mid) ** 2, 0);
    const delta = mid * covariance / variance;
    trend = { y1: positionY(mean - delta), y2: positionY(mean + delta) };
  }
  return { positions, averagePath, trend, ticks: ticks.map((value) => ({ value, y: positionY(value) })) };
}
