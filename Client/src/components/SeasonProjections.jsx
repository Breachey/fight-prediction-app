import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import SquidAvatar from './SquidAvatar';

function ProjectionRow({ row, rank, events, isMe }) {
  const { player, points, missed_fights: missed, solo_rank: soloRank, tied } = row;
  const extra = points - player.total_points;
  return (
    <details className="tape-estimate" data-self={isMe || undefined}>
      <summary>
        <span className="tape-place">{rank}</span>
        <SquidAvatar config={player.avatar_config} decorative />
        <span className="tape-entrant">
          {player.username.trim()}{isMe && <em> (you)</em>}
          <small>{Number(player.accuracy).toFixed(1)}% · {player.total_predictions} pix</small>
        </span>
        <span className="tape-points">
          {points.toLocaleString('en-US')} pts
          <small>{missed ? `+${extra} pts` : 'All events'}</small>
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <p>
        Finished <b>#{player.rank}</b> with <b>{player.total_points} pts</b> across {player.events_played} of {events} events.
        {missed > 0 && <> With {missed} more {missed === 1 ? 'fight' : 'fights'} and everyone else’s scores unchanged, they’d {tied ? 'tie for' : 'finish'} <b>#{soloRank}</b>.</>}
      </p>
    </details>
  );
}

export default function SeasonProjections({ recap, currentUserId }) {
  const [showAll, setShowAll] = useState(false);
  if (!recap.projections?.length) return null;
  const byId = new Map(recap.players.map(player => [player.user_id, player]));
  const all = recap.projections.map(row => ({
    ...row,
    player: byId.get(row.user_id),
    tied: recap.players.some(p => p.user_id !== row.user_id && p.total_points === row.points),
  })).filter(row => row.player);
  const minimum = recap.awards?.minimum_pix;
  const qualified = all.filter(row => row.player.total_predictions >= minimum);
  const rows = showAll || !qualified.length ? all : qualified;
  return (
    <section className="tape-projections">
      <h2 className="app-content-heading">What If Everyone Played?</h2>
      <p>Each player keeps their points. We fill in missed events using their accuracy and average points per correct prediction across the {recap.event_count}-event season.</p>
      {qualified.length > 0 && qualified.length < all.length && (
        <div className="tape-field" role="group" aria-label="Players in projected standings">
          <button type="button" aria-pressed={!showAll} onClick={() => setShowAll(false)}>{minimum}+ pix</button>
          <button type="button" aria-pressed={showAll} onClick={() => setShowAll(true)}>All players ({all.length})</button>
        </div>
      )}
      {rows === all && qualified.length < all.length && <small>Estimates based on very few pix can swing the rankings.</small>}
      <div className="tape-estimate-labels"><span>Rank &amp; player</span><span>Projected pts</span></div>
      {rows.map(row => (
        <ProjectionRow key={row.user_id} row={row} events={recap.event_count}
          rank={rows.findIndex(entry => entry.points === row.points) + 1}
          isMe={row.user_id === String(currentUserId)} />
      ))}
    </section>
  );
}
