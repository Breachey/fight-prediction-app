import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, ChevronDown, ChevronRight, CircleAlert } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { API_URL } from './config';
import FighterReactions from './components/FighterReactions';
import PlayerCard from './components/PlayerCard';
import StatsPointsChart from './components/StatsPointsChart';
import { cachedFetchJson } from './utils/apiCache';
import { formatSignedStat, formatStat, formatStatsDate, groupEventTiers, normalizeStatsPeriod, sortStatsEvents, statsNumber } from './utils/stats';
import { buildWorkspaceSearch } from './utils/workspaceState';
import './HighlightsPage.css';

const NO_EVENTS = [];

function eventHighlightsUrl(eventId) {
  return { pathname: '/', search: buildWorkspaceSearch(eventId, 'highlights') };
}

function posterUrl(value) {
  if (!value) return '';
  if (typeof value === 'object') return posterUrl(value.url || value.src || value.image_url);
  try {
    return new URL(String(value).trim(), API_URL || window.location.origin).href;
  } catch {
    return String(value).trim();
  }
}

function EventPoster({ value, eager = false }) {
  const src = posterUrl(value);
  const [failedSrc, setFailedSrc] = useState(null);
  return (
    <div className="stats-poster" aria-hidden="true">
      {src && src !== failedSrc
        ? <img src={src} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailedSrc(src)} />
        : <CalendarDays size={28} strokeWidth={1.5} />}
    </div>
  );
}

function StatsHeader({ username, period, currentYear }) {
  const periods = [...new Set([String(currentYear), String(currentYear - 1), period, 'all-time'])];
  return (
    <header className="stats-header">
      <div>
        <h1 className="app-page-heading">Stats</h1>
        {username && <p>{username}</p>}
      </div>
      <nav className="stats-periods" aria-label="Stats period">
        {periods.map((item) => (
          <Link key={item} to={`/stats/${item}`} aria-current={period === item ? 'page' : undefined}>
            {item === 'all-time' ? 'All time' : item}
          </Link>
        ))}
      </nav>
    </header>
  );
}

function BestEvent({ event, average }) {
  if (!event) return null;
  const points = statsNumber(event.total_points);
  const difference = average !== null && points !== null ? points - average : null;
  return (
    <section className="stats-best stats-panel" aria-labelledby="stats-best-title">
      <EventPoster value={event.event_image_url} eager />
      <div className="stats-best__body">
        <h2 id="stats-best-title" className="app-subsection-heading">Best event</h2>
        <div className="stats-best__score">{formatStat(points)} <span>pts</span></div>
        <p className="stats-best__name">{event.event_name}</p>
        <p className="stats-muted stats-best__meta">
          <span>{formatStat(event.correct_predictions)}/{formatStat(event.total_predictions)} correct</span>
          {difference !== null && <span>{difference === 0 ? 'Matched group average' : `${formatSignedStat(difference)} pts vs group`}</span>}
        </p>
        {event.event_id != null && (
          <Link className="stats-link stats-best__link" to={eventHighlightsUrl(event.event_id)}>
            Event highlights <ArrowRight size={15} aria-hidden="true" />
          </Link>
        )}
      </div>
    </section>
  );
}

function AccuracyBar({ accuracy, label, tone = 'accuracy' }) {
  const width = Math.min(100, Math.max(0, statsNumber(accuracy) ?? 0));
  return <div className={`stats-bar stats-bar--${tone}`} role="meter" aria-label={label} aria-valuenow={width} aria-valuemin={0} aria-valuemax={100}>
    <span style={{ width: `${width}%` }} />
  </div>;
}

function Scorecard({ summary, benchmarks }) {
  const pointsRank = benchmarks?.total_points;
  const accuracyBenchmark = statsNumber(benchmarks?.accuracy?.average);
  const accuracyDelta = statsNumber(benchmarks?.accuracy?.difference_from_average);
  const averagePoints = statsNumber(pointsRank?.average);
  const pointsDelta = statsNumber(pointsRank?.difference_from_average);
  const rank = statsNumber(pointsRank?.rank);
  const total = statsNumber(pointsRank?.total_users);
  const metrics = [
    ['Total points', formatStat(summary.total_points)],
    ['Points rank', rank > 0 && total > 0 ? `#${rank} of ${total}` : '—'],
    ['Events played', formatStat(summary.events_played)],
    ['Crowns', formatStat(summary.event_wins)],
    ['Avg points / event', formatStat(summary.average_points_per_event)],
    ['Longest win streak', formatStat(summary.longest_win_streak)],
  ];
  return (
    <section className="stats-scorecard stats-panel" aria-labelledby="stats-scorecard-title">
      <h2 id="stats-scorecard-title" className="app-subsection-heading">Scorecard</h2>
      <div className="stats-scorecard__accuracy">
        <div className="stats-scorecard__accuracy-line">
          <strong>{formatStat(summary.accuracy)}%</strong>
          <span>Pix accuracy</span>
        </div>
        <AccuracyBar accuracy={summary.accuracy} label="Pix accuracy" />
        <p className="stats-muted">{formatStat(summary.correct_predictions)} of {formatStat(summary.total_predictions)} correct · {formatStat(summary.incorrect_predictions)} missed</p>
        {accuracyBenchmark !== null && (
          <p className="stats-muted">
            Group avg {formatStat(accuracyBenchmark)}%
            {accuracyDelta !== null && accuracyDelta !== 0 && ` · ${formatSignedStat(accuracyDelta)} percentage points`}
          </p>
        )}
      </div>
      <dl className="stats-scorecard__grid">
        {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {averagePoints !== null && <p className="stats-scorecard__benchmark">
        Group avg {formatStat(averagePoints)} total pts
        {pointsDelta !== null && pointsDelta !== 0 && ` · ${formatSignedStat(pointsDelta)} pts`}
      </p>}
    </section>
  );
}

function PointsByEvent({ events, bestEvent, toughestEvent }) {
  const tiers = useMemo(() => groupEventTiers(events), [events]);
  const showToughest = toughestEvent && events.length > 1 && String(bestEvent?.event_id) !== String(toughestEvent.event_id);
  return (
    <section className="stats-section" aria-labelledby="stats-points-title">
      <h2 id="stats-points-title" className="app-content-heading">Points by event</h2>
      <StatsPointsChart events={events} bestEventId={bestEvent?.event_id} />
      {showToughest && (
        <div className="stats-event-detail stats-panel">
          <span className="stats-muted">Toughest event</span>
          <div><strong>{toughestEvent.event_name}</strong>
            <p className="stats-muted">{formatStat(toughestEvent.accuracy)}% accuracy · {formatStat(toughestEvent.total_points)} pts</p>
          </div>
          {toughestEvent.event_id != null && <Link className="stats-link" to={eventHighlightsUrl(toughestEvent.event_id)}>Event highlights</Link>}
        </div>
      )}
      {tiers.length > 0 && (
        <details className="stats-disclosure stats-panel">
          <summary>
            <span>Event tier list by points</span>
            <span className="stats-disclosure__count">{events.length} {events.length === 1 ? 'event' : 'events'}</span>
            <ChevronDown size={17} aria-hidden="true" />
          </summary>
          <div className="stats-tiers">
            <p className="stats-muted">Tiers are relative to your event scores in this period.</p>
            {tiers.map(({ tier, events: entries }) => (
              <div className="stats-tier" key={tier}>
                <h3 className={tier === 'S' ? 'is-top' : ''}>{tier === 'Tied' ? tier : `${tier} tier`}</h3>
                <ul>
                  {entries.map((event) => (
                    <li key={event.event_id}>
                      <Link className="stats-tier__event" to={eventHighlightsUrl(event.event_id)}>
                        <EventPoster value={event.event_image_url} />
                        <span>
                          <strong>{event.event_name}</strong>
                          <span className="stats-muted">{formatStatsDate(event.event_date)}</span>
                        </span>
                        <b>{formatStat(event.total_points)} pts</b>
                        <ChevronRight size={16} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

function Insight({ label, value, children }) {
  return (
    <div className="stats-insight">
      <dt>{label}</dt>
      <dd>{value || '—'}</dd>
      {children && <dd className="stats-muted">{children}</dd>}
    </div>
  );
}

function FighterBreakdown({ insights = {} }) {
  const trusted = insights.most_trusted_fighter;
  const profitable = insights.most_profitable_fighter;
  const underdog = insights.biggest_underdog_hit;
  return (
    <section className="stats-section" aria-labelledby="stats-fighter-title">
      <h2 id="stats-fighter-title" className="app-content-heading">Fighter breakdown</h2>
      <dl className="stats-insight-list stats-panel">
        <Insight label="Most trusted fighter" value={trusted?.fighter_name}>{trusted && `${formatStat(trusted.correct_picks)} of ${formatStat(trusted.picks)} pix correct`}</Insight>
        <Insight label="Most profitable fighter" value={profitable?.fighter_name}>{profitable && `${formatStat(profitable.points_from_wins)} pts from correct pix`}</Insight>
        <Insight label="Biggest underdog hit" value={underdog?.fighter_name}>
          {underdog && <>{statsNumber(underdog.odds) !== null && `${formatSignedStat(underdog.odds)} odds · `}{formatStat(underdog.points)} pts
            {underdog.event_id != null && <> · <Link className="stats-inline-link" to={eventHighlightsUrl(underdog.event_id)}>Event highlights</Link></>}</>}
        </Insight>
      </dl>
    </section>
  );
}

function CornerScore({ side, result }) {
  const hasPicks = statsNumber(result?.total_picks) > 0;
  return (
    <div className={`stats-corner stats-corner--${side}`}>
      <h3 className="app-subsection-heading">{side === 'red' ? 'Red corner' : 'Blue corner'}</h3>
      <strong>{hasPicks ? `${formatStat(result.accuracy)}%` : '—'}</strong>
      {hasPicks && <AccuracyBar accuracy={result.accuracy} label={`${side === 'red' ? 'Red' : 'Blue'} corner accuracy`} tone={side} />}
      <p className="stats-muted">{hasPicks ? `${formatStat(result.correct_picks)} of ${formatStat(result.total_picks)} correct` : 'No pix yet'}</p>
    </div>
  );
}

function PickingStyle({ insights = {}, totalPredictions }) {
  const { best_card_tier: tier, best_weightclass: weight, momentum, corner_performance: corners } = insights;
  const favorite = corners?.favorite_corner;
  const hasMomentum = momentum && Number(momentum.total_predictions ?? totalPredictions) > 1;
  return (
    <section className="stats-section" aria-labelledby="stats-style-title">
      <h2 id="stats-style-title" className="app-content-heading">Pix style</h2>
      <div className="stats-corners stats-panel">
        <div className="stats-corners__grid">
          <CornerScore side="red" result={corners?.red_corner} />
          <CornerScore side="blue" result={corners?.blue_corner} />
        </div>
        {favorite && <p className="stats-muted stats-corners__lean">
          Most chosen · {favorite.corner} corner · {formatStat(favorite.pick_share)}% of known-corner pix
        </p>}
      </div>
      <dl className="stats-insight-list stats-panel">
        <Insight label="Best card segment" value={tier?.card_tier}>{tier && `${formatStat(tier.accuracy)}% accuracy`}</Insight>
        <Insight label="Best weight class" value={weight?.weightclass}>{weight && `${formatStat(weight.accuracy)}% accuracy`}</Insight>
        <Insight label="Momentum shift" value={hasMomentum ? `${formatSignedStat(momentum.delta)} percentage points` : null}>
          {hasMomentum ? `${formatStat(momentum.first_half_accuracy)}% in first half · ${formatStat(momentum.second_half_accuracy)}% in second half` : 'Needs at least two settled pix'}
        </Insight>
      </dl>
    </section>
  );
}

function RivalName({ rival, reaction }) {
  if (!rival) return null;
  const card = <PlayerCard username={rival.username} playercard={rival.playercard} avatarConfig={rival.avatar_config} size="small" reaction={reaction}>
    {rival.user_id != null && <ChevronRight size={16} aria-hidden="true" />}
  </PlayerCard>;
  return rival.user_id == null ? card : <Link className="stats-rival-link" to={`/profile/${encodeURIComponent(rival.user_id)}`}>{card}</Link>;
}

function Rivalries({ insights = {} }) {
  const nemesis = insights.biggest_nemesis;
  const headToHead = insights.head_to_head;
  const twin = insights.pick_twin;
  return (
    <section className="stats-section" aria-labelledby="stats-rivals-title">
      <h2 id="stats-rivals-title" className="app-content-heading">Rivalries</h2>
      <dl className="stats-insight-list stats-panel">
        <Insight label="Biggest nemesis" value={nemesis && <RivalName rival={nemesis} reaction="nemesis" />}>
          {nemesis ? `${formatStat(nemesis.times_they_were_right_you_wrong)} swing fights · ${formatSignedStat(nemesis.nemesis_edge)} edge` : 'Needs more shared fights'}
        </Insight>
        <Insight label="Pix twin" value={twin && <RivalName rival={twin} reaction="twin" />}>
          {twin ? `${formatStat(twin.overlap_pct)}% overlap · ${formatStat(twin.shared_fights)} shared pix` : 'Needs more shared pix'}
        </Insight>
        <Insight label="Head-to-head edge" value={headToHead?.username}>
          {headToHead && `${formatSignedStat(headToHead.net_edge)} net correct pix in fights where you disagreed`}
        </Insight>
      </dl>
    </section>
  );
}

function CommunityStats({ insights = {} }) {
  const mostVoted = insights.most_voted_fighter;
  const cashCow = insights.community_cash_cow_fighter;
  const faded = insights.most_faded_fighter;
  const corner = insights.crowd_favorite_corner;
  const whiff = insights.biggest_whiff_fight;
  return (
    <section className="stats-section" aria-labelledby="stats-community-title">
      <h2 id="stats-community-title" className="app-content-heading">Community highlights</h2>
      <dl className="stats-insight-list stats-panel">
        <Insight label="Most voted fighter" value={mostVoted?.fighter_name}>{mostVoted && `${formatStat(mostVoted.total_votes)} pix · ${formatStat(mostVoted.pick_share)}% share`}</Insight>
        <Insight label="Community cash cow" value={cashCow?.fighter_name}>{cashCow && `${formatStat(cashCow.points_won)} pts won · ${formatStat(cashCow.correct_picks)} of ${formatStat(cashCow.total_votes)} correct`}</Insight>
        <Insight label="Most faded fighter" value={faded?.fighter_name}>{faded && `${formatStat(faded.incorrect_picks)} misses · ${formatStat(faded.fade_rate)}% wrong`}</Insight>
        <Insight label="Crowd favorite corner" value={corner?.corner}>{corner && `${formatStat(corner.total_votes)} pix · ${formatStat(corner.pick_share)}% share · ${formatStat(corner.accuracy)}% accuracy`}</Insight>
        <Insight label="Biggest community whiff" value={whiff?.wrong_picks > 0 ? whiff.fight_label : null}>
          {whiff?.wrong_picks > 0 && <>{formatStat(whiff.wrong_picks)} of {formatStat(whiff.total_predictions)} wrong · {formatStat(whiff.wrong_rate)}%
            {whiff.event_id != null && <> · <Link className="stats-inline-link" to={eventHighlightsUrl(whiff.event_id)}>{whiff.event_name || 'Event highlights'}</Link></>}</>}
        </Insight>
      </dl>
    </section>
  );
}

function StreakLeaderboard({ entries, userId }) {
  return (
    <section className="stats-section" aria-labelledby="stats-streak-title">
      <h2 id="stats-streak-title" className="app-content-heading">Longest win streaks</h2>
      {entries.length ? (
        <ol className="stats-streaks stats-panel" aria-label="Longest win streak leaderboard">
          {entries.map((entry) => {
            const yours = String(entry.user_id) === String(userId);
            return <li key={entry.user_id} className={yours ? 'is-yours' : ''}>
              <span className="stats-muted">#{entry.rank}</span>
              <span><strong>{entry.username}</strong>{yours && <small> You</small>}</span>
              <b>{formatStat(entry.longest_win_streak)} <span className="stats-muted">correct</span></b>
            </li>;
          })}
        </ol>
      ) : <p className="stats-state stats-panel">No streaks recorded yet.</p>}
    </section>
  );
}

function StatsReport({ report, userId }) {
  const { summary, best_event: bestEvent, toughest_event: toughestEvent } = report;
  const eventRows = report.events || NO_EVENTS;
  const events = useMemo(() => sortStatsEvents(eventRows), [eventRows]);
  const bestEventRow = bestEvent && events.find((event) => String(event.event_id) === String(bestEvent.event_id));
  return (
    <>
      <div className="stats-overview">
        <BestEvent event={bestEvent} average={statsNumber(bestEventRow?.average_points_all_users)} />
        <Scorecard summary={summary} benchmarks={report.benchmarks?.metrics} />
      </div>
      <PointsByEvent events={events} bestEvent={bestEvent} toughestEvent={toughestEvent} />
      <div className="stats-breakdown-grid">
        <FighterBreakdown insights={report.fighter_insights ?? undefined} />
        <PickingStyle insights={report.style_insights ?? undefined} totalPredictions={summary.total_predictions} />
        <Rivalries insights={report.rivalry_insights ?? undefined} />
        <StreakLeaderboard entries={report.leaderboards?.longest_win_streak || []} userId={userId} />
      </div>
      <CommunityStats insights={report.community_insights ?? undefined} />
    </>
  );
}

function StatsPeriodReport({ userId, period, cacheKey }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const resultIsCurrent = result?.attempt === attempt;

  useEffect(() => {
    let current = true;
    const endpoint = `${API_URL}/user/${encodeURIComponent(userId)}/highlights/${period}`;
    cachedFetchJson(endpoint, { ttlMs: 300000, cacheKey, privateCache: true, force: attempt > 0 })
      .then((data) => { if (current) setResult({ attempt, data, error: !data?.summary }); })
      .catch(() => { if (current) setResult({ attempt, error: true }); });
    return () => { current = false; };
  }, [attempt, cacheKey, period, userId]);

  if (!resultIsCurrent) {
    return (
      <div className="stats-loading stats-overview" role="status">
        <span className="sr-only">Loading stats…</span>
        <div className="stats-panel" /><div className="stats-panel" />
      </div>
    );
  }
  if (result.error) {
    return (
      <div className="stats-state stats-panel stats-state--error" role="alert">
        <CircleAlert size={20} aria-hidden="true" />
        <p>Could not load stats.</p>
        <button type="button" onClick={() => setAttempt((previous) => previous + 1)}>Try again</button>
      </div>
    );
  }
  if (!(Number(result.data.summary.total_predictions) > 0)) {
    return (
      <div className="stats-state stats-panel">
        <p>No settled pix for this period yet.</p>
        <Link className="stats-link" to="/?view=picks">Open Pix <ArrowRight size={15} aria-hidden="true" /></Link>
      </div>
    );
  }
  return <StatsReport report={result.data} userId={userId} />;
}

export default function HighlightsPage({ user, defaultYear }) {
  const { period, year } = useParams();
  const currentYear = new Date().getFullYear();
  const selectedPeriod = normalizeStatsPeriod(period || year, defaultYear || currentYear);
  const userId = user?.user_id;
  const cacheKey = `stats:${userId}:${selectedPeriod}:v10`;

  return (
    <div className="stats-page">
      <StatsHeader username={user?.username} period={selectedPeriod} currentYear={currentYear} />
      {userId == null ? (
        <p className="stats-state stats-panel">Sign in to view your stats.</p>
      ) : (
        <>
          <StatsPeriodReport key={cacheKey} userId={userId} period={selectedPeriod} cacheKey={cacheKey} />
          <FighterReactions key={selectedPeriod} period={selectedPeriod} />
        </>
      )}
    </div>
  );
}
