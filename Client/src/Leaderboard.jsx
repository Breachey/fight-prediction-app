import React, { useEffect, useState, useCallback, useRef } from 'react';
import { ChevronDown, ChevronUp, Crown, RotateCw, Trophy } from 'lucide-react';
import { API_URL } from './config';
import { cachedFetchJson } from './utils/apiCache';
import { getEventLiveStateChanges, shouldPollEventLeaderboard } from './utils/pollingPolicy';
import { fetchWithUserSession } from './utils/userSession';
import SquidAvatar from './components/SquidAvatar';
import EventFriendComparison from './components/EventFriendComparison';
import './Leaderboard.css';

const EVENT_STATE_REFRESH_INTERVAL_MS = 15000;
const AVATAR_SCROLL_IDLE_MS = 160;
const AVATAR_VISIBILITY_MARGIN = '160px 0px';
const DENSE_AVATAR_MOBILE_QUERY = '(max-width: 768px), (pointer: coarse)';
const LEADERBOARD_PERIODS = [
  { id: 'event', label: 'Event', empty: 'No picks have been made on this card yet.' },
  { id: 'season', label: 'Season', empty: 'No picks have been made this season yet.' },
  { id: 'overall', label: 'All Time', empty: 'No picks have been made yet.' },
  { id: '2025', label: '2025', empty: 'There are no picks from the 2025 season.' },
];

function Leaderboard({ eventId, currentUser, currentUserId, refreshToken = 0, isEventComplete = false, showAIUsers = false, focusKey }) {
  const [boards, setBoards] = useState({});
  const boardRequestsRef = useRef(new Map());
  const [eventComparison, setEventComparison] = useState(null);
  const [selectedFriendId, setSelectedFriendId] = useState('');
  const [isComparisonLoading, setIsComparisonLoading] = useState(false);
  const [comparisonError, setComparisonError] = useState('');
  const showBots = showAIUsers;
  // Which leaderboard is currently selected ('event' or 'overall' or 'season' or '2025')
  const [selectedLeaderboard, setSelectedLeaderboard] = useState(eventId ? 'event' : 'overall');
  const [rivalryMarkers, setRivalryMarkers] = useState({ pickTwinUserId: null, nemesisUserId: null });
  const lastAppliedRefreshTokenRef = useRef(refreshToken);
  const lastFocusRefreshRef = useRef(0);
  const activeComparisonEventIdRef = useRef(eventId);
  const activeComparisonFriendIdRef = useRef('');
  const comparisonRequestIdRef = useRef(0);
  const eventLiveStateRef = useRef(null);
  const eventStateRefreshInFlightRef = useRef(false);
  const containerRef = useRef(null);

  const getEndpoint = useCallback((type) => {
    if (type === 'event') {
      return eventId ? `${API_URL}/events/${eventId}/leaderboard` : null;
    }
    if (type === 'overall') {
      return `${API_URL}/leaderboard`;
    }
    if (type === 'season') {
      const referenceParam = eventId ? `?reference_event_id=${encodeURIComponent(eventId)}` : '';
      return `${API_URL}/leaderboard/season${referenceParam}`;
    }
    if (type === '2025') {
      return `${API_URL}/leaderboard/2025`;
    }
    return null;
  }, [eventId]);

  const board = boards[getEndpoint(selectedLeaderboard)];
  const isLoading = !board?.data && !board?.error;
  const isRefreshing = Boolean(board?.isRefreshing);

  useEffect(() => {
    if (!focusKey) return undefined;
    const frame = window.requestAnimationFrame(() => containerRef.current?.scrollIntoView({ block: 'start' }));
    return () => window.cancelAnimationFrame(frame);
  }, [focusKey]);

  const fetchLeaderboard = useCallback(async (type, { force = false, manual = false } = {}) => {
    const endpoint = getEndpoint(type);
    if (!endpoint) return;

    // Key responses by endpoint so a slow request can't replace the newly selected board.
    const request = Symbol();
    boardRequestsRef.current.set(endpoint, request);
    const isLatest = () => boardRequestsRef.current.get(endpoint) === request;
    if (manual) {
      setBoards(previous => ({
        ...previous,
        [endpoint]: { ...previous[endpoint], isRefreshing: true },
      }));
    }

    try {
      const data = await cachedFetchJson(endpoint, {
        cacheKey: `leaderboard:${endpoint}`,
        ttlMs: type === 'event' ? EVENT_STATE_REFRESH_INTERVAL_MS : 60000,
        force,
        allowStaleOnError: !manual,
        staleWhileRevalidate: !force,
        fetchOptions: { cache: 'no-store' },
      });
      if (isLatest()) setBoards(previous => ({ ...previous, [endpoint]: { data: data || [] } }));
    } catch (error) {
      console.error(`Error fetching ${type} leaderboard:`, error);
      if (isLatest()) {
        setBoards(previous => ({
          ...previous,
          [endpoint]: { data: previous[endpoint]?.data, error: true },
        }));
      }
    } finally {
      if (isLatest()) boardRequestsRef.current.delete(endpoint);
    }
  }, [getEndpoint]);

  const fetchEventComparison = useCallback(async ({ friendUserId = '', force = false } = {}) => {
    if (!eventId || !currentUserId) return;
    const requestedEventId = eventId;
    const requestedFriendId = friendUserId ? String(friendUserId) : '';
    const requestId = comparisonRequestIdRef.current + 1;
    comparisonRequestIdRef.current = requestId;
    setIsComparisonLoading(true);
    setComparisonError('');

    const friendParam = requestedFriendId
      ? `?friend_user_id=${encodeURIComponent(requestedFriendId)}`
      : '';
    const endpoint = `${API_URL}/events/${requestedEventId}/friend-comparison${friendParam}`;
    try {
      const comparison = await cachedFetchJson(endpoint, {
        cacheKey: `event-friend-comparison:${currentUserId}:${requestedEventId}:${requestedFriendId || 'default'}`,
        ttlMs: isEventComplete ? 60000 : EVENT_STATE_REFRESH_INTERVAL_MS,
        force,
        allowStaleOnError: true,
        staleWhileRevalidate: !force,
        privateCache: true,
        fetcher: fetchWithUserSession,
        fetchOptions: { cache: 'no-store' },
      });
      if (
        comparisonRequestIdRef.current !== requestId ||
        String(activeComparisonEventIdRef.current) !== String(requestedEventId)
      ) return;
      setEventComparison(comparison || null);
      const resolvedFriendId = comparison?.selected_friend?.user_id
        ? String(comparison.selected_friend.user_id)
        : '';
      activeComparisonFriendIdRef.current = resolvedFriendId;
      if (requestedFriendId) setSelectedFriendId(resolvedFriendId);
    } catch (comparisonFetchError) {
      console.error('Error fetching event friend comparison:', comparisonFetchError);
      if (
        comparisonRequestIdRef.current === requestId &&
        String(activeComparisonEventIdRef.current) === String(requestedEventId)
      ) {
        setComparisonError('The friend comparison could not be loaded.');
      }
    } finally {
      if (
        comparisonRequestIdRef.current === requestId &&
        String(activeComparisonEventIdRef.current) === String(requestedEventId)
      ) {
        setIsComparisonLoading(false);
      }
    }
  }, [currentUserId, eventId, isEventComplete]);

  const refreshEventLiveState = useCallback(async () => {
    if (!eventId || eventStateRefreshInFlightRef.current) return;

    const requestedEventId = eventId;
    eventStateRefreshInFlightRef.current = true;
    try {
      const incomingState = await cachedFetchJson(`${API_URL}/events/${requestedEventId}/live-state?include_predictions=1`, {
        cacheKey: `event-live-state:${requestedEventId}:with-predictions`,
        force: true,
        allowStaleOnError: false,
        privateCache: true,
        fetcher: fetchWithUserSession,
        fetchOptions: { cache: 'no-store' },
      });
      if (String(activeComparisonEventIdRef.current) !== String(requestedEventId)) return;

      const previousState = eventLiveStateRef.current;
      eventLiveStateRef.current = incomingState;
      const changes = getEventLiveStateChanges(previousState, incomingState);

      if (changes.cardChanged || changes.resultsChanged) {
        fetchLeaderboard('event', { force: true });
      }
      if (changes.cardChanged || changes.resultsChanged || changes.predictionsChanged) {
        fetchEventComparison({
          friendUserId: activeComparisonFriendIdRef.current,
          force: true,
        });
      }
    } catch (liveStateError) {
      console.warn('Event state refresh failed:', liveStateError);
    } finally {
      eventStateRefreshInFlightRef.current = false;
    }
  }, [eventId, fetchEventComparison, fetchLeaderboard]);

  // Reset selected leaderboard if eventId changes
  useEffect(() => {
    activeComparisonEventIdRef.current = eventId;
    activeComparisonFriendIdRef.current = '';
    eventLiveStateRef.current = null;
    comparisonRequestIdRef.current += 1;
    setSelectedLeaderboard(eventId ? 'event' : 'overall');
    setEventComparison(null);
    setSelectedFriendId('');
    setComparisonError('');
  }, [eventId]);

  useEffect(() => {
    if (selectedLeaderboard !== 'event' || !eventId || !currentUserId) return;
    fetchEventComparison({ friendUserId: activeComparisonFriendIdRef.current });
  }, [currentUserId, eventId, fetchEventComparison, selectedLeaderboard]);

  const handleFriendChange = (friendUserId) => {
    const normalizedFriendId = String(friendUserId || '');
    activeComparisonFriendIdRef.current = normalizedFriendId;
    setSelectedFriendId(normalizedFriendId);
    fetchEventComparison({ friendUserId: normalizedFriendId, force: true });
  };

  const handleManualRefresh = () => {
    fetchLeaderboard(selectedLeaderboard, { force: true, manual: true });
    if (selectedLeaderboard === 'event') {
      fetchEventComparison({
        friendUserId: activeComparisonFriendIdRef.current,
        force: true,
      });
    }
  };

  // Poll compact event revisions and refresh larger payloads only when they change.
  useEffect(() => {
    fetchLeaderboard(selectedLeaderboard);
    if (selectedLeaderboard !== 'event' || isEventComplete) return undefined;
    refreshEventLiveState();
    const refreshInterval = setInterval(() => {
      if (shouldPollEventLeaderboard({
        selectedLeaderboard,
        isEventComplete: isEventComplete || Boolean(eventLiveStateRef.current?.all_fights_resolved),
        visibilityState: document.visibilityState,
      })) {
        refreshEventLiveState();
      }
    }, EVENT_STATE_REFRESH_INTERVAL_MS);
    return () => clearInterval(refreshInterval);
  }, [selectedLeaderboard, fetchLeaderboard, isEventComplete, refreshEventLiveState]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastFocusRefreshRef.current < 60000) return;
      lastFocusRefreshRef.current = now;
      if (selectedLeaderboard === 'event' && !isEventComplete) {
        refreshEventLiveState();
      } else {
        fetchLeaderboard(selectedLeaderboard, { force: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [fetchLeaderboard, isEventComplete, refreshEventLiveState, selectedLeaderboard]);

  useEffect(() => {
    if (refreshToken === lastAppliedRefreshTokenRef.current) {
      return;
    }

    lastAppliedRefreshTokenRef.current = refreshToken;
    fetchLeaderboard(selectedLeaderboard, {
      force: true,
      manual: true
    });
    if (selectedLeaderboard === 'event') {
      fetchEventComparison({
        friendUserId: activeComparisonFriendIdRef.current,
        force: true,
      });
    }
  }, [refreshToken, selectedLeaderboard, fetchEventComparison, fetchLeaderboard]);

  useEffect(() => {
    let cancelled = false;
    const loadRivalries = async () => {
      if (!currentUserId) {
        setRivalryMarkers({ pickTwinUserId: null, nemesisUserId: null });
        return;
      }
      const seasonYear = new Date().getFullYear();
      try {
        const highlights = await cachedFetchJson(
          `${API_URL}/user/${encodeURIComponent(currentUserId)}/highlights/${seasonYear}`,
          { ttlMs: 120000, cacheKey: `rivalry-markers:${currentUserId}:${seasonYear}` }
        );
        if (cancelled) return;
        setRivalryMarkers({
          pickTwinUserId: highlights?.rivalry_insights?.pick_twin?.user_id
            ? String(highlights.rivalry_insights.pick_twin.user_id)
            : null,
          nemesisUserId: highlights?.rivalry_insights?.biggest_nemesis?.user_id
            ? String(highlights.rivalry_insights.biggest_nemesis.user_id)
            : null
        });
      } catch {
        if (!cancelled) {
          setRivalryMarkers({ pickTwinUserId: null, nemesisUserId: null });
        }
      }
    };
    loadRivalries();
    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    if (window.matchMedia?.(DENSE_AVATAR_MOBILE_QUERY).matches) return undefined;

    const avatarHosts = [...container.querySelectorAll('.leaderboard-squid-avatar')];
    const setAvatarMotion = (host, active) => {
      const avatar = host.querySelector('.squid-avatar--motion-gated');
      avatar?.classList.toggle('squid-avatar--motion-active', active);
    };

    if (typeof IntersectionObserver !== 'function') {
      avatarHosts.forEach((host) => setAvatarMotion(host, true));
      return undefined;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => setAvatarMotion(entry.target, entry.isIntersecting));
    }, {
      rootMargin: AVATAR_VISIBILITY_MARGIN,
      threshold: 0.01,
    });

    avatarHosts.forEach((host) => observer.observe(host));
    return () => observer.disconnect();
  }, [board?.data, selectedLeaderboard, showBots]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof IntersectionObserver !== 'function') return undefined;
    const streakLayers = container.querySelectorAll('.leaderboard-card__streak');
    if (!streakLayers.length) return undefined;

    const observer = new IntersectionObserver((entries) => {
      for (const { target, intersectionRatio } of entries) {
        target.toggleAttribute('data-in-view', intersectionRatio >= 0.25);
      }
    }, { threshold: 0.25 });
    streakLayers.forEach(layer => observer.observe(layer));

    const syncVisibility = () => {
      container.toggleAttribute('data-page-hidden', document.visibilityState !== 'visible');
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [board?.data, selectedLeaderboard, showBots]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    if (window.matchMedia?.(DENSE_AVATAR_MOBILE_QUERY).matches) return undefined;

    let scrollIdleTimer;
    let animationFrame;
    let isScrolling = false;

    const syncMotionState = () => {
      animationFrame = undefined;
      const shouldPause = isScrolling || document.visibilityState !== 'visible';
      container.toggleAttribute('data-avatar-motion-paused', shouldPause);
    };

    const scheduleMotionSync = () => {
      if (animationFrame) return;
      animationFrame = window.requestAnimationFrame(syncMotionState);
    };

    const handleScroll = () => {
      isScrolling = true;
      scheduleMotionSync();
      window.clearTimeout(scrollIdleTimer);
      scrollIdleTimer = window.setTimeout(() => {
        isScrolling = false;
        scheduleMotionSync();
      }, AVATAR_SCROLL_IDLE_MS);
    };

    const handleVisibility = () => scheduleMotionSync();
    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    syncMotionState();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearTimeout(scrollIdleTimer);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      container.removeAttribute('data-avatar-motion-paused');
    };
  }, []);

  const period = LEADERBOARD_PERIODS.find(({ id }) => id === selectedLeaderboard);
  const entries = (board?.data || [])
    .filter(entry => showBots || !entry.is_bot)
    .sort((a, b) => (Number(b.total_points) || 0) - (Number(a.total_points) || 0));
  const fightCount = Math.max(0, ...entries.map(entry => Number(entry.total_predictions) || 0));
  const eventCount = selectedLeaderboard === 'event'
    ? 0
    : Math.max(0, ...entries.map(entry => Number(entry.events_played) || 0));

  return (
    <section ref={containerRef} className="leaderboard-container" aria-labelledby="leaderboard-title">
      <header className="leaderboard-header">
        <div className="leaderboard-header__title">
          <h1 id="leaderboard-title" className="app-page-heading">Leaderboard</h1>
          <button
            type="button"
            className="leaderboard-refresh"
            onClick={handleManualRefresh}
            disabled={isLoading || isRefreshing}
            aria-label="Refresh leaderboard"
            title="Refresh leaderboard"
          >
            <RotateCw className={isRefreshing ? 'is-spinning' : undefined} size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="leaderboard-toggle-group" role="group" aria-label="Leaderboard period">
          {LEADERBOARD_PERIODS.filter(({ id }) => id !== 'event' || eventId).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className="leaderboard-toggle-button"
              aria-pressed={selectedLeaderboard === id}
              onClick={() => setSelectedLeaderboard(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div>
        {isRefreshing && <span className="sr-only" role="status">Refreshing standings…</span>}
        {board?.error && (
          <div className="leaderboard-state leaderboard-state--error" role="alert">
            <span>{board.data ? 'Couldn’t update the standings. Showing the last loaded picks.' : 'Couldn’t load the standings.'}</span>
            <button type="button" onClick={handleManualRefresh} disabled={isRefreshing}>Try again</button>
          </div>
        )}
        {isLoading && <LeaderboardSkeleton />}
        {board?.data && (entries.length ? (
          <>
            <div className="leaderboard-columns leaderboard-grid">
              <span aria-hidden="true">Rank</span>
              <span>
                <span aria-hidden="true">Player</span>
                <span className="leaderboard-columns__meta">
                  {fightCount} {fightCount === 1 ? 'fight' : 'fights'}
                  {eventCount > 0 && ` · ${eventCount} ${eventCount === 1 ? 'event' : 'events'}`}
                </span>
              </span>
              <span aria-hidden="true">Points</span>
            </div>
            <ol className="leaderboard-list" role="list" aria-label={`${period.label} standings`}>
              {entries.map((entry, index) => (
                <LeaderboardCard
                  key={entry.user_id ?? entry.username}
                  entry={entry}
                  index={index}
                  isCurrentUser={currentUserId != null && entry.user_id != null
                    ? String(entry.user_id) === String(currentUserId)
                    : entry.username === currentUser}
                  isPickTwin={rivalryMarkers.pickTwinUserId === String(entry.user_id)}
                  isNemesis={rivalryMarkers.nemesisUserId === String(entry.user_id)}
                  showBots={showBots}
                  showPointsChange={selectedLeaderboard !== 'event'}
                />
              ))}
            </ol>
          </>
        ) : (
          <p className="leaderboard-state" role="status">
            {board.data.length ? 'No human picks in this period yet.' : period.empty}
          </p>
        ))}
      </div>

      {selectedLeaderboard === 'event' && eventId && board?.data && (
        <EventFriendComparison
          comparison={eventComparison}
          isLoading={isComparisonLoading}
          error={comparisonError}
          selectedFriendId={selectedFriendId}
          onFriendChange={handleFriendChange}
          onRetry={() => {
            void fetchEventComparison({ friendUserId: selectedFriendId, force: true });
          }}
        />
      )}
      <details className="leaderboard-points-explainer">
        <summary>How the points work <ChevronDown size={16} aria-hidden="true" /></summary>
        <ul>
          <li>Only correct picks earn points.</li>
          <li>A correct favorite at <code>-200</code> earns <code>2</code> points.</li>
          <li>A correct underdog at <code>+150</code> earns <code>3</code> points.</li>
          <li>When odds are missing, a correct pick earns <code>1</code> point.</li>
          <li>Earn <code>+1</code> after 3 straight correct picks and another <code>+1</code> after 5 in the same event.</li>
          <li>A perfect main card earns an extra <code>+2</code> points.</li>
        </ul>
        <p>Your total includes points from correct picks and any event bonuses.</p>
      </details>
    </section>
  );
}

function LeaderboardSkeleton() {
  return (
    <div className="leaderboard-skeleton" role="status">
      <span className="sr-only">Loading standings…</span>
      {[0, 1, 2].map(index => (
        <div key={index} className="leaderboard-grid leaderboard-card" aria-hidden="true">
          <span /><span /><span />
        </div>
      ))}
    </div>
  );
}

function LeaderboardCard({ entry, index, isCurrentUser, isPickTwin, isNemesis, showBots, showPointsChange }) {
  const art = entry.playercard?.image_url;
  const crownCount = Number(showBots ? entry.event_win_count : (entry.event_win_count_human ?? entry.event_win_count)) || 0;
  const streakCount = Number(entry.streak?.count) || 0;
  const isWinningStreak = entry.streak?.type === 'win';
  const isHeatingUp = isWinningStreak && streakCount >= 3;
  const isLosingStreak = entry.streak?.type === 'loss' && streakCount >= 2;
  const rankChange = Number(entry.rank_change) || 0;
  const pointsChange = Number(entry.points_change) || 0;
  const accuracy = Number.parseFloat(entry.accuracy);
  const rankLabel = index === 0 ? 'Champion' : `Rank ${index}`;
  const podium = ['gold', 'silver', 'bronze'][index];

  return (
    <li
      className={`leaderboard-card leaderboard-grid${isCurrentUser ? ' leaderboard-card--you' : ''}`}
      data-podium={podium}
    >
      <div className="leaderboard-card__skin" aria-hidden="true">
        {art && <img src={art} alt="" loading={index < 3 ? 'eager' : 'lazy'} decoding="async" />}
      </div>
      {(isHeatingUp || isLosingStreak) && (
        <div className={`leaderboard-card__streak leaderboard-card__${isHeatingUp ? 'sparks' : 'flurries'}`} aria-hidden="true">
          <span /><span /><span /><span />
        </div>
      )}
      <div className="leaderboard-card__rank">
        <span title={rankLabel}>
          <span className="sr-only">{rankLabel}</span>
          <span aria-hidden="true">{index === 0 ? 'C' : index}</span>
        </span>
        {rankChange !== 0 && (
          <span className="leaderboard-card__movement" data-direction={rankChange > 0 ? 'up' : 'down'}>
            <span className="sr-only">{rankChange > 0 ? 'Moved up' : 'Moved down'} {Math.abs(rankChange)} {Math.abs(rankChange) === 1 ? 'place' : 'places'}</span>
            {rankChange > 0 ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
            <span aria-hidden="true">{Math.abs(rankChange)}</span>
          </span>
        )}
      </div>
      <div className="leaderboard-card__player">
        <span className={`leaderboard-squid-avatar squid-avatar-dense-host${isCurrentUser ? ' squid-avatar-dense-host--current' : ''}`}>
          <SquidAvatar
            config={entry.avatar_config}
            className="squid-avatar--dense squid-avatar--motion-gated"
            title={`${entry.username} avatar`}
            animated
            reaction={isNemesis ? 'nemesis' : isPickTwin ? 'twin' : null}
          />
        </span>
        <div className="leaderboard-card__identity">
          <strong>{entry.username}</strong>
          <div className="leaderboard-card__badges">
            {isCurrentUser && <span className="leaderboard-card__badge is-you">You</span>}
            {entry.is_bot && <span className="leaderboard-card__badge">AI</span>}
            {streakCount >= 2 && (
              <span className={`leaderboard-card__badge ${isWinningStreak ? 'is-hot' : 'is-cold'}`} title={`${streakCount} straight ${isWinningStreak ? 'wins' : 'losses'}`}>
                <span aria-hidden="true">{isWinningStreak ? '🔥' : '❄️'}</span>
                <span className="sr-only">{isWinningStreak ? 'Win streak' : 'Loss streak'}</span>
                {streakCount}
              </span>
            )}
            {crownCount > 0 && (
              <span className="leaderboard-card__badge is-trophy" title={`${crownCount} event ${crownCount === 1 ? 'win' : 'wins'}`}>
                <Crown size={13} aria-hidden="true" /> {crownCount}<span className="sr-only">event {crownCount === 1 ? 'win' : 'wins'}</span>
              </span>
            )}
            {entry.season_2025_winner && (
              <span className="leaderboard-card__badge is-trophy" title="2025 season winner">
                <Trophy size={13} aria-hidden="true" /><span className="sr-only">2025 season winner</span>
              </span>
            )}
            {isPickTwin && <span className="leaderboard-card__badge is-twin"><span aria-hidden="true">👯</span> Twin</span>}
            {isNemesis && <span className="leaderboard-card__badge is-nemesis"><span aria-hidden="true">😈</span> Nemesis</span>}
          </div>
        </div>
      </div>
      <div className="leaderboard-card__score">
        <strong>{entry.total_points}<span className="sr-only"> points</span></strong>
        {showPointsChange && pointsChange !== 0 && (
          <span className="leaderboard-card__movement" data-direction={pointsChange > 0 ? 'up' : 'down'}>
            <span aria-hidden="true">{pointsChange > 0 ? '+' : ''}{pointsChange}</span>
            <span className="sr-only">{pointsChange > 0 ? 'Gained' : 'Lost'} {Math.abs(pointsChange)} {Math.abs(pointsChange) === 1 ? 'point' : 'points'}</span>
          </span>
        )}
        <div className="leaderboard-card__record">
          <span title="Correct picks">
            {entry.correct_predictions}/{entry.total_predictions}<span className="sr-only"> correct picks</span>
          </span>
          {Number.isFinite(accuracy) && (
            <span title="Pick accuracy">{Math.round(accuracy)}%<span className="sr-only"> accuracy</span></span>
          )}
        </div>
      </div>
    </li>
  );
}

export default Leaderboard;
