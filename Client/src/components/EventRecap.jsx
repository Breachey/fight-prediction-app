import React from 'react';
import { Trophy, Zap } from 'lucide-react';
import EventFightReplay from './EventFightReplay';
import SquidAvatar from './SquidAvatar';
import './EventRecap.css';

const STANDOUT_AWARDS = [
  'perfect_card',
  'final_fight_leap',
  'biggest_upset',
  'contrarian_call',
  'perfect_main_card',
  'second_half_surge',
];

const PLACES = { 1: '1st', 2: '2nd', 3: '3rd' };

function PodiumEntry({ entry }) {
  const isLeader = entry.place === 1;
  const art = isLeader ? entry.playercard?.image_url : null;

  return (
    <li className={`event-recap__podium-entry${isLeader ? ' event-recap__podium-entry--first' : ''}`}>
      {art && <img className="event-recap__podium-art" src={art} alt="" loading="lazy" decoding="async" />}
      <div className="event-recap__player">
        <span className="event-recap__avatar" aria-hidden="true">
          <SquidAvatar config={entry.avatar_config} animated={false} />
        </span>
        <div className="event-recap__identity">
          <span className="event-recap__place">
            {isLeader && <Trophy size={14} aria-hidden="true" />}
            {PLACES[entry.place] || entry.place} place
          </span>
          <strong className="event-recap__player-name">{entry.username}</strong>
        </div>
      </div>
      <div className="event-recap__score">
        <strong>{entry.total_points} <span>pts</span></strong>
        <small>{entry.correct_predictions}/{entry.total_predictions} correct</small>
      </div>
    </li>
  );
}

function EventRecap({ recap, isLoading = false, error = '', onRetry }) {
  const awards = recap.awards || [];
  const featuredAward = STANDOUT_AWARDS.map((id) => awards.find((award) => award.id === id)).find(Boolean) || awards[0];
  const remainingAwards = awards.filter((award) => award !== featuredAward);
  const eventName = recap.event?.name || 'Event recap';
  const { participant_count: playerCount, completed_fight_count: fightCount } = recap;
  const tiedLeaders = recap.winners?.length > 1 ? recap.winners.map((entry) => entry.username).join(', ') : '';

  return (
    <section className="event-recap" aria-labelledby="event-recap-title" aria-busy={isLoading}>
      <header className="event-recap__header">
        <h2 id="event-recap-title" className="app-content-heading">{eventName}</h2>
        <p className="event-recap__meta">
          {playerCount} {playerCount === 1 ? 'player' : 'players'} · {fightCount} {fightCount === 1 ? 'fight' : 'fights'}
        </p>
      </header>

      {error && (
        <div className="event-recap__inline-error" role="alert">
          <span>{error} Showing the last recap we loaded.</span>
          <button type="button" onClick={onRetry}>Retry</button>
        </div>
      )}

      <div className={`event-recap__body${featuredAward ? ' event-recap__body--with-moment' : ''}`}>
        <section className="event-recap__standings" aria-labelledby="event-recap-podium-title">
          <h3 id="event-recap-podium-title" className="app-subsection-heading">Podium</h3>
          <ol className="event-recap__podium">
            {recap.podium.map((entry) => <PodiumEntry key={entry.user_id} entry={entry} />)}
          </ol>
          {tiedLeaders && <p className="event-recap__tie">Tied on points: {tiedLeaders}</p>}
        </section>

        {featuredAward && (
          <section className="event-recap__moment" aria-labelledby="event-recap-moment-title">
            <h3 id="event-recap-moment-title" className="app-subsection-heading">Moment of the night</h3>
            <article className="event-recap__featured">
              <div className="event-recap__featured-head">
                <h4><Zap size={17} aria-hidden="true" />{featuredAward.title}</h4>
                {featuredAward.value && <strong className="event-recap__featured-value">{featuredAward.value}</strong>}
              </div>
              <div className="event-recap__featured-copy">
                <p className="event-recap__featured-headline">{featuredAward.headline}</p>
                <p className="event-recap__detail">{featuredAward.detail}</p>
              </div>
            </article>
          </section>
        )}
      </div>

      {!!recap.fight_replay?.fights?.length && <EventFightReplay replay={recap.fight_replay} />}

      {remainingAwards.length > 0 && (
        <section className="event-recap__awards" aria-labelledby="event-recap-awards-title">
          <h3 id="event-recap-awards-title" className="app-subsection-heading">Night awards</h3>
          <ul className="event-recap__award-list">
            {remainingAwards.map((award) => (
              <li key={award.id} className="event-recap__award">
                <div className="event-recap__award-copy">
                  <h4>{award.title}</h4>
                  <p className="event-recap__award-headline">{award.headline}</p>
                  <p className="event-recap__detail">{award.detail}</p>
                </div>
                {award.value && <span className="event-recap__award-value">{award.value}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

export default EventRecap;
