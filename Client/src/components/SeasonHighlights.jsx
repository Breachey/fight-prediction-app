import { Award as Medal, ChevronDown, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buildWorkspaceSearch } from '../utils/workspaceState';
import SquidAvatar from './SquidAvatar';
import { TapeStats } from './TapePoster';
import usePlayerStats from './usePlayerStats';

const percent = value => `${Number(value).toFixed(1)}%`;
const nameList = new Intl.ListFormat('en', { style: 'short', type: 'conjunction' });
const names = players => nameList.format(players.map(p => p.username.trim()));
const points = change => `${change > 0 ? '+' : ''}${change.toFixed(1)} percentage points`;

function NightLink({ event }) {
  return (
    <Link to={`/${buildWorkspaceSearch(event.id, 'highlights')}`}>
      {(event.name || 'Event').replace(/^UFC Fight Night: /, '')}
    </Link>
  );
}

function Award({ title, winners = [], event, detail, children }) {
  return (
    <article className="tape-award">
      <span className="tape-recipients">
        {winners.length ? winners.slice(0, 2).map(player =>
          <SquidAvatar key={player.user_id} config={player.avatar_config} decorative />
        ) : <Medal aria-hidden="true" />}
      </span>
      <div>
        <h3 className="app-subsection-heading">{title}</h3>
        <p>{children}</p>
        {event && <NightLink event={event} />}
        {detail && <small>{detail}</small>}
      </div>
    </article>
  );
}

function PerformanceBonuses({ recap, byId }) {
  const { players, records, awards, fight_awards: fights } = recap;
  const crowns = Math.max(...players.map(p => p.event_wins));
  const collectors = players.filter(p => p.event_wins === crowns);
  const recipients = ids => (ids ?? []).map(byId).filter(Boolean);
  const minimum = awards?.minimum_pix != null ? `Minimum ${awards.minimum_pix} scored pix` : null;
  const hot = recipients(awards?.hot_hand).filter(p => p.longest_win_streak != null);
  const eventStreak = recipients(awards?.event_win_streak).filter(p => p.event_win_streak != null);
  const cold = recipients(awards?.losing_streak).filter(p => p.longest_losing_streak != null);
  const sharp = recipients(awards?.sharpest_eye);
  const improved = recipients(awards?.most_improved).filter(p => p.accuracy_change != null);
  const sweeps = fights?.sweeps || [];
  const sameNight = (a, b) => a.user_id === b.user_id && a.event.id === b.event.id;
  const recordNights = records.filter(record => !sweeps.some(s => sameNight(record, s)));

  return (
    <section>
      <h2 className="app-content-heading">Performance Bonuses</h2>
      {recordNights.map(record => (
        <Award key={`${record.event.id}-${record.user_id}`} winners={[byId(record.user_id)]}
          event={record.event} title="Night of the Year">
          <b>{byId(record.user_id).username}</b> went {record.correct} for {record.pix} and {records.length > 1 ? 'shared' : 'set'} the season record with <b>{record.points} points</b>.
        </Award>
      ))}
      {crowns > 0 && (
        <Award winners={collectors} title="Crown Collector">
          <b>{names(collectors)}</b> {collectors.length > 1 && 'each '}earned <b>{crowns} event {crowns === 1 ? 'crown' : 'crowns'}</b>.
        </Award>
      )}
      {eventStreak.length > 0 && (
        <Award title="Biggest Event Win Streak" winners={eventStreak} detail="Shared wins count. A missed event ends the streak.">
          <b>{names(eventStreak)}</b> {eventStreak.length > 1 && 'each '}won <b>{eventStreak[0].event_win_streak === 1 ? 'one event' : `${eventStreak[0].event_win_streak} consecutive events`}</b>.
        </Award>
      )}
      {hot.length > 0 && (
        <Award title="Hot Hand" winners={hot}>
          <b>{names(hot)}</b> {hot.length > 1 && 'each '}called <b>{hot[0].longest_win_streak} winners</b> in a row.
        </Award>
      )}
      {cold.length > 0 && (
        <Award title="Biggest Losing Streak" winners={cold}>
          <b>{names(cold)}</b> {cold.length > 1 && 'each '}got <b>{cold[0].longest_losing_streak} pix wrong</b> in a row.
        </Award>
      )}
      {sharp.length > 0 && (
        <Award title="Sharpest Eye" winners={sharp} detail={minimum}>
          <b>{names(sharp)}</b> led the group with <b>{percent(sharp[0].accuracy)}</b> accuracy
          {sharp.length === 1 && ` (${sharp[0].correct_predictions} of ${sharp[0].total_predictions})`}.
        </Award>
      )}
      {sweeps.map(sweep => (
        <Award title="Clean Sweep" key={`sweep-${sweep.event.id}-${sweep.user_id}`}
          winners={[byId(sweep.user_id)]} event={sweep.event}>
          <b>{byId(sweep.user_id).username}</b> went <b>{sweep.correct} for {sweep.correct}</b> on the full card.
          {records.some(record => sameNight(record, sweep)) && ` That matched the season high of ${records[0].points} points.`}
        </Award>
      ))}
      {fights?.sweeps?.length === 0 && <Award title="Clean Sweep">Nobody called every winner on a full card this season.</Award>}
      {fights?.underdog_hunters?.map(hunter => (
        <Award key={hunter.user_id} title="Underdog Hunter" winners={[byId(hunter.user_id)]}>
          <b>{byId(hunter.user_id).username}</b> hit <b>{hunter.wins} of {hunter.attempts}</b> underdog pix for {hunter.points} points.
        </Award>
      ))}
      {awards?.has_previous_season === false && (
        <Award title="Most Improved">This is the first recorded season. Accuracy comparisons start next season.</Award>
      )}
      {improved.length > 0 && (
        <Award title="Most Improved" winners={improved} detail={minimum && `${minimum} in each season`}>
          <b>{names(improved)}</b> gained <b>{improved[0].accuracy_change.toFixed(1)} percentage points</b> in accuracy
          {improved.length === 1 && `, from ${percent(improved[0].previous_accuracy)} to ${percent(improved[0].accuracy)}`}.
        </Award>
      )}
      {(!awards || !fights) && <p role="status">Some season awards are unavailable.</p>}
    </section>
  );
}

function Detail({ title, value, children }) {
  return (
    <div>
      <dt>{title}</dt>
      <dd>{value}{children && <small>{children}</small>}</dd>
    </div>
  );
}

function GroupNight({ title, night }) {
  return (
    <Detail title={title} value={<NightLink event={night.event} />}>
      {night.correct}/{night.pix} correct · {percent(100 * night.correct / night.pix)}
    </Detail>
  );
}

function DeadHeats({ ties, byId }) {
  if (!ties) return null;
  if (!ties.length) return <p>Dead Heat · No events ended in a tie for first.</p>;
  return (
    <details className="tape-ties">
      <summary>
        <span>Dead Heat</span>
        {ties.length} {ties.length === 1 ? 'tie' : 'ties'} for first
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <dl className="tape-details">
        {ties.map(({ event, winners, points }) => (
          <Detail key={event.id} title={<NightLink event={event} />} value={names(winners.map(byId).filter(Boolean))}>
            {points} pts each
          </Detail>
        ))}
      </dl>
    </details>
  );
}

export function GroupHighlights({ recap }) {
  const { players, solo, event_count: events, total_pix: pix, awards, fight_awards: fights } = recap;
  const best = awards?.best_nights ?? [];
  const worst = awards?.worst_nights ?? [];
  const favorites = fights?.favorites ?? [];
  const enemies = fights?.public_enemies ?? [];
  const byId = id => players.find(p => p.user_id === id);
  return (
    <>
      <section>
        <h2 className="app-content-heading">Tale of the Tape</h2>
        <TapeStats stats={[[players.length, 'Players'], [events, 'Events played'], [pix.toLocaleString('en-US'), 'Scored pix']]} />
        {(best.length > 0 || worst.length > 0) && (
          <>
            <dl className="tape-details">
              {best.map(n => <GroupNight key={n.event.id} title="Group’s Best Night" night={n} />)}
              {worst.map(n => <GroupNight key={n.event.id} title="Group’s Worst Night" night={n} />)}
            </dl>
            <small>Group accuracy across cards with at least 4 players and 20 scored pix.</small>
          </>
        )}
        <DeadHeats ties={awards?.dead_heats} byId={byId} />
      </section>
      <PerformanceBonuses recap={recap} byId={byId} />
      {(solo || favorites.length > 0 || enemies.length > 0) && (
        <section className="tape-follies">
          <h2 className="app-content-heading">Fight Night Follies</h2>
          {solo && (
            <Award title="Against the Room" winners={[byId(solo.user_id)]} event={solo.event}>
              Only <b>{byId(solo.user_id).username}</b> {solo.fighter ? `backed ${solo.fighter}` : 'called the winner'}. The other {solo.voters - 1} players got it wrong.
            </Award>
          )}
          <dl className="tape-details">
            {favorites.map(f => (
              <Detail key={f.name} title="Crowd Favorite" value={f.name}>{f.votes} pix in their favor</Detail>
            ))}
            {enemies.map(f => (
              <Detail key={f.name} title="Public Enemy No. 1" value={f.name}>{f.misses} losing pix out of {f.votes}</Detail>
            ))}
          </dl>
        </section>
      )}
    </>
  );
}

function PersonalNight({ title, night }) {
  if (!night) return null;
  return (
    <Detail title={title} value={<NightLink event={{ id: night.event_id, name: night.event_name }} />}>
      {night.total_points} pts · {night.correct_predictions}/{night.total_predictions} correct · {percent(night.accuracy)}
    </Detail>
  );
}

function Rival({ player }) {
  return player && <Link to={`/profile/${encodeURIComponent(player.user_id)}`}>{player.username}</Link>;
}

export function PersonalHighlights({ player, year }) {
  const { loading, error, data, retry } = usePlayerStats(player.user_id, year);
  if (loading) return <p role="status">Loading your season…</p>;
  if (error) return <p role="alert">Couldn’t load your stats. <button onClick={retry}>Try again</button></p>;
  const fighter = data.fighter_insights?.most_trusted_fighter;
  const weight = data.style_insights?.best_weightclass;
  const twin = data.rivalry_insights?.pick_twin;
  const nemesis = data.rivalry_insights?.biggest_nemesis;
  const streak = player.longest_win_streak ?? data.summary.longest_win_streak;
  const change = player.accuracy_change;
  return (
    <>
      <dl className="tape-details tape-personal">
        <PersonalNight title="Best Event" night={data.best_event} />
        <PersonalNight title="Worst Event" night={data.toughest_event} />
        {streak != null && <Detail title="Longest Win Streak" value={`${streak} correct in a row`} />}
        <Detail title="Most Trusted Fighter" value={fighter?.fighter_name || 'No fighter data'}>
          {fighter && `${fighter.correct_picks} of ${fighter.picks} correct`}
        </Detail>
        <Detail title="Pix Twin" value={twin ? <Rival player={twin} /> : 'Not enough shared pix'}>
          {twin && `${twin.same_picks}/${twin.shared_fights} matched · ${percent(twin.overlap_pct)}`}
        </Detail>
        <Detail title="Biggest Nemesis" value={nemesis ? <Rival player={nemesis} /> : 'No qualifying rival'}>
          {nemesis && `They led ${nemesis.times_they_were_right_you_wrong}–${nemesis.you_right_they_wrong} on split pix`}
        </Detail>
        <Detail title="Best Weight Class" value={weight?.weightclass || 'No division data'}>
          {weight && `${weight.correct_predictions}/${weight.total_predictions} correct · ${percent(weight.accuracy)}`}
        </Detail>
        <Detail title="Improvement Over Last Season" value={change == null ? 'No comparison available' : points(change)}>
          {change != null && `${percent(player.previous_accuracy)} in ${year - 1} · ${percent(player.accuracy)} in ${year}`}
        </Detail>
      </dl>
      <Link className="tape-more" to={`/stats/${year}`}>View all {year} stats <ChevronRight size={16} aria-hidden="true" /></Link>
    </>
  );
}
