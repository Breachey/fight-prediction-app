import React, { useEffect, useId, useState } from 'react';
import { CircleAlert, Heart, HeartCrack } from 'lucide-react';
import { API_URL } from '../config';
import { cachedFetchJson } from '../utils/apiCache';
import { fetchWithUserSession } from '../utils/userSession';
import './FighterReactions.css';

function ReactionList({ title, entries, side, ranked, showRanks, emptyMessage }) {
  const headingId = useId();
  const Icon = side === 'liked' ? Heart : HeartCrack;
  const List = ranked ? 'ol' : 'ul';
  const scrollable = !ranked && entries.length > 6;

  return (
    <div className={`fighter-reactions__panel fighter-reactions__panel--${side}`}>
      <h3 id={headingId} className="app-subsection-heading">
        <Icon size={17} aria-hidden="true" />
        {title}
      </h3>
      {entries.length > 0 ? (
        <List
          className="fighter-reactions__list"
          role="list"
          aria-labelledby={headingId}
          tabIndex={scrollable ? 0 : undefined}
          data-scrollable={scrollable || undefined}
        >
          {entries.map((fighter) => {
            const rank = showRanks && entries.findIndex(entry => entry.count === fighter.count) + 1;
            return (
              <li key={fighter.fighter_id} data-leader={rank === 1 || undefined}>
                {showRanks && <strong>{rank}</strong>}
                <span>{fighter.fighter_name}</span>
                {ranked && <b>{fighter.count} {side === 'liked'
                  ? (fighter.count === 1 ? 'like' : 'likes')
                  : (fighter.count === 1 ? 'dislike' : 'dislikes')}</b>}
              </li>
            );
          })}
        </List>
      ) : <p className="fighter-reactions__empty">{emptyMessage}</p>}
    </div>
  );
}

export default function FighterReactions({ profileUserId, period, isOwnProfile = false, seasonRecap = false }) {
  const titleId = useId();
  const ranked = period != null;
  const url = ranked
    ? `${API_URL}/stats/fighter-reactions/${encodeURIComponent(period)}`
    : `${API_URL}/user/${encodeURIComponent(profileUserId)}/fighter-reactions`;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let current = true;
    cachedFetchJson(url, {
      fetcher: fetchWithUserSession,
      fetchOptions: { cache: 'no-store' },
      privateCache: true,
      force: true,
      allowStaleOnError: false,
    })
      .then((data) => {
        if (!Array.isArray(data?.liked) || !Array.isArray(data?.disliked)) throw new Error('Invalid fighter reactions');
        if (current) setResult({ url, attempt, data });
      })
      .catch(() => { if (current) setResult({ url, attempt, error: true }); });
    return () => { current = false; };
  }, [url, attempt]);

  const request = result?.url === url && result.attempt === attempt ? result : null;
  return (
    <section className="fighter-reactions" aria-labelledby={titleId}>
      <header>
        <h2 id={titleId} className={ranked ? 'app-content-heading' : 'app-subsection-heading'}>
          {seasonRecap ? 'Fan Favorites & Foes' : ranked ? 'Community fighter reactions' : 'Fighter preferences'}
        </h2>
        {seasonRecap && request?.data && <p>{request.data.liked.length || request.data.disliked.length
          ? `Top five by likes and dislikes saved in ${period}. Ties share a rank and appear alphabetically.`
          : `No saved likes or dislikes for ${period}.`}</p>}
        {ranked && !seasonRecap && <p>{period === 'all-time'
          ? 'Top five by currently saved likes and dislikes.'
          : `Top five by saved reactions last set in ${period}.`}</p>}
      </header>
      {!request ? (
        <p className="fighter-reactions__state" role="status">Loading fighter reactions…</p>
      ) : request.error ? (
        <div className="fighter-reactions__state fighter-reactions__state--error" role="alert">
          <CircleAlert size={17} aria-hidden="true" />
          <span>Could not load fighter reactions.</span>
          <button type="button" onClick={() => setAttempt((previous) => previous + 1)}>Try again</button>
        </div>
      ) : seasonRecap && !request.data.liked.length && !request.data.disliked.length ? null : (
        <>
          <div className="fighter-reactions__grid">
            <ReactionList
              title={seasonRecap ? 'Most Favorited Fighter' : ranked ? 'Most liked fighters' : 'Favorite fighters'}
              showRanks={seasonRecap}
              entries={request.data.liked}
              side="liked"
              ranked={ranked}
              emptyMessage="No fighters liked yet."
            />
            <ReactionList
              title={seasonRecap ? 'Most Disliked Fighter' : ranked ? 'Most disliked fighters' : 'Disliked fighters'}
              showRanks={seasonRecap}
              entries={request.data.disliked}
              side="disliked"
              ranked={ranked}
              emptyMessage="No fighters disliked yet."
            />
          </div>
          {isOwnProfile && !request.data.liked.length && !request.data.disliked.length && (
            <p className="fighter-reactions__hint">Open a fight’s details and use Your take to like or dislike a fighter.</p>
          )}
        </>
      )}
    </section>
  );
}
