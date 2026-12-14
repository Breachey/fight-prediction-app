import { Trophy } from 'lucide-react';
import './SeasonTitles.css';

export default function SeasonTitles({ player }) {
  const count = player.season_win_count;
  if (!count) return null;
  const years = player.season_win_years?.join(', ');
  const label = `${count} season ${count === 1 ? 'title' : 'titles'}${years ? ` (${years})` : ''}`;
  return (
    <span className="season-titles" title={label}>
      <Trophy size={13} aria-hidden="true" />
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
