import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatSignedStat, formatStat, formatStatsDate, getStatsChartSeries, statsNumber } from '../utils/stats';
import { buildWorkspaceSearch } from '../utils/workspaceState';

export default function StatsPointsChart({ events, bestEventId }) {
  const [selection, setSelection] = useState(null);
  const { positions, averagePath, trend, ticks } = useMemo(() => getStatsChartSeries(events), [events]);
  if (!events.length) return <p className="stats-state">No event points yet.</p>;

  const selectedIndex = events.findIndex((event) => String(event.event_id) === selection);
  const index = selectedIndex >= 0 ? selectedIndex : events.length - 1;
  const active = events[index];
  const position = positions[index];
  const peakIndex = events.findIndex((event) => String(event.event_id) === String(bestEventId));
  const peak = positions[peakIndex];
  const average = statsNumber(active.average_points_all_users);
  const difference = average === null ? null : (statsNumber(active.total_points) ?? 0) - average;
  const firstDate = formatStatsDate(events[0].event_date);
  const lastDate = formatStatsDate(events.at(-1).event_date);
  const line = positions.map(({ x, y }) => `${x},${y}`).join(' ');

  function selectIndex(next) {
    if (events[next]) setSelection(String(events[next].event_id));
  }

  function selectAtPointer(event) {
    if (event.detail === 0 || events.length < 2) return;
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = ((event.clientX - box.left) / box.width - 0.02) / 0.96;
    selectIndex(Math.min(events.length - 1, Math.max(0, Math.round(ratio * (events.length - 1)))));
  }

  return (
    <div className="stats-chart stats-panel">
      <div className="stats-chart__legend">
        <span><i className="stats-chart__swatch stats-chart__swatch--score" />Your points</span>
        {averagePath && <span><i className="stats-chart__swatch stats-chart__swatch--average" />Group average</span>}
        {trend && <span><i className="stats-chart__swatch stats-chart__swatch--trend" />Trend</span>}
      </div>
      <div className="stats-chart__frame">
        <div className="stats-chart__axis" aria-hidden="true">
          {ticks.map(({ value, y }) => <span key={value} style={{ top: `${y}%` }}>{formatStat(value)}</span>)}
        </div>
        <div className="stats-chart__plot" onClick={selectAtPointer}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {ticks.map(({ value, y }) => <line key={value} className="stats-chart__grid" x1="0" y1={y} x2="100" y2={y} />)}
            {averagePath && <path className="stats-chart__average" d={averagePath} />}
            {trend && <line className="stats-chart__trend" x1="2" x2="98" {...trend} />}
            {positions.length > 1 && <polyline className="stats-chart__line" points={line} />}
            <line className="stats-chart__guide" x1={position.x} y1="0" x2={position.x} y2="100" />
          </svg>
          {positions.map(({ x, averageY }, pointIndex) => averageY !== null
            && (positions[pointIndex - 1]?.averageY == null && positions[pointIndex + 1]?.averageY == null)
            && <span key={events[pointIndex].event_id} className="stats-chart__dot stats-chart__dot--average"
              style={{ left: `${x}%`, top: `${averageY}%` }} aria-hidden="true" />)}
          {peak && peakIndex !== index && (
            <span className="stats-chart__dot stats-chart__dot--peak"
              style={{ left: `${peak.x}%`, top: `${peak.y}%` }} aria-hidden="true" />
          )}
          <span className="stats-chart__dot stats-chart__dot--selected"
            style={{ left: `${position.x}%`, top: `${position.y}%` }} aria-hidden="true" />
        </div>
        {(firstDate || lastDate) && (
          <div className="stats-chart__dates" aria-hidden="true">
            <span>{firstDate}</span>{events.length > 1 && <span>{lastDate}</span>}
          </div>
        )}
      </div>
      <div className="stats-chart__selection">
        <div className="stats-chart__readout" role="status">
          <div className="stats-chart__result" key={active.event_id}>
            <span className="stats-muted">{[formatStatsDate(active.event_date), index === peakIndex && 'Best event'].filter(Boolean).join(' · ')}</span>
            <strong>{active.event_name}</strong>
            <span>
              <b>{formatStat(active.total_points)} pts</b>
              {average !== null && ` · Group avg ${formatStat(average)} pts (${formatSignedStat(difference)})`}
            </span>
          </div>
        </div>
        <div className="stats-chart__actions">
          <Link className="stats-link" to={{ pathname: '/', search: buildWorkspaceSearch(active.event_id, 'highlights') }}>Event highlights</Link>
          {events.length > 1 && (
            <div className="stats-chart__steps" role="group" aria-label="Browse events on chart">
              <button type="button" aria-label="Previous event" aria-disabled={index === 0} onClick={() => selectIndex(index - 1)}>
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <span aria-hidden="true">{index + 1}/{events.length}</span>
              <button type="button" aria-label="Next event" aria-disabled={index === events.length - 1} onClick={() => selectIndex(index + 1)}>
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
