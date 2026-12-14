import { useId, useState } from 'react';
import { ArrowUp, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { GroupHighlights, PersonalHighlights } from './SeasonHighlights';
import FighterReactions from './FighterReactions';
import SeasonProjections from './SeasonProjections';
import SquidAvatar from './SquidAvatar';
import SeasonTitles from './SeasonTitles';
import { TapeStats } from './TapePoster';
import './SeasonRecap.css';

const date = (event, long = false) => new Date(event.date.slice(0, 10) + 'T12:00:00')
  .toLocaleDateString('en-US', { month: long ? 'long' : 'short', day: 'numeric' });
const eventName = event => (event.name || 'Event').replace(/^UFC Fight Night: /, '');

function Player({ player }) {
  const art = player.playercard?.image_url;
  return (
    <div className="tape-player" style={art ? { '--card-art': `url("${art}")` } : undefined}>
      <b>{player.rank}</b>
      <SquidAvatar config={player.avatar_config} decorative />
      <div>
        <strong>{player.username} <SeasonTitles player={player} /></strong>
        <small>{Number(player.accuracy).toFixed(1)}% accuracy · {player.events_played} {player.events_played === 1 ? 'event' : 'events'}</small>
      </div>
      <strong>{player.total_points} <small>pts</small></strong>
    </div>
  );
}

function TitleFight({ recap }) {
  const { race, players: [first, second], turning_point: turn } = recap;
  const last = race.length - 1;
  const [index, setIndex] = useState(turn ?? last);
  const clipId = useId();
  if (last < 0) return null;
  const { event, leader, challenger } = race[index];
  const gap = leader - challenger;
  const status = gap === 0 ? 'Tied' : `${gap > 0 ? first.username : second.username} +${Math.abs(gap)}`;
  const max = Math.max(...race.map(row => Math.abs(row.leader - row.challenger))) + 3;
  const x = n => last ? 6 + 308 * n / last : 160;
  const y = diff => 67 - 58 * diff / max;
  const points = race.map((row, n) => `${x(n)},${y(row.leader - row.challenger)}`).join(' ');
  const before = race[turn - 1];
  const deficit = before ? before.challenger - before.leader : 0;

  return (
    <section className="tape-race">
      <h2 className="app-content-heading">The Title Fight</h2>
      <p>{turn == null ? `${first.username} and ${second.username} finished level on points.`
        : turn === 0 ? `${first.username} led from the first scored event to the last.`
          : `On ${date(race[turn].event, true)}, ${first.username} ${deficit > 0 ? `erased a ${deficit}-point deficit and ` : ''}took the lead for good.`}</p>
      <div className="tape-chart">
        <div className="tape-key">
          <span>{first.username} <b>{leader}</b></span>
          <span>{second.username} <b>{challenger}</b></span>
        </div>
        <div className="tape-plot">
          <svg preserveAspectRatio="none" viewBox="0 0 320 134" aria-hidden="true">
            <defs><clipPath id={clipId}><rect width="320" height="67" /></clipPath></defs>
            {['var(--tape-blue)', 'var(--tape-red)'].map((color, j) => (
              <g key={color} clipPath={j ? `url(#${clipId})` : undefined}>
                <polygon points={`6,67 ${points} 314,67`} fill={color} opacity=".15" />
                <polyline points={points} stroke={color} strokeWidth="2.4" strokeLinejoin="round" fill="none" />
              </g>
            ))}
            <path d="M0 67H320" stroke="currentColor" opacity=".4" strokeDasharray="3 4" />
            <path d={`M${x(index)} 3V131`} stroke="currentColor" opacity=".7" />
            <circle cx={x(index)} cy={y(gap)} r="5" fill="var(--color-black)" stroke="currentColor" strokeWidth="2.5" />
          </svg>
          <input type="range" min="0" max={last} value={index}
            onChange={e => setIndex(Number(e.target.value))}
            aria-label="Points gap by event" aria-valuetext={`${date(event)}, ${event.name}, ${status}`} />
        </div>
        <div className="tape-dates"><span>{date(race[0].event)}</span><span>{date(race[last].event)}</span></div>
        <div className="tape-scrub">
          <button aria-label="Previous scored event" disabled={!index} onClick={() => setIndex(index - 1)}><ChevronLeft size={20} /></button>
          <div aria-live="polite"><strong>{date(event)} · {status}</strong><small>{eventName(event)}</small></div>
          <button aria-label="Next scored event" disabled={index === last} onClick={() => setIndex(index + 1)}><ChevronRight size={20} /></button>
        </div>
      </div>
    </section>
  );
}

export default function SeasonRecap({ recap, currentUserId }) {
  const { players } = recap;
  const me = players.find(p => p.user_id === String(currentUserId));
  if (!players.length) return <p>No scored pix this season.</p>;
  const podium = players.filter((p, i) => i < 3 || p.rank === 1);

  return (
    <div className="season-recap">
      <section>
        <h2 className="app-content-heading">The Decision</h2>
        {podium.map(p => <Player key={p.user_id} player={p} />)}
        {players.length > podium.length && (
          <details>
            <summary>All {players.length} players <ChevronDown size={20} aria-hidden="true" /></summary>
            {players.slice(podium.length).map(p => (
              <div key={p.user_id} className="tape-rank"><b>{p.rank}</b><span>{p.username}</span>{p.total_points} pts</div>
            ))}
          </details>
        )}
      </section>
      <TitleFight recap={recap} />
      <GroupHighlights recap={recap} />
      <FighterReactions period={recap.year} seasonRecap />
      <SeasonProjections recap={recap} currentUserId={currentUserId} />
      {me && (
        <section>
          <h2 className="app-content-heading">Your Season</h2>
          <Player player={me} />
          <TapeStats stats={[
            [`${me.correct_predictions}/${me.total_predictions}`, 'Correct pix'],
            [me.event_wins, 'Event wins'], [`${me.best_points} pts`, 'Best night'],
          ]} />
          <PersonalHighlights player={me} year={recap.year} />
        </section>
      )}
      <button className="tape-back" onClick={() => window.scrollTo({ top: 0 })}>Back to the poster <ArrowUp size={18} /></button>
    </div>
  );
}
