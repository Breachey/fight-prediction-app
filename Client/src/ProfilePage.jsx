import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, CircleAlert, Pencil } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { API_URL } from './config';
import FighterReactions from './components/FighterReactions';
import SeasonTitles from './components/SeasonTitles';
import PlayerCard from './components/PlayerCard';
import PlayerCardSelector from './components/PlayerCardSelector';
import { cachedFetchJson } from './utils/apiCache';
import './ProfilePage.css';

const AvatarCustomizer = lazy(() => import('./components/AvatarCustomizer'));

function formatAccountAge(createdAt) {
  if (!createdAt) return '';
  const created = new Date(createdAt);
  const days = Math.floor((Date.now() - created.getTime()) / 86400000);
  if (!Number.isFinite(days) || days < 0) return '';

  const months = Math.floor(days / 30.44);
  if (months >= 12) return `Member since ${created.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`;
  if (months > 0) return `Member for ${months} month${months === 1 ? '' : 's'}`;
  if (days > 0) return `Member for ${days} day${days === 1 ? '' : 's'}`;
  return 'Joined today';
}

function useProfileResource(path, cacheKey) {
  const [request, setRequest] = useState(null);
  const sequence = useRef(0);

  const load = useCallback(async (force = false) => {
    if (!path) return;
    const requestId = ++sequence.current;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    setRequest((previous) => ({
      cacheKey,
      data: previous?.cacheKey === cacheKey ? previous.data : null,
      loading: true,
      error: '',
    }));

    try {
      const data = await cachedFetchJson(`${API_URL}${path}`, {
        cacheKey,
        ttlMs: 120000,
        force,
        privateCache: true,
        fetchOptions: { signal: controller.signal },
      });
      if (requestId === sequence.current) {
        setRequest({ cacheKey, data, loading: false, error: '' });
      }
    } catch (error) {
      if (requestId === sequence.current) {
        const message = error?.name === 'AbortError' ? 'timeout'
          : error?.message === 'Request failed with status 404' ? 'not-found'
          : 'failed';
        setRequest((previous) => ({ ...previous, loading: false, error: message }));
      }
    } finally {
      clearTimeout(timeout);
    }
  }, [cacheKey, path]);

  useEffect(() => {
    // Shared pending requests keep their own timeout and can be reused on remount.
    void load();
    return () => { sequence.current += 1; };
  }, [load]);

  const update = (fields) => {
    setRequest((previous) => previous?.cacheKey === cacheKey && previous.data
      ? { ...previous, data: { ...previous.data, ...fields } }
      : previous);
  };
  const current = request?.cacheKey === cacheKey ? request : null;
  return { data: current?.data, error: current?.error, loading: Boolean(path && (!current || current.loading)), load, update };
}

function ProfileError({ message, onRetry }) {
  return (
    <div className="profile-feedback profile-feedback--error" role="alert">
      <CircleAlert size={18} aria-hidden="true" />
      <span>{message}</span>
      {onRetry && <button type="button" className="profile-action" onClick={onRetry}>Try again</button>}
    </div>
  );
}

function ProfileAvatarEditor({ userId, value, onChange }) {
  const [hasOpened, setHasOpened] = useState(false);

  return (
    <details className="profile-avatar-panel" onToggle={(event) => {
      if (event.currentTarget.open) setHasOpened(true);
    }}>
      <summary className="profile-avatar-toggle">
        <span className="app-subsection-heading">Avatar</span>
        <span className="profile-avatar-toggle__action">
          <Pencil size={15} aria-hidden="true" />
          Edit avatar
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </summary>
      {hasOpened && (
        <Suspense fallback={<p className="profile-feedback" role="status">Loading avatar editor…</p>}>
          <AvatarCustomizer userId={userId} value={value} onChange={onChange} />
        </Suspense>
      )}
    </details>
  );
}

function ProfileRivalry({ type, rival, title, emptyText, children }) {
  const preview = rival && (
    <PlayerCard
      username={rival.username}
      playercard={rival.playercard}
      avatarConfig={rival.avatar_config}
      size="medium"
      reaction={type === 'nemesis' ? 'nemesis' : 'twin'}
    >
      {rival.user_id != null && <ChevronRight size={17} aria-hidden="true" />}
    </PlayerCard>
  );

  return (
    <article className={`profile-rivalry profile-rivalry--${type}`}>
      <h3 className="app-subsection-heading">{title}</h3>
      {rival ? (
        <>
          {rival.user_id != null ? (
            <Link className="profile-rivalry__link" to={`/profile/${encodeURIComponent(rival.user_id)}`} aria-label={`View ${rival.username}'s profile`}>
              {preview}
            </Link>
          ) : preview}
          <p>{children}</p>
        </>
      ) : <p>{emptyText}</p>}
    </article>
  );
}

function ProfilePage({ user: loggedInUser }) {
  const { user_id: routeUserId } = useParams();
  const userId = routeUserId || loggedInUser?.user_id;
  const encodedId = userId != null ? encodeURIComponent(userId) : '';
  const seasonYear = new Date().getFullYear();
  const profile = useProfileResource(
    loggedInUser && encodedId ? `/user/by-id/${encodedId}` : null,
    `profile:${userId}:v3`,
  );
  const rivalries = useProfileResource(
    loggedInUser && encodedId ? `/user/${encodedId}/highlights/${seasonYear}` : null,
    `profile-rivalries:${userId}:${seasonYear}:v3`,
  );
  const current = profile.data;
  const profileId = current?.user_id ?? userId;
  const isOwnProfile = Boolean(current && String(profileId) === String(loggedInUser?.user_id));
  const membership = formatAccountAge(current?.created_at);
  const nemesis = rivalries.data?.rivalry_insights?.biggest_nemesis;
  const twin = rivalries.data?.rivalry_insights?.pick_twin;
  const profileError = profile.error === 'not-found' ? 'This player profile could not be found.'
    : profile.error === 'timeout' ? 'Loading the profile timed out.'
    : 'The profile could not be loaded.';
  const rivalryError = rivalries.error === 'timeout' ? 'Loading rivalries timed out.' : 'Rivalries could not be loaded.';

  return (
    <div className="profile-page">
      <header className="profile-page__header">
        <h1 className="app-page-heading">Profile</h1>
        {membership && <p>{membership}</p>}
      </header>

      {!loggedInUser || !encodedId ? (
        <ProfileError message="Sign in to view player profiles." />
      ) : !current && profile.loading ? (
        <div className="profile-page__loading" role="status">
          <span className="sr-only">Loading profile…</span>
        </div>
      ) : !current ? (
        <ProfileError message={profileError} onRetry={() => { void profile.load(true); }} />
      ) : (
        <>
          {profile.error && <ProfileError message={profileError} onRetry={() => { void profile.load(true); }} />}

          <section className="profile-card-panel" aria-labelledby="profile-player-card">
            <h2 id="profile-player-card" className="sr-only">Player card</h2>
            <div className="profile-card-preview">
              <PlayerCard username={current.username} playercard={current.playercards}
                avatarConfig={current.avatar_config ?? null} size="large" isCurrentUser={isOwnProfile}>
                {current.season_win_count > 0 && <SeasonTitles player={current} />}
              </PlayerCard>
            </div>
            {isOwnProfile ? (
              <PlayerCardSelector
                key={profileId}
                currentPlayercard={current.playercards}
                currentPlayercardId={current.playercards?.id ?? current.selected_playercard_id}
                userId={profileId}
                onChange={(playercard, selectedId) => profile.update({ playercards: playercard, selected_playercard_id: selectedId ?? null })}
              />
            ) : <p className="profile-card-caption">{current.playercards?.name || 'Default card'}</p>}
          </section>

          {isOwnProfile && (
            <ProfileAvatarEditor
              key={profileId}
              userId={profileId}
              value={current.avatar_config}
              onChange={(avatarConfig) => profile.update({ avatar_config: avatarConfig })}
            />
          )}

          <FighterReactions key={`fighter-reactions:${profileId}`} profileUserId={profileId} isOwnProfile={isOwnProfile} />

          <section className="profile-rivalries" aria-labelledby="profile-rivalries-title">
            <div className="profile-rivalries__heading">
              <h2 id="profile-rivalries-title" className="app-subsection-heading">Season rivalries</h2>
              <span>{seasonYear}</span>
            </div>
            {rivalries.loading && !rivalries.data && (
              <p className="profile-feedback" role="status">Loading rivalry insights…</p>
            )}
            {rivalries.error && (
              <ProfileError message={rivalryError} onRetry={() => { void rivalries.load(true); }} />
            )}
            {rivalries.data && (
              <div className="profile-rivalries__grid">
                <ProfileRivalry type="nemesis" title="Biggest nemesis" rival={nemesis} emptyText="No qualifying nemesis this season.">
                  {nemesis?.times_they_were_right_you_wrong} swing fights
                  {nemesis?.shared_fights > 0 && ` over ${nemesis.shared_fights} shared fights`}
                </ProfileRivalry>
                <ProfileRivalry type="twin" title="Pix twin" rival={twin} emptyText="More shared pix will help find a pix twin.">
                  {Number(twin?.overlap_pct || 0).toFixed(2)}% overlap
                  {twin?.shared_fights > 0 && ` across ${twin.shared_fights} shared pix`}
                </ProfileRivalry>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default ProfilePage;
