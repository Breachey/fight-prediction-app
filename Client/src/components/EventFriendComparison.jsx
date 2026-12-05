import React, { useState } from 'react';
import { Check, LockKeyhole, X } from 'lucide-react';
import SquidAvatar from './SquidAvatar';
import './EventFriendComparison.css';

const FIGHT_FILTERS = [
  { id: 'all', label: 'All', matches: () => true },
  { id: 'agreed', label: 'Agreed', matches: fight => fight.comparison_state === 'agreement' },
  { id: 'split', label: 'Split', matches: fight => fight.comparison_state === 'disagreement' },
  { id: 'live', label: 'Live splits', matches: fight => fight.is_sweat },
];

const CORNER_ORDER = { red: 0, blue: 2 };

function formatPoints(points) {
  const value = Number(points) || 0;
  return `${value} ${value === 1 ? 'pt' : 'pts'}`;
}

function getFightStatus(fight) {
  if (fight.comparison_state === 'canceled') return 'Canceled';
  if (fight.comparison_state === 'locked') return 'Locked';
  if (fight.is_completed && fight.result_type === 'draw') return 'Draw';
  if (fight.is_completed && fight.result_type === 'no_contest') return 'No contest';
  if (fight.is_sweat) return 'Live split';
  if (fight.comparison_state === 'agreement') return 'Agreed';
  if (fight.comparison_state === 'disagreement') {
    if (fight.viewer_pick?.is_correct) return 'Your edge';
    if (fight.friend_pick?.is_correct) return 'Friend’s edge';
    return 'Split picks';
  }
  return null;
}

function PickLane({ pick, player, hidden = false }) {
  const corner = pick?.corner === 'red' || pick?.corner === 'blue' ? pick.corner : null;
  const correct = pick?.is_correct === true;
  const missed = pick?.is_correct === false;

  return (
    <div className="friend-comparison__pick">
      <span className="sr-only">{player} pick </span>
      {hidden || !pick ? (
        <span className="friend-comparison__pick-empty">{hidden ? 'Hidden' : 'No pick'}</span>
      ) : (
        <>
          <span className="friend-comparison__pick-name">
            {corner && (
              <>
                <span className="friend-comparison__corner" data-corner={corner} title={`${corner} corner`} aria-hidden="true">
                  {corner === 'red' ? 'R' : 'B'}
                </span>
                <span className="sr-only">{corner} corner </span>
              </>
            )}
            {pick.fighter_name || 'Unknown fighter'}
          </span>
          {correct && (
            <span className="friend-comparison__pick-result is-correct">
              <Check size={13} aria-hidden="true" />
              <span className="sr-only">Correct </span>
              {Number(pick.points) > 0 ? '+' : ''}{formatPoints(pick.points)}
            </span>
          )}
          {missed && (
            <span className="friend-comparison__pick-result">
              <X size={13} aria-hidden="true" />
              Missed
              {Boolean(Number(pick.points)) && ` · ${formatPoints(pick.points)}`}
            </span>
          )}
        </>
      )}
    </div>
  );
}

function PersonScore({ person, label, points }) {
  return (
    <div className="friend-comparison__person">
      <span className="friend-comparison__avatar">
        <SquidAvatar config={person?.avatar_config} decorative />
      </span>
      <span className="friend-comparison__person-copy">
        <span>{label}</span>
        <strong>{Number(points) || 0}<small> pts</small></strong>
      </span>
    </div>
  );
}

function ComparisonFight({ fight }) {
  const status = getFightStatus(fight);
  const matchup = [...(fight.matchup || [])]
    .sort((a, b) => (CORNER_ORDER[a.corner] ?? 1) - (CORNER_ORDER[b.corner] ?? 1))
    .map(fighter => fighter.fighter_name)
    .filter(Boolean);

  return (
    <li className="friend-comparison__fight">
      <div className="friend-comparison__fight-header">
        <h5>{matchup.join(' vs ') || `Fight ${fight.fight_order}`}</h5>
        {status && (
          <span className={`friend-comparison__fight-status${fight.is_sweat ? ' is-live' : ''}`}>
            {status}
          </span>
        )}
      </div>
      {fight.comparison_state === 'locked' ? (
        <p className="friend-comparison__locked">
          <LockKeyhole size={13} aria-hidden="true" />
          Make your pick to reveal your friend’s.
        </p>
      ) : (
        <div className="friend-comparison__pick-lanes">
          <PickLane pick={fight.viewer_pick} player="Your" />
          <PickLane pick={fight.is_visible ? fight.friend_pick : null} hidden={!fight.is_visible && !fight.is_canceled} player="Friend’s" />
        </div>
      )}
    </li>
  );
}

function FightComparisonList({ fights }) {
  const [filter, setFilter] = useState('all');
  const filters = FIGHT_FILTERS.map(option => ({ ...option, fights: fights.filter(option.matches) }));
  const activeFilter = filters.find(option => option.id === filter);
  const groups = new Map();

  activeFilter.fights.forEach(fight => {
    const segment = fight.card_segment || 'Fight card';
    if (!groups.has(segment)) groups.set(segment, []);
    groups.get(segment).push(fight);
  });

  return (
    <div className="friend-comparison__fight-list">
      <div className="friend-comparison__list-header">
        <h3 className="app-subsection-heading">Fight by fight</h3>
        <div className="friend-comparison__filters" role="group" aria-label="Filter fights">
          {filters.map(option => (
            <button
              type="button"
              key={option.id}
              aria-pressed={option.id === filter}
              onClick={() => setFilter(option.id)}
            >
              {option.label}{' '}<span>{option.fights.length}</span>
            </button>
          ))}
        </div>
      </div>
      <span className="sr-only" role="status">
        {activeFilter.fights.length} {activeFilter.fights.length === 1 ? 'fight' : 'fights'} shown
      </span>
      {groups.size > 0 ? (
        <>
          <div className="friend-comparison__pick-lanes friend-comparison__lane-labels" aria-hidden="true">
            <span>Your picks</span>
            <span>Friend’s picks</span>
          </div>
          {[...groups].map(([segment, segmentFights]) => (
            <div className="friend-comparison__segment" key={segment}>
              <h4>{segment}</h4>
              <ul className="friend-comparison__fights" role="list">
                {segmentFights.map(fight => <ComparisonFight key={fight.fight_id} fight={fight} />)}
              </ul>
            </div>
          ))}
        </>
      ) : (
        <p className="friend-comparison__state">
          {filter === 'all' ? 'No fights to compare yet.' : `No ${activeFilter.label.toLowerCase()} ${filter === 'live' ? 'on this card' : 'picks on this card'}.`}
        </p>
      )}
    </div>
  );
}

function EventFriendComparison({
  comparison,
  isLoading = false,
  error = '',
  selectedFriendId = '',
  onFriendChange,
  onRetry,
}) {
  if (!comparison && !isLoading && !error) return null;

  const friends = comparison?.friends || [];
  const friend = comparison?.selected_friend;
  const summary = comparison?.summary || {};
  const pointEdge = Number(summary.points_edge) || 0;
  const lead = pointEdge > 0 ? 'You lead' : 'Your friend leads';
  const displayedFriendId = !error && selectedFriendId ? selectedFriendId : (friend?.user_id || '');

  return (
    <section className="friend-comparison" aria-labelledby="friend-comparison-title">
      <header className="friend-comparison__header">
        <h2 id="friend-comparison-title" className="app-content-heading">Compare with a friend</h2>
        {friends.length > 0 && (
          <label className="friend-comparison__selector">
            <span>Friend</span>
            <select value={displayedFriendId} onChange={event => onFriendChange?.(event.target.value)}>
              {friends.map(candidate => (
                <option key={candidate.user_id} value={candidate.user_id}>
                  {candidate.username} · {candidate.pick_count} {Number(candidate.pick_count) === 1 ? 'pick' : 'picks'}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>

      {error && (
        <div className="friend-comparison__state friend-comparison__state--error" role="alert">
          <span>{error}{friend && ' Showing the last matchup.'}</span>
          {onRetry && <button type="button" onClick={onRetry} disabled={isLoading}>Try again</button>}
        </div>
      )}

      {isLoading && !comparison && (
        <div className="friend-comparison__skeleton" role="status">
          <span className="sr-only">Loading comparison…</span>
        </div>
      )}
      {comparison && friends.length === 0 && (
        <p className="friend-comparison__state">No friends have picks on this card yet.</p>
      )}

      {friend && (
        <>
          <div className="friend-comparison__scoreboard" aria-label="Matchup score" role="group">
            <div className="friend-comparison__scores">
              <PersonScore person={comparison.viewer} label="You" points={summary.viewer_points} />
              <PersonScore person={friend} label={friend.username} points={summary.friend_points} />
            </div>
            <p className="friend-comparison__lead" role="status">
              {isLoading ? 'Updating matchup…' : pointEdge ? `${lead} by ${formatPoints(Math.abs(pointEdge))}` : 'Tied'}
            </p>
          </div>
          <FightComparisonList key={comparison.event?.event_id} fights={comparison.fights || []} />
        </>
      )}
    </section>
  );
}

export default EventFriendComparison;
