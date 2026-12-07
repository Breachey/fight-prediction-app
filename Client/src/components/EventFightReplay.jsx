import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Play, RotateCcw } from 'lucide-react';
import SquidAvatar from './SquidAvatar';
import './EventFightReplay.css';

function getLeadGap(standings) {
  return standings.length > 1 ? standings[0].total_points - standings[1].total_points : null;
}

function ReplayCorner({ corner, fighter, won }) {
  return (
    <div className={`fight-replay__corner fight-replay__corner--${corner}${won ? ' is-winner' : ''}`}>
      <span className="fight-replay__corner-label">{corner === 'red' ? 'Red corner' : 'Blue corner'}</span>
      <strong>{fighter || 'Fighter unavailable'}</strong>
      {won && <span className="fight-replay__winner">Winner</span>}
    </div>
  );
}

function ReplayStanding({ entry, player, revealed }) {
  const change = revealed ? entry.rank_change : 0;
  const direction = change > 0 ? 'Up' : 'Down';
  const MovementIcon = change > 0 ? ArrowUp : ArrowDown;

  return (
    <li className="fight-replay__standing" data-player-id={entry.user_id}>
      <div className="fight-replay__rank">
        <strong>{entry.rank ?? '–'}</strong>
        {change !== 0 && (
          <span className="fight-replay__rank-change">
            <MovementIcon size={13} aria-hidden="true" />
            <span className="sr-only">{direction} </span>{Math.abs(change)}<span className="sr-only"> places</span>
          </span>
        )}
      </div>
      <div className="fight-replay__player">
        <span aria-hidden="true"><SquidAvatar config={player.avatar_config} animated={false} /></span>
        <strong>{player.username}</strong>
      </div>
      <div className="fight-replay__points">
        <strong>{entry.total_points}</strong>
        {revealed && entry.fight_points > 0 && (
          <small>+{entry.fight_points}<span className="sr-only"> points from this fight</span></small>
        )}
      </div>
    </li>
  );
}

export default function EventFightReplay({ replay }) {
  const titleId = useId();
  const listRef = useRef(null);
  const previousPositionsRef = useRef(null);
  const [selectedFightId, setSelectedFightId] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const { fights, players } = replay;
  const selectedIndex = fights.findIndex((fight) => fight.fight_id === selectedFightId);
  const index = selectedIndex < 0 ? fights.length - 1 : selectedIndex;
  const fight = fights[index];
  const before = fights[index - 1]?.standings || players.map((player) => ({
    user_id: player.user_id,
    rank: null,
    total_points: 0,
  }));
  const standings = revealed ? fight.standings : before;
  const playersById = new Map(players.map((player) => [player.user_id, player]));
  const leader = playersById.get(standings[0].user_id);
  const gap = getLeadGap(standings);
  const beforeGap = getLeadGap(before);
  const tookLead = revealed && gap > 0 && (beforeGap === 0 || standings[0].user_id !== before[0].user_id);
  const lead = !revealed && index === 0 ? 'All players start at 0 points.'
    : gap === 0 ? 'Tied for the lead.'
    : gap === null ? ''
    : tookLead ? `${leader.username} takes the lead.`
    : `${leader.username} leads by ${gap} ${gap === 1 ? 'point' : 'points'}.`;
  const result = fight.result_type === 'draw' ? 'Draw'
    : fight.result_type === 'no_contest' ? 'No contest'
    : fight.winner_name ? `${fight.winner_name} wins` : 'Final result';

  useLayoutEffect(() => {
    const previousPositions = previousPositionsRef.current;
    previousPositionsRef.current = null;
    if (!previousPositions || !listRef.current) return undefined;

    const animations = [...listRef.current.children].flatMap((row) => {
      const previousTop = previousPositions.get(row.dataset.playerId);
      if (previousTop === undefined || typeof row.animate !== 'function') return [];
      const distance = previousTop - row.getBoundingClientRect().top;
      if (!distance) return [];
      return [row.animate(
        [{ transform: `translateY(${distance}px)` }, { transform: 'translateY(0)' }],
        { duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      )];
    });
    return () => animations.forEach((animation) => animation.cancel());
  }, [index, revealed]);

  const stepFight = (direction) => {
    const nextFight = fights[index + direction];
    if (!nextFight) return;
    setSelectedFightId(nextFight.fight_id);
    setRevealed(false);
  };

  const toggleResult = () => {
    if (listRef.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      previousPositionsRef.current = new Map([...listRef.current.children].map((row) => (
        [row.dataset.playerId, row.getBoundingClientRect().top]
      )));
    }
    setRevealed((current) => !current);
  };

  return (
    <section className="fight-replay" aria-labelledby={titleId}>
      <h3 id={titleId} className="app-subsection-heading">Final fight replay</h3>
      <div className="fight-replay__panel">
        <div className="fight-replay__controls">
          <button type="button" onClick={() => stepFight(-1)} aria-disabled={index === 0} aria-label="Previous fight">
            <ChevronLeft size={19} aria-hidden="true" />
          </button>
          <span role="status">{index === fights.length - 1 ? 'Final fight' : 'Fight'} · {index + 1} of {fights.length}</span>
          <button type="button" onClick={() => stepFight(1)} aria-disabled={index === fights.length - 1} aria-label="Next fight">
            <ChevronRight size={19} aria-hidden="true" />
          </button>
        </div>
        <div className="fight-replay__matchup">
          <ReplayCorner corner="red" fighter={fight.red_fighter} won={revealed && fight.winner_corner === 'red'} />
          <span className="fight-replay__versus" aria-hidden="true">VS</span>
          <ReplayCorner corner="blue" fighter={fight.blue_fighter} won={revealed && fight.winner_corner === 'blue'} />
        </div>
        <div className="fight-replay__result">
          <div className="fight-replay__summary" role="status">
            <strong>{revealed ? result : 'Standings before the fight'}</strong>
            {lead && <p>{lead}</p>}
            {revealed && gap !== null && gap !== beforeGap && (
              <p>Lead gap <span>{beforeGap} → {gap} pts</span></p>
            )}
          </div>
          <button type="button" className="fight-replay__reveal" onClick={toggleResult}>
            {revealed ? <RotateCcw size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {revealed ? 'Reset result' : 'Reveal result'}
          </button>
        </div>
        <div className="fight-replay__leaderboard">
          <div className="fight-replay__columns" aria-hidden="true"><span>Rank</span><span>Player</span><span>Points</span></div>
          <ol ref={listRef} className="fight-replay__standings" aria-label="Replay standings">
            {standings.map((entry) => (
              <ReplayStanding key={entry.user_id} entry={entry} player={playersById.get(entry.user_id)} revealed={revealed} />
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
