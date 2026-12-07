import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CircleAlert, Clock, Trophy } from 'lucide-react';
import { API_URL } from './config';
import { cachedFetchJson } from './utils/apiCache';
import EventRecap from './components/EventRecap';
import './EventHighlights.css';

function HighlightsState({ icon, title, detail, action, onAction, error = false }) {
  const Icon = icon;
  return (
    <div className={`event-highlights__state${error ? ' event-highlights__state--error' : ''}`}>
      <Icon className="event-highlights__state-icon" size={20} aria-hidden="true" />
      <div role={error ? 'alert' : undefined}>
        <h2 className="app-subsection-heading">{title}</h2>
        {detail && <p>{detail}</p>}
      </div>
      {onAction && <button type="button" onClick={onAction}>{action}</button>}
    </div>
  );
}

function EventHighlights({ eventId, isEventComplete = false, focusKey }) {
  const [request, setRequest] = useState(null);
  const requestSequence = useRef(0);
  const headingRef = useRef(null);

  const fetchRecap = useCallback(async ({ force = false } = {}) => {
    if (!eventId || !isEventComplete) return;
    const sequence = ++requestSequence.current;
    setRequest((current) => ({
      eventId,
      recap: current?.eventId === eventId ? current.recap : null,
      loading: true,
      error: '',
    }));
    try {
      const recap = await cachedFetchJson(`${API_URL}/events/${eventId}/recap`, {
        cacheKey: `event-recap:${eventId}`,
        ttlMs: 60000,
        force,
        allowStaleOnError: true,
        staleWhileRevalidate: false,
        fetchOptions: { cache: 'no-store' },
      });
      if (sequence === requestSequence.current) {
        setRequest({ eventId, recap, loading: false, error: '' });
      }
    } catch (recapError) {
      console.error('Error fetching event recap:', recapError);
      if (sequence === requestSequence.current) {
        setRequest((current) => ({
          ...current,
          loading: false,
          error: 'The event highlights could not be loaded.',
        }));
      }
    }
  }, [eventId, isEventComplete]);

  useEffect(() => {
    void fetchRecap();
    return () => { requestSequence.current += 1; };
  }, [fetchRecap]);

  useEffect(() => {
    if (!focusKey || !eventId) return undefined;
    const frame = window.requestAnimationFrame(() => {
      headingRef.current?.scrollIntoView({ block: 'start' });
      headingRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [eventId, focusKey]);

  const current = request?.eventId === eventId ? request : null;
  const recap = current?.recap;
  const retry = () => { void fetchRecap({ force: true }); };
  let content;

  if (!eventId) {
    content = <HighlightsState icon={Trophy} title="Select an event" detail="Choose a card above to see its highlights." />;
  } else if (!isEventComplete) {
    content = <HighlightsState icon={Clock} title="Waiting for final results" detail="The podium and awards appear after the event is finalized." />;
  } else if (recap?.status === 'complete' && recap.podium?.length) {
    content = <EventRecap key={eventId} recap={recap} error={current.error} isLoading={current.loading} onRetry={retry} />;
  } else if (!current || current.loading) {
    content = (
      <div className="event-highlights__loading" role="status">
        <span className="sr-only">Loading event highlights…</span>
        <span className="event-highlights__loading-title" aria-hidden="true" />
        <span className="event-highlights__loading-panel" aria-hidden="true" />
      </div>
    );
  } else if (current.error) {
    content = <HighlightsState icon={CircleAlert} title={current.error} action="Retry" onAction={retry} error />;
  } else if (recap?.status === 'pending') {
    content = <HighlightsState icon={Clock} title="Highlights are being prepared" action="Refresh recap" onAction={retry} />;
  } else {
    content = <HighlightsState icon={Trophy} title="No player highlights are available for this event." />;
  }

  return (
    <div className="event-highlights">
      <h1 ref={headingRef} tabIndex={-1} className="app-page-heading event-highlights__heading">Highlights</h1>
      {content}
    </div>
  );
}

export default EventHighlights;
