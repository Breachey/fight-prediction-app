import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Images, LockKeyhole } from 'lucide-react';
import { API_URL } from '../config';
import { cachedFetchJson, invalidateCache } from '../utils/apiCache';
import { fetchWithUserSession } from '../utils/userSession';
import './PlayerCardSelector.css';

function PlayerCardSelector({ currentPlayercard, currentPlayercardId, userId, onChange }) {
  const contentId = useId();
  const toggleRef = useRef(null);
  const saveInFlight = useRef(false);
  const [cards, setCards] = useState(null);
  const [events, setEvents] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [saving, setSaving] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const encodedId = encodeURIComponent(userId);
  const catalogUrl = `${API_URL}/playercards?user_id=${encodedId}`;
  const selectedId = currentPlayercardId == null ? null : String(currentPlayercardId);

  useEffect(() => {
    if (!isExpanded || cards || !userId) return undefined;
    let current = true;
    setLoadError(false);

    cachedFetchJson(catalogUrl, {
      ttlMs: 120000,
      privateCache: true,
      force: loadAttempt > 0,
    })
      .then((data) => { if (current) setCards(Array.isArray(data) ? data : []); })
      .catch(() => { if (current) setLoadError(true); });

    return () => { current = false; };
  }, [cards, catalogUrl, isExpanded, loadAttempt, userId]);

  useEffect(() => {
    if (!isExpanded || events) return undefined;
    let current = true;
    cachedFetchJson(`${API_URL}/events`, { ttlMs: 120000, cacheKey: `${API_URL}/events:v2` })
      .then((data) => { if (current) setEvents(Array.isArray(data) ? data : []); })
      .catch(() => { if (current) setEvents([]); });
    return () => { current = false; };
  }, [events, isExpanded]);

  const selectCard = async (card) => {
    if (!card.is_available || String(card.id) === selectedId || saveInFlight.current) return;

    const previousCard = currentPlayercard || null;
    const previousId = currentPlayercardId;
    saveInFlight.current = true;
    setSaving(true);
    setFeedback(null);
    onChange(card, card.id);
    try {
      const response = await fetchWithUserSession(`${API_URL}/user/${encodedId}/playercard`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playercard_id: card.id }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Could not equip this player card.');
      }

      invalidateCache(`profile:${userId}:v3`);
      setIsExpanded(false);
      setFeedback({ message: 'Player card equipped.' });
      toggleRef.current?.focus({ preventScroll: true });
    } catch (error) {
      onChange(previousCard, previousId);
      setFeedback({ error: true, message: error.message || 'Could not equip this player card.' });
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  };

  const equippedCard = currentPlayercard || cards?.find((card) => String(card.id) === selectedId);
  const unlockedCount = cards?.filter((card) => card.is_available).length || 0;
  const getOrder = (card) => String(card.id) === selectedId ? 0 : card.is_available ? 1 : 2;
  const orderedCards = cards ? [...cards].sort((a, b) => getOrder(a) - getOrder(b)) : [];
  const eventNames = new Map((events || []).map((event) => [String(event.id), event.name]));
  const loading = isExpanded && !cards && !loadError;

  return (
    <div className="playercard-selector-root">
      <div className="playercard-selector-header">
        <div className="playercard-selector-current">
          <span>Equipped card</span>
          <strong>{equippedCard?.name || 'Default card'}</strong>
        </div>
        <button
          ref={toggleRef}
          type="button"
          className="playercard-selector-toggle"
          onClick={() => { if (!saving) setIsExpanded((previous) => !previous); }}
          aria-expanded={isExpanded}
          aria-controls={contentId}
          aria-disabled={saving}
        >
          <Images size={17} aria-hidden="true" />
          {isExpanded ? 'Close card picker' : 'Change player card'}
          <ChevronDown className="playercard-selector-chevron" size={16} aria-hidden="true" />
        </button>
      </div>

      {feedback && !feedback.error && <p className="playercard-selector-feedback" role="status">{feedback.message}</p>}

      <div id={contentId} className="playercard-selector-content" hidden={!isExpanded} aria-busy={saving || loading}>
        {loading && <p className="playercard-selector-feedback" role="status">Loading player cards…</p>}
        {loadError && (
          <div className="playercard-selector-feedback playercard-selector-feedback--error" role="alert">
            <span>Could not load player cards.</span>
            <button type="button" onClick={() => setLoadAttempt((previous) => previous + 1)}>Try again</button>
          </div>
        )}
        {feedback?.error && (
          <p className="playercard-selector-feedback playercard-selector-feedback--error" role="alert">{feedback.message}</p>
        )}
        {saving && <p className="playercard-selector-feedback" role="status">Equipping player card…</p>}
        {cards && cards.length === 0 && <p className="playercard-selector-feedback">No player cards are available yet.</p>}

        {orderedCards.length > 0 && (
          <>
            <p className="playercard-selector-count">{unlockedCount} of {cards.length} unlocked</p>
            <div className="playercard-selector-grid">
              {orderedCards.map((card) => {
                const isLocked = !card.is_available;
                const isSelected = String(card.id) === selectedId;
                const requiredEvent = eventNames.get(String(card.required_event_id));
                const status = isSelected ? 'Equipped' : isLocked
                  ? (requiredEvent ? `Locked · Save pix for ${requiredEvent}` : 'Locked · Save pix for the required event')
                  : 'Available';

                return (
                  <button
                    type="button"
                    key={card.id}
                    className={`playercard-selector-item${isSelected ? ' selected' : ''}${isLocked ? ' locked' : ''}`}
                    onClick={() => selectCard(card)}
                    aria-pressed={isSelected}
                    aria-disabled={isLocked || saving}
                  >
                    <span className="playercard-selector-card-art" aria-hidden="true">
                      {card.image_url && <img src={card.image_url} alt="" loading="lazy" decoding="async" />}
                      {isSelected ? <Check size={16} className="playercard-selector-state-icon" />
                        : isLocked && <LockKeyhole size={16} className="playercard-selector-state-icon" />}
                    </span>
                    <span className="playercard-selector-item-copy">
                      <strong>{card.name}</strong>
                      <span>{status}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default PlayerCardSelector;
