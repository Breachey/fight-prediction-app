import { Check, Trophy } from 'lucide-react';
import SquidAvatar from './SquidAvatar';
import './TapePoster.css';

export function TapeStats({ stats }) {
  return (
    <span className="tape-stats">
      {stats.map(([value, label]) => (
        <span key={label}><strong>{value}</strong><small>{label}</small></span>
      ))}
    </span>
  );
}

function Laurels() {
  return (
    <svg className="tape-laurels" viewBox="0 0 200 130" fill="currentColor" aria-hidden="true">
      {[false, true].map(mirror => (
        <g key={String(mirror)} transform={mirror ? 'translate(200) scale(-1 1)' : undefined}>
          <path d="M91 126 Q25 109 36 46" fill="none" stroke="currentColor" strokeWidth="1.4" />
          {Array.from({ length: 9 }, (_, n) => (
            <path key={n} transform={`rotate(${n * 10 - 68} 100 61)`}
              d="M36 61Q24 55 26 41Q35 48 36 61 M36 61Q37 49 46 43Q45 56 36 61" />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function TapePoster({ year, selected, recap, failed, onSelect, cardRef }) {
  const [first, second] = recap?.players || [];
  const champions = first?.total_points > 0 ? recap.players.filter(player => player.rank === 1) : [];
  const shared = champions.length > 1;
  const art = first?.playercard?.image_url;
  const margin = first && second ? first.total_points - second.total_points : 0;

  return (
    <button type="button" className={`event-card tape-poster${selected ? ' selected' : ''}`}
      ref={cardRef} onClick={onSelect} aria-pressed={selected} tabIndex={selected ? 0 : -1}>
      {art && !shared && <img className="tape-photo" src={art} alt="" />}
      {selected && <span className="tape-check"><Check size={16} strokeWidth={3} aria-hidden="true" /></span>}
      <span className="tape-title"><span>{year}</span>Tale <em>of<br />the</em><br />Tape</span>
      {champions.length ? (
        <>
          <span className="tape-winner">
            <span className="tape-emblem">
              <Laurels />
              <span className="tape-avatars">
                {champions.map(p => <SquidAvatar key={p.user_id} config={p.avatar_config} decorative />)}
              </span>
            </span>
            <span className="tape-winner-label">
              <Trophy size={16} aria-hidden="true" /> Season {shared ? 'champions' : 'champion'}
            </span>
            <strong>{champions.map(p => p.username).join(' & ')}</strong>
            {shared ? `Tied at ${first.total_points} points` : second && (
              <span>Won by <b>{margin} {margin === 1 ? 'point' : 'points'}</b> over {second.username}</span>
            )}
          </span>
          {!shared && <TapeStats stats={[
            [first.total_points, 'Points'], [`${Number(first.accuracy).toFixed(1)}%`, 'Accuracy'], [first.event_wins, 'Event wins'],
          ]} />}
        </>
      ) : (
        <span className="tape-winner">{recap ? 'No season champion' : failed ? 'Season unavailable' : selected ? 'Loading season…' : 'Season highlights'}</span>
      )}
    </button>
  );
}
