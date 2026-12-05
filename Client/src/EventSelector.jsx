import React, { useState, useEffect, useId, useRef, useLayoutEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock, MapPin, RefreshCw } from 'lucide-react';
import './EventSelector.css';
import { API_URL } from './config';
import { cachedFetchJson, invalidateCache } from './utils/apiCache';
import {
  fetchWithAdminSession,
  hasActiveAdminSession,
} from './utils/adminSession';
import ConfirmDialog from './components/ConfirmDialog';
import { buildManualPreviewUpdates, countManualPreviewValues, getEditorValue, normalizeStatEditorValue, isValidStatEditorValue, hasUnsavedEditorChanges, hasInvalidEditorValues } from './utils/fightCardEditor';

const FighterDetailsEditor = lazy(() => import('./components/FighterDetailsEditor'));

function AdminFeedback({ feedback }) {
  if (!feedback) return null;
  const isError = feedback.type === 'error';
  const Icon = isError ? CircleAlert : CircleCheck;

  return (
    <div className={`event-admin-feedback ${feedback.type}`} role={isError ? 'alert' : 'status'}>
      <Icon size={16} aria-hidden="true" />
      <span>{feedback.message}</span>
    </div>
  );
}

const areEventIdsEqual = (a, b) => String(a) === String(b);
const formatCount = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

const getEventSeasonYear = (event) => {
  if (!event?.date) return null;
  const year = Number(String(event.date).slice(0, 4));
  return Number.isFinite(year) ? year : null;
};

const formatEventDate = (dateValue) => {
  if (!dateValue) return '';

  const [year, month, day] = String(dateValue).split('T')[0].split('-');
  if (!year || !month || !day) return '';

  const dateObj = new Date(Number(year), Number(month) - 1, Number(day));
  if (!Number.isFinite(dateObj.getTime())) return '';

  return dateObj.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

function getEventStatusLabel(event) {
  if (event.is_completed || event.status === 'Complete') return 'Completed';
  return event.has_fight_data === false ? 'Coming soon' : 'Upcoming';
}

function EventPoster({ event, selected, onSelect, cardRef }) {
  const [failedImage, setFailedImage] = useState(null);
  const detailsId = useId();
  const hasImage = event.image_url && event.image_url !== failedImage;
  const date = formatEventDate(event.date);
  const status = getEventStatusLabel(event);
  const location = [event.venue, event.location_city, event.location_state || event.location_country]
    .filter(Boolean).join(', ') || 'Location TBD';
  const startTimes = buildUtahCardStartTimeLines(event.card_start_times);

  return (
    <button
      ref={cardRef}
      type="button"
      className={`event-card${hasImage ? ' has-image' : ''}${selected ? ' selected' : ''}`}
      onClick={onSelect}
      aria-label={`${event.name}, ${status}`}
      aria-describedby={detailsId}
      aria-pressed={selected}
      tabIndex={selected ? 0 : -1}
    >
      {hasImage && (
        <span className="event-image-container">
          <img src={event.image_url} alt="" className="event-image" loading="lazy" decoding="async"
            onError={() => setFailedImage(event.image_url)} />
        </span>
      )}
      <span className="event-poster-info">
        <span className="event-poster-status">
          {selected && <Check size={14} aria-hidden="true" />}
          {status}
        </span>
        <span className="event-poster-title">{event.name}</span>
        <span id={detailsId} className="event-poster-details">
          {date && <span><CalendarDays size={15} aria-hidden="true" />{date}</span>}
          <span><MapPin size={15} aria-hidden="true" />{location}</span>
          {startTimes.map(line => <span key={line}><Clock size={15} aria-hidden="true" />{line}</span>)}
        </span>
      </span>
    </button>
  );
}

const formatUtahStartTime = (dateTimeValue) => {
  if (!dateTimeValue) return '';

  const startTime = new Date(dateTimeValue);
  if (!Number.isFinite(startTime.getTime())) return '';

  return startTime.toLocaleTimeString(undefined, {
    timeZone: 'America/Denver',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
};

const buildUtahCardStartTimeLines = (cardStartTimes) => {
  if (!cardStartTimes || typeof cardStartTimes !== 'object') {
    return [];
  }

  const orderedSegments = [
    ['early_prelims', 'Early Prelims'],
    ['prelims', 'Prelims'],
    ['main_card', 'Main Card'],
  ];

  return orderedSegments.reduce((lines, [key, label]) => {
    const formattedTime = formatUtahStartTime(cardStartTimes[key]);
    if (formattedTime) {
      lines.push(`${label}: ${formattedTime}`);
    }
    return lines;
  }, []);
};

const buildApiErrorMessage = (payload, fallbackMessage) => {
  if (!payload || typeof payload !== 'object') {
    return fallbackMessage;
  }

  const primaryMessage = typeof payload.error === 'string' && payload.error.trim()
    ? payload.error.trim()
    : '';
  const detailMessage = typeof payload.details === 'string' && payload.details.trim()
    ? payload.details.trim()
    : '';
  const blockerMessage = Array.isArray(payload.blockers) && payload.blockers.length > 0
    ? payload.blockers
      .filter((value) => typeof value === 'string' && value.trim())
      .join(' ')
    : '';
  const warningMessage = Array.isArray(payload.warnings) && payload.warnings.length > 0
    ? payload.warnings
      .filter((value) => typeof value === 'string' && value.trim())
      .join(' ')
    : '';

  if (primaryMessage && detailMessage && detailMessage !== primaryMessage) {
    return `${primaryMessage}: ${detailMessage}`;
  }

  const baseMessage = primaryMessage || detailMessage || fallbackMessage;
  if (blockerMessage) {
    return `${baseMessage}: ${blockerMessage}`;
  }

  if (warningMessage && !primaryMessage && !detailMessage) {
    return `${baseMessage}: ${warningMessage}`;
  }

  return baseMessage;
};

const getCompletenessTone = (metric) => {
  if (!metric || !Number.isFinite(metric.total) || metric.total <= 0) {
    return 'neutral';
  }

  if (metric.populated <= 0) {
    return 'critical';
  }

  if (metric.populated === metric.total) {
    return 'good';
  }

  if ((metric.populated / metric.total) < 0.5) {
    return 'warn';
  }

  return 'neutral';
};

const formatCompletenessLabel = (label, metric) => {
  if (!metric || !Number.isFinite(metric.total) || metric.total <= 0) {
    return `${label}: n/a`;
  }

  return `${label}: ${metric.populated}/${metric.total}`;
};

const getEditablePreviewFighterName = (row) => (
  [row?.firstName, row?.lastName].filter(Boolean).join(' ') || 'Unknown fighter'
);

const SCRAPE_SOURCE_LABELS = {
  sherdog: 'Sherdog',
  sherdog_ufccom: 'Sherdog + UFC.com',
  sherdog_ufccom_wikipedia: 'Sherdog + UFC.com + Wikipedia',
  sherdog_tapology: 'Sherdog + Tapology fallback',
  sherdog_ufccom_tapology: 'Sherdog + UFC.com + Tapology fallback',
  tapology_single_profile: 'Tapology profile',
  tapology_wikipedia_merged: 'Tapology + Wikipedia',
  tapology_partial_profile: 'Partial Tapology profile',
  wikipedia_record_breakdown: 'Wikipedia fallback',
  none: 'No source',
};

const SCRAPE_FIELD_LABELS = {
  Rank: 'Rank',
  Streak: 'Streak',
  style: 'Style',
  KO_TKO_Wins: 'KO/TKO W',
  KO_TKO_Losses: 'KO/TKO L',
  Submission_Wins: 'Sub W',
  Submission_Losses: 'Sub L',
  Decision_Wins: 'Dec W',
  Decision_Losses: 'Dec L',
};

const formatScrapeFields = (fields) => (fields || [])
  .map((field) => SCRAPE_FIELD_LABELS[field] || field)
  .join(', ');

const omitEditRows = (edits, rowIds) => {
  const omittedIds = new Set(rowIds.map(String));
  return Object.fromEntries(
    Object.entries(edits || {}).filter(([rowId]) => !omittedIds.has(String(rowId)))
  );
};

const omitEditFields = (edits, rowFields) => {
  const nextEdits = { ...(edits || {}) };

  Object.entries(rowFields || {}).forEach(([rowId, fields]) => {
    const rowEdits = { ...(nextEdits[rowId] || {}) };
    fields.forEach((field) => delete rowEdits[field]);
    if (Object.keys(rowEdits).length > 0) {
      nextEdits[rowId] = rowEdits;
    } else {
      delete nextEdits[rowId];
    }
  });

  return nextEdits;
};

function EventSelector({
  onEventSelect,
  selectedEventId,
  fightCardAnchor,
  userType = 'user',
  onSelectedEventChange,
  onFightCardImportComplete,
}) {
  const adminToolsId = useId();
  const [allEvents, setAllEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeSeasonYear, setActiveSeasonYear] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isAtStart, setIsAtStart] = useState(true);
  const [isAtEnd, setIsAtEnd] = useState(false);
  const carouselId = useId();
  const carouselRef = useRef(null);
  const cardRefs = useRef([]);
  const browsingSeasonRef = useRef(false);
  const hasCenteredOnInit = useRef(false);
  const selectedEventIdRef = useRef(selectedEventId);
  const activeSeasonYearRef = useRef(activeSeasonYear);
  const fetchSequenceRef = useRef(0);
  const [finalizingEventId, setFinalizingEventId] = useState(null);
  const [finalizeFeedback, setFinalizeFeedback] = useState(null);
  const [previewingEventId, setPreviewingEventId] = useState(null);
  const [fightCardScrapeProgress, setFightCardScrapeProgress] = useState(null);
  const [importingEventId, setImportingEventId] = useState(null);
  const [refreshingOddsEventId, setRefreshingOddsEventId] = useState(null);
  const [discoveringUfcEvents, setDiscoveringUfcEvents] = useState(false);
  const [openingImportedEditorEventId, setOpeningImportedEditorEventId] = useState(null);
  const [savingPreviewProgressRowKey, setSavingPreviewProgressRowKey] = useState(null);
  const [scrapingPreviewTapologyRowKeys, setScrapingPreviewTapologyRowKeys] = useState([]);
  const [previewTapologyScrapeProgress, setPreviewTapologyScrapeProgress] = useState(null);
  const [fightCardScrapeLog, setFightCardScrapeLog] = useState([]);
  const [loadingFightCardScrapeLog, setLoadingFightCardScrapeLog] = useState(false);
  const [fightCardFeedback, setFightCardFeedback] = useState(null);
  const [fightCardPreview, setFightCardPreview] = useState(null);
  const [fightCardPreviewEdits, setFightCardPreviewEdits] = useState({});
  const [previewEditorFilter, setPreviewEditorFilter] = useState('missing');
  const [adminAccessFeedback, setAdminAccessFeedback] = useState(null);
  const [adminToolsOpen, setAdminToolsOpen] = useState(false);
  const [adminConfirmation, setAdminConfirmation] = useState(null);
  const canManageAdminActions = userType === 'admin' && hasActiveAdminSession();

  const centerCardAtIndex = useCallback((index, behavior = 'smooth') => {
    const carousel = carouselRef.current;
    const card = cardRefs.current[index];
    if (!carousel || !card) return;

    // Center using viewport-relative geometry so transforms/padding don't skew offsets.
    const carouselRect = carousel.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const delta = (cardRect.left + (cardRect.width / 2)) - (carouselRect.left + (carouselRect.width / 2));
    const targetScrollLeft = carousel.scrollLeft + delta;
    const maxScrollLeft = Math.max(0, carousel.scrollWidth - carousel.clientWidth);
    const clampedScrollLeft = Math.max(0, Math.min(targetScrollLeft, maxScrollLeft));

    if (Math.abs(clampedScrollLeft - carousel.scrollLeft) < 1) return;

    if (behavior === 'smooth' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      try {
        carousel.scrollTo({ left: clampedScrollLeft, behavior: 'smooth' });
        return;
      } catch (error) {
        // Fall back to direct assignment if browser rejects scroll options.
      }
    }

    carousel.scrollLeft = clampedScrollLeft;
  }, []);

  const seasonYears = useMemo(() => {
    const years = Array.from(
      new Set(allEvents.map(getEventSeasonYear).filter((year) => year !== null))
    );
    return years.sort((a, b) => a - b);
  }, [allEvents]);

  const latestSeasonYear = seasonYears.length ? seasonYears[seasonYears.length - 1] : null;
  const currentCalendarYear = new Date().getFullYear();
  const defaultSeasonYear = seasonYears.includes(currentCalendarYear)
    ? currentCalendarYear
    : latestSeasonYear;

  const events = useMemo(() => {
    if (activeSeasonYear === null) return [];
    return allEvents.filter((event) => getEventSeasonYear(event) === activeSeasonYear);
  }, [allEvents, activeSeasonYear]);

  const handleSelect = useCallback((index) => {
    const event = events[index];
    if (!event || index === currentIndex) return;
    setCurrentIndex(index);
    onEventSelect(event.id, { stayOnCarousel: true });
  }, [events, currentIndex, onEventSelect]);

  const activeSeasonIndex = seasonYears.findIndex((year) => year === activeSeasonYear);
  const previousSeasonYear = activeSeasonIndex > 0 ? seasonYears[activeSeasonIndex - 1] : null;
  const nextSeasonYear = activeSeasonIndex !== -1 && activeSeasonIndex < seasonYears.length - 1
    ? seasonYears[activeSeasonIndex + 1]
    : null;

  const updateScrollBoundaries = useCallback(() => {
    const carousel = carouselRef.current;
    if (!carousel) {
      setIsAtStart(true);
      setIsAtEnd(true);
      return;
    }

    const thresholdPx = 6;
    const maxScrollLeft = Math.max(0, carousel.scrollWidth - carousel.clientWidth);
    setIsAtStart(carousel.scrollLeft <= thresholdPx);
    setIsAtEnd(carousel.scrollLeft >= maxScrollLeft - thresholdPx);
  }, []);

  useEffect(() => {
    selectedEventIdRef.current = selectedEventId;
  }, [selectedEventId]);

  useEffect(() => {
    activeSeasonYearRef.current = activeSeasonYear;
  }, [activeSeasonYear]);

  useEffect(() => {
    if (activeSeasonYear !== null || !defaultSeasonYear) return;
    setActiveSeasonYear(defaultSeasonYear);
  }, [activeSeasonYear, defaultSeasonYear]);

  useEffect(() => {
    if (!allEvents.length || selectedEventId === null || selectedEventId === undefined) return;

    const selectedEvent = allEvents.find((event) => areEventIdsEqual(event.id, selectedEventId));
    if (!selectedEvent) return;

    const selectedSeasonYear = getEventSeasonYear(selectedEvent);
    if (selectedSeasonYear === null) return;

    if (selectedSeasonYear !== activeSeasonYearRef.current) {
      hasCenteredOnInit.current = false;
      setActiveSeasonYear(selectedSeasonYear);
    }
  }, [selectedEventId, allEvents]);

  useEffect(() => {
    if (!events.length) {
      setCurrentIndex(0);
      return;
    }

    const activeSelectedId = selectedEventIdRef.current;
    const selectedIdx = activeSelectedId !== null && activeSelectedId !== undefined
      ? events.findIndex((event) => areEventIdsEqual(event.id, activeSelectedId))
      : -1;

    if (selectedIdx !== -1) {
      if (selectedIdx !== currentIndex) {
        setCurrentIndex(selectedIdx);
      }
      return;
    }

    const upcomingIndex = events.findIndex((event) => event.status === 'Upcoming');
    const targetIndex = upcomingIndex !== -1 ? upcomingIndex : 0;
    const targetEvent = events[targetIndex];

    if (targetIndex !== currentIndex) {
      setCurrentIndex(targetIndex);
    }

    if (targetEvent && !areEventIdsEqual(targetEvent.id, activeSelectedId)) {
      onEventSelect(targetEvent.id, { stayOnCarousel: browsingSeasonRef.current });
      browsingSeasonRef.current = false;
    }
  }, [events, currentIndex, onEventSelect]);

  // Center the selected poster once when its identity changes. Native scroll snap
  // handles the rest without repeated layout reads and delayed retries.
  useLayoutEffect(() => {
    if (!events.length) return;
    const currentEvent = events[currentIndex];

    // Event data initially renders at index zero before the URL selection is
    // reconciled. Waiting for that reconciliation keeps the one initial
    // centering action from turning into a long, interrupted smooth scroll.
    if (
      selectedEventId != null && !areEventIdsEqual(currentEvent?.id, selectedEventId)
    ) {
      return;
    }

    const behavior = hasCenteredOnInit.current ? 'smooth' : 'auto';
    const frame = window.requestAnimationFrame(() => {
      centerCardAtIndex(currentIndex, behavior);
      hasCenteredOnInit.current = true;
      updateScrollBoundaries();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [currentIndex, events, selectedEventId, centerCardAtIndex, updateScrollBoundaries]);

  useEffect(() => {
    if (!events.length) return;

    const onResize = () => centerCardAtIndex(currentIndex, 'auto');
    const onPageShow = () => centerCardAtIndex(currentIndex, 'auto');
    window.addEventListener('resize', onResize);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [currentIndex, events.length, centerCardAtIndex]);

  useEffect(() => {
    const carousel = carouselRef.current;
    if (!carousel) return;

    let settleTimeout;
    updateScrollBoundaries();
    const onScroll = () => {
      updateScrollBoundaries();
      window.clearTimeout(settleTimeout);
      settleTimeout = window.setTimeout(() => {
        const center = carousel.scrollLeft + carousel.clientWidth / 2;
        const index = cardRefs.current.slice(0, events.length).findIndex(card => (
          card && Math.abs(card.offsetLeft + card.offsetWidth / 2 - center) <= 3
        ));
        if (index !== -1) handleSelect(index);
      }, 120);
    };
    carousel.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateScrollBoundaries);

    return () => {
      window.clearTimeout(settleTimeout);
      carousel.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateScrollBoundaries);
    };
  }, [events, handleSelect, updateScrollBoundaries]);

  const fetchEvents = useCallback(async () => {
    const fetchSequence = ++fetchSequenceRef.current;

    try {
      const data = await cachedFetchJson(`${API_URL}/events`, {
        ttlMs: 120000,
        cacheKey: `${API_URL}/events:v2`,
      });
      const sortedEvents = [...data].sort((a, b) => new Date(a.date) - new Date(b.date));

      // Ignore stale async responses.
      if (fetchSequence !== fetchSequenceRef.current) return;

      setAllEvents(sortedEvents);
      setIsLoading(false);

      if (sortedEvents.length === 0) {
        setActiveSeasonYear(null);
        setCurrentIndex(0);
        return;
      }

      const availableSeasonYears = Array.from(
        new Set(sortedEvents.map(getEventSeasonYear).filter((year) => year !== null))
      ).sort((a, b) => a - b);

      const fallbackSeasonYear = availableSeasonYears.includes(currentCalendarYear)
        ? currentCalendarYear
        : availableSeasonYears[availableSeasonYears.length - 1] ?? null;

      const activeSelectedId = selectedEventIdRef.current;
      let targetSeasonYear = fallbackSeasonYear;

      if (activeSelectedId !== null && activeSelectedId !== undefined) {
        const selectedEvent = sortedEvents.find((event) => areEventIdsEqual(event.id, activeSelectedId));
        const selectedSeasonYear = selectedEvent ? getEventSeasonYear(selectedEvent) : null;
        if (selectedSeasonYear !== null) {
          targetSeasonYear = selectedSeasonYear;
        }
      }

      hasCenteredOnInit.current = false;
      setActiveSeasonYear(targetSeasonYear);
    } catch (err) {
      console.error('Error fetching events:', err);
      setError('Failed to load events');
      setIsLoading(false);
    }
  }, [currentCalendarYear]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const selectedEvent = events[currentIndex] || null;
  const canImportFightCard = Boolean(fightCardPreview?.previewToken)
    && !fightCardPreview?.isImported
    && !hasInvalidEditorValues(fightCardPreview?.editableRows || [], fightCardPreviewEdits)
    && (fightCardPreview?.blockers?.length || 0) === 0;
  const hasFightCardPreview = Boolean(fightCardPreview);
  const isFightCardActionBusy = selectedEvent
    ? previewingEventId === selectedEvent.id
      || importingEventId === selectedEvent.id
      || refreshingOddsEventId === selectedEvent.id
      || openingImportedEditorEventId === selectedEvent.id
      || savingPreviewProgressRowKey !== null
      || scrapingPreviewTapologyRowKeys.length > 0
      || previewTapologyScrapeProgress !== null
    : false;
  const showScrapeFailure = fightCardScrapeProgress?.status === 'failed'
    && areEventIdsEqual(fightCardScrapeProgress.eventId, selectedEvent?.id);
  const showScrapeProgress = fightCardScrapeProgress
    && (previewingEventId === selectedEvent?.id || showScrapeFailure);
  const scrapePercent = Math.max(0, Math.min(100, Number(fightCardScrapeProgress?.percent) || 0));
  const showFightCardFeedback = !showScrapeFailure
    || fightCardFeedback?.message !== fightCardScrapeProgress.detail;
  const previewStatusMessage = fightCardPreview
    ? fightCardPreview.isImported
      ? 'This editor is linked to the imported fight card. Each save updates the stored fight-card rows.'
      : fightCardPreview.existingFightCardRowCount > 0
      ? `Import will replace ${fightCardPreview.existingFightCardRowCount} existing fighter row${fightCardPreview.existingFightCardRowCount === 1 ? '' : 's'} for this event.`
      : 'This will be the first fight-card import for this event.'
    : null;
  const previewCompletenessItems = useMemo(() => {
    const summary = fightCardPreview?.fieldCompletenessSummary;
    if (!summary) {
      return [];
    }

    return [
      {
        key: 'odds',
        label: formatCompletenessLabel('Odds', summary.odds),
        tone: getCompletenessTone(summary.odds),
      },
      {
        key: 'fighter-profiles',
        label: formatCompletenessLabel('Profile Stats', summary.fighterProfiles || summary.finishBreakdown),
        tone: getCompletenessTone(summary.fighterProfiles || summary.finishBreakdown),
      },
      {
        key: 'streak',
        label: formatCompletenessLabel('Streak', summary.streak),
        tone: getCompletenessTone(summary.streak),
      },
      {
        key: 'finish',
        label: formatCompletenessLabel('Finish Data', summary.finishBreakdown),
        tone: getCompletenessTone(summary.finishBreakdown),
      },
      {
        key: 'style',
        label: formatCompletenessLabel('Style', summary.style),
        tone: getCompletenessTone(summary.style),
      },
    ];
  }, [fightCardPreview]);
  const editablePreviewRows = useMemo(
    () => fightCardPreview?.editableRows || [],
    [fightCardPreview]
  );
  const manualPreviewUpdates = useMemo(
    () => buildManualPreviewUpdates(editablePreviewRows, fightCardPreviewEdits),
    [editablePreviewRows, fightCardPreviewEdits]
  );
  const manualPreviewUpdateCount = useMemo(
    () => countManualPreviewValues(editablePreviewRows, fightCardPreviewEdits),
    [editablePreviewRows, fightCardPreviewEdits]
  );
  const hasManualPreviewUpdates = Object.keys(manualPreviewUpdates).length > 0;
  const scrapablePreviewRows = useMemo(() => (
    editablePreviewRows.filter((row) => {
      const tapologyUrl = normalizeStatEditorValue(
        getEditorValue(fightCardPreviewEdits, row.rowKey, row, 'TapologyFighterURL')
      ).trim();
      return !tapologyUrl || isValidStatEditorValue('url', tapologyUrl);
    })
  ), [editablePreviewRows, fightCardPreviewEdits]);
  useEffect(() => {
    if (typeof onSelectedEventChange !== 'function') return;
    onSelectedEventChange(selectedEvent || null);
  }, [selectedEvent, onSelectedEventChange]);

  const isPrevSeasonEnabled = Boolean(previousSeasonYear) && isAtStart;
  const isNextSeasonEnabled = Boolean(nextSeasonYear) && isAtEnd;

  const handleSeasonChange = (targetSeasonYear) => {
    if (targetSeasonYear === null || targetSeasonYear === undefined) return;
    if (targetSeasonYear === activeSeasonYear) return;
    browsingSeasonRef.current = true;
    hasCenteredOnInit.current = false;
    setCurrentIndex(0);
    setActiveSeasonYear(targetSeasonYear);
    setIsAtStart(true);
    setIsAtEnd(false);
  };

  const invalidateEventCaches = useCallback((eventId) => {
    invalidateCache(`${API_URL}/events`);
    invalidateCache(`${API_URL}/events:v2`);
    if (!eventId) return;
    invalidateCache(`${API_URL}/events/${eventId}/fights`);
    invalidateCache(`${API_URL}/events/${eventId}/vote-counts`);
  }, []);

  const executeFinalizeEvent = async (event) => {
    if (!event || !event.id) return;

    setFinalizeFeedback(null);
    setAdminAccessFeedback(null);
    setFinalizingEventId(event.id);
    try {
      const response = await fetchWithAdminSession(`${API_URL}/events/${event.id}/finalize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status: 'Final' })
      });

      if (!response.ok) {
        const errorPayload = await response.json().catch(() => ({}));
        throw new Error(buildApiErrorMessage(errorPayload, 'Failed to finalize event'));
      }

      const data = await response.json();
      const winnerCount = data.winners?.length || 0;
      setFinalizeFeedback({
        type: 'success',
        message: winnerCount > 0
          ? `Event finalized! Crowned ${winnerCount} winner${winnerCount === 1 ? '' : 's'}.`
          : 'Event finalized, but no eligible winners were found.'
      });
      invalidateEventCaches(event.id);
      await fetchEvents();
    } catch (err) {
      setFinalizeFeedback({
        type: 'error',
        message: err.message || 'Failed to finalize event'
      });
    } finally {
      setFinalizingEventId(null);
    }
  };

  const loadFightCardScrapeLog = async (event, { silent = false } = {}) => {
    if (!event?.id) return;
    if (!silent) setLoadingFightCardScrapeLog(true);

    try {
      const response = await fetchWithAdminSession(
        `${API_URL}/admin/events/${event.id}/fight-card/scrape-log`,
        { method: 'GET' }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(buildApiErrorMessage(payload, 'Failed to load scrape log'));
      }
      setFightCardScrapeLog(payload.entries || []);
    } catch (err) {
      if (!silent) {
        setFightCardFeedback({
          type: 'error',
          message: err.message || 'Failed to load scrape log'
        });
      }
    } finally {
      if (!silent) setLoadingFightCardScrapeLog(false);
    }
  };

  const handlePreviewFightCard = async (event) => {
    if (!event?.id) return;

    setAdminAccessFeedback(null);
    setFightCardFeedback(null);
    setFightCardPreview(null);
    setFightCardPreviewEdits({});
    setPreviewEditorFilter('missing');
    setPreviewingEventId(event.id);
    setFightCardScrapeProgress({
      eventId: event.id,
      status: 'running',
      phase: 'starting',
      label: 'Starting fight-card refresh',
      detail: 'Preparing the preview workspace…',
      percent: 1,
      current: null,
      total: null,
    });

    const progressToken = typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `preview_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    let keepPolling = true;
    let pollTimer = null;

    const pollProgress = async () => {
      if (!keepPolling) return;
      try {
        const progressResponse = await fetchWithAdminSession(
          `${API_URL}/admin/events/${event.id}/fight-card/preview-progress/${progressToken}`,
          { method: 'GET' }
        );
        if (progressResponse.ok) {
          const progressPayload = await progressResponse.json().catch(() => ({}));
          setFightCardScrapeProgress(progressPayload);
        }
      } catch (error) {
        // The primary preview request remains authoritative if a progress poll is missed.
      }
      if (keepPolling) {
        pollTimer = window.setTimeout(pollProgress, 600);
      }
    };

    void pollProgress();

    try {
      const response = await fetchWithAdminSession(
        `${API_URL}/admin/events/${event.id}/fight-card/preview`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ progressToken })
        }
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(buildApiErrorMessage(payload, 'Failed to preview fight card'));
      }

      setFightCardPreview(payload);
      setFightCardScrapeProgress({
        eventId: event.id,
        status: 'complete',
        phase: 'complete',
        label: payload.blockers?.length ? 'Preview needs attention' : 'Fight-card preview ready',
        detail: `${formatCount(payload.fightCount, 'fight')} and ${formatCount(payload.rowCount, 'fighter row')} processed`,
        percent: 100,
        current: payload.rowCount,
        total: payload.rowCount,
      });
      await loadFightCardScrapeLog(event, { silent: true });
      setFightCardFeedback({
        type: payload.blockers?.length ? 'error' : 'success',
        message: payload.blockers?.length
          ? 'Preview found blockers that must be resolved before import.'
          : `Preview ready: ${formatCount(payload.fightCount, 'fight')} and ${formatCount(payload.rowCount, 'fighter row')}.`
      });
    } catch (err) {
      setFightCardScrapeProgress((current) => ({
        ...(current || {}),
        status: 'failed',
        phase: 'failed',
        label: 'Fight-card refresh failed',
        detail: err.message || 'Failed to preview fight card',
      }));
      setFightCardFeedback({
        type: 'error',
        message: err.message || 'Failed to preview fight card'
      });
    } finally {
      keepPolling = false;
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      setPreviewingEventId(null);
    }
  };

  const executeImportFightCard = async (event) => {
    if (!event?.id || !fightCardPreview?.previewToken) return;

    setAdminAccessFeedback(null);
    setFightCardFeedback(null);
    setImportingEventId(event.id);

    try {
      const response = await fetchWithAdminSession(
        `${API_URL}/admin/events/${event.id}/fight-card/import`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            previewToken: fightCardPreview.previewToken,
            manualRowUpdates: hasManualPreviewUpdates ? manualPreviewUpdates : undefined,
          })
        }
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(buildApiErrorMessage(payload, 'Failed to import fight card'));
      }

      invalidateEventCaches(event.id);
      await fetchEvents();
      onFightCardImportComplete?.(event.id);
      setFightCardPreview(payload.fightCardPreview || fightCardPreview);
      setFightCardPreviewEdits({});
      setPreviewEditorFilter('all');
      setFightCardFeedback({
        type: 'success',
        message: `Imported ${payload.rowCount} fighter rows across ${payload.fightCount} fights. The editor remains open for saved changes and fighter-source refreshes.`
      });
    } catch (err) {
      setFightCardFeedback({
        type: 'error',
        message: err.message || 'Failed to import fight card'
      });
    } finally {
      setImportingEventId(null);
    }
  };

  const requestFinalizeEvent = (event) => {
    if (!event?.id) return;
    const recalculating = Boolean(event.is_completed);
    setAdminConfirmation({
      action: 'finalize',
      event,
      title: recalculating ? 'Recalculate event winners?' : 'Finalize this event?',
      summary: recalculating
        ? `This will score ${event.name} again and replace its current winner calculation.`
        : `${event.name} will be marked Final and its winners will be crowned.`,
      details: recalculating
        ? ['Existing picks and fight results will be rescored.', 'Current winner records may change.']
        : ['The event status will change to Final.', 'All recorded picks will be scored and eligible winners created.'],
      confirmLabel: recalculating ? 'Recalculate winners' : 'Finalize event',
      tone: recalculating ? 'caution' : 'danger',
    });
  };

  const requestImportFightCard = (event) => {
    if (!event?.id || !fightCardPreview?.previewToken) return;
    const existingRows = Number(fightCardPreview.existingFightCardRowCount) || 0;
    const fightCount = Number(fightCardPreview.fightCount) || 0;
    setAdminConfirmation({
      action: 'import',
      event,
      title: existingRows > 0 ? 'Replace this fight card?' : 'Import this fight card?',
      summary: existingRows > 0
        ? `${event.name} currently has ${existingRows} fighter row${existingRows === 1 ? '' : 's'} that will be replaced.`
        : `${fightCount} fight${fightCount === 1 ? '' : 's'} will be imported for ${event.name}.`,
      details: [
        `${fightCount} previewed fight${fightCount === 1 ? '' : 's'} will be saved.`,
        ...(manualPreviewUpdateCount > 0
          ? [`${manualPreviewUpdateCount} manual preview value${manualPreviewUpdateCount === 1 ? '' : 's'} will be included.`]
          : []),
        ...(existingRows > 0 ? ['The existing event fight-card rows will be replaced.'] : []),
      ],
      confirmLabel: existingRows > 0 ? 'Replace fight card' : 'Import fight card',
      tone: existingRows > 0 ? 'danger' : 'caution',
    });
  };

  const handleAdminConfirmation = () => {
    const confirmation = adminConfirmation;
    if (!confirmation) return;
    setAdminConfirmation(null);
    if (confirmation.action === 'finalize') {
      void executeFinalizeEvent(confirmation.event);
    } else if (confirmation.action === 'import') {
      void executeImportFightCard(confirmation.event);
    } else if (confirmation.action === 'discard-editor') {
      closeFightCardEditor();
    }
  };

  const handleRefreshOdds = async (event) => {
    if (!event?.id) return;

    setAdminAccessFeedback(null);
    setFightCardFeedback(null);
    setRefreshingOddsEventId(event.id);

    try {
      const response = await fetchWithAdminSession(
        `${API_URL}/admin/events/${event.id}/refresh-odds`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(buildApiErrorMessage(payload, 'Failed to refresh odds'));
      }

      invalidateEventCaches(event.id);
      onFightCardImportComplete?.(event.id);
      const baseMessage = payload.updatedCount > 0
        ? `Updated odds on ${payload.updatedCount} fighter row${payload.updatedCount === 1 ? '' : 's'}.`
        : `No odds changed. ${payload.unchangedCount || 0} fighter row${payload.unchangedCount === 1 ? '' : 's'} already matched.`;
      const warningSuffix = payload.missingOddsCount > 0
        ? ` ${payload.missingOddsCount} row${payload.missingOddsCount === 1 ? '' : 's'} came back without odds and were left unchanged.`
        : '';
      setFightCardFeedback({
        type: 'success',
        message: `${baseMessage}${warningSuffix}`
      });
    } catch (err) {
      setFightCardFeedback({
        type: 'error',
        message: err.message || 'Failed to refresh odds'
      });
    } finally {
      setRefreshingOddsEventId(null);
    }
  };

  const handleDiscoverUfcEvents = async () => {
    setAdminAccessFeedback(null);
    setFightCardFeedback(null);
    setDiscoveringUfcEvents(true);

    try {
      const response = await fetchWithAdminSession(`${API_URL}/admin/events/discover-ufc`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(buildApiErrorMessage(payload, 'Failed to discover UFC events'));
      }

      invalidateEventCaches(null);
      await fetchEvents();

      const changedCount = (payload.insertedCount || 0) + (payload.updatedCount || 0);
      const eventWord = changedCount === 1 ? 'event' : 'events';
      const posterSuffix = payload.posterCount > 0
        ? ` Found ${payload.posterCount} Tapology poster${payload.posterCount === 1 ? '' : 's'}.`
        : '';

      setFightCardFeedback({
        type: 'success',
        message: changedCount > 0
          ? `Synced ${changedCount} UFC ${eventWord}: ${payload.insertedCount || 0} added, ${payload.updatedCount || 0} updated.${posterSuffix}`
          : `No new numbered UFC or UFC Fight Night events found. Scanned ${payload.scanned || 0} ID${payload.scanned === 1 ? '' : 's'}.`
      });
    } catch (err) {
      setFightCardFeedback({
        type: 'error',
        message: err.message || 'Failed to discover UFC events'
      });
    } finally {
      setDiscoveringUfcEvents(false);
    }
  };

  const handleToggleImportedFightCardEditor = async (event) => {
    if (!event?.id) return;

    if (fightCardPreview?.isImported && Number(fightCardPreview.eventId) === Number(event.id)) {
      setFightCardPreview(null);
      setFightCardPreviewEdits({});
      setFightCardFeedback(null);
      return;
    }

    setAdminAccessFeedback(null);
    setFightCardFeedback(null);
    setOpeningImportedEditorEventId(event.id);

    try {
      const response = await fetchWithAdminSession(
        `${API_URL}/admin/events/${event.id}/fight-card/editor`,
        { method: 'POST' }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(buildApiErrorMessage(payload, 'Failed to open imported fight-card editor'));
      }

      setFightCardPreview(payload);
      setFightCardPreviewEdits({});
      setPreviewEditorFilter('all');
      await loadFightCardScrapeLog(event, { silent: true });
      setFightCardFeedback({
        type: 'success',
        message: `Loaded ${payload.rowCount} imported fighter row${payload.rowCount === 1 ? '' : 's'} for editing.`
      });
    } catch (err) {
      setFightCardFeedback({
        type: 'error',
        message: err.message || 'Failed to open imported fight-card editor'
      });
    } finally {
      setOpeningImportedEditorEventId(null);
    }
  };

  const closeFightCardEditor = () => {
    setFightCardPreview(null);
    setFightCardPreviewEdits({});
    setFightCardFeedback(null);
  };

  const handleDiscardFightCardPreview = () => {
    if (hasUnsavedEditorChanges(editablePreviewRows, fightCardPreviewEdits)) {
      setAdminConfirmation({ action: 'discard-editor', title: 'Discard unsaved changes?',
        summary: 'Your saved fighter details will stay unchanged.', confirmLabel: 'Discard Changes' });
      return;
    }
    closeFightCardEditor();
  };

  const requestPreviewTapologyScrape = async (event, row) => {
    const tapologyFighterUrl = normalizeStatEditorValue(
      getEditorValue(fightCardPreviewEdits, row.rowKey, row, 'TapologyFighterURL')
    ).trim();
    const response = await fetchWithAdminSession(
      `${API_URL}/admin/events/${event.id}/fight-card/preview/${fightCardPreview.previewToken}/scrape-profile`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          rowKey: row.rowKey,
          tapologyFighterUrl,
        })
      }
    );
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(buildApiErrorMessage(payload, 'Failed to scrape fighter stats'));
    }
    return payload;
  };

  const handleScrapePreviewTapologyFighter = async (event, row) => {
    if (!event?.id || !row?.rowKey || !fightCardPreview?.previewToken) return;

    setAdminAccessFeedback(null);
    setFightCardFeedback(null);
    setScrapingPreviewTapologyRowKeys([row.rowKey]);

    try {
      const payload = await requestPreviewTapologyScrape(event, row);
      if (payload.isImported) {
        invalidateEventCaches(event.id);
        onFightCardImportComplete?.(event.id);
      }
      setFightCardPreview(payload);
      setFightCardPreviewEdits((current) => omitEditFields(current, {
        [row.rowKey]: ['TapologyFighterURL', ...(payload.updatedFields || [])],
      }));
      const sourceLabel = SCRAPE_SOURCE_LABELS[payload.statsSource] || 'validated fighter sources';
      await loadFightCardScrapeLog(event, { silent: true });
      setFightCardFeedback({
        type: 'success',
        message: payload.updatedFields?.length
          ? `Updated ${getEditablePreviewFighterName(row)} from ${sourceLabel} and changed ${payload.updatedFields.length} field${payload.updatedFields.length === 1 ? '' : 's'}.${payload.isImported ? ' Changes were saved to the fight card.' : ''}`
          : `${sourceLabel} lookup completed for ${getEditablePreviewFighterName(row)}, but no stat fields changed.`
      });
    } catch (err) {
      await loadFightCardScrapeLog(event, { silent: true });
      setFightCardFeedback({
        type: 'error',
        message: err.message || 'Failed to scrape fighter stats'
      });
    } finally {
      setScrapingPreviewTapologyRowKeys([]);
    }
  };

  const handleScrapeAllPreviewTapologyFighters = async (event) => {
    if (!event?.id || !fightCardPreview?.previewToken || scrapablePreviewRows.length === 0) return;

    const rowsToScrape = [...scrapablePreviewRows];
    const successfulFieldsByRow = {};
    const failures = [];
    let nextRowIndex = 0;
    let successCount = 0;

    setAdminAccessFeedback(null);
    setFightCardFeedback(null);
    setPreviewTapologyScrapeProgress({ completed: 0, total: rowsToScrape.length });

    const worker = async () => {
      while (nextRowIndex < rowsToScrape.length) {
        const row = rowsToScrape[nextRowIndex];
        nextRowIndex += 1;
        setScrapingPreviewTapologyRowKeys((current) => [...current, row.rowKey]);

        try {
          const payload = await requestPreviewTapologyScrape(event, row);
          successfulFieldsByRow[row.rowKey] = [
            'TapologyFighterURL',
            ...(payload.updatedFields || []),
          ];
          successCount += 1;
        } catch (err) {
          failures.push({
            fighterName: getEditablePreviewFighterName(row),
            message: err.message || 'Scrape failed',
          });
        } finally {
          setScrapingPreviewTapologyRowKeys((current) => (
            current.filter((rowKey) => rowKey !== row.rowKey)
          ));
          setPreviewTapologyScrapeProgress((current) => (
            current ? { ...current, completed: current.completed + 1 } : current
          ));
        }
      }
    };

    try {
      await Promise.all(
        Array.from({ length: Math.min(2, rowsToScrape.length) }, () => worker())
      );

      const refreshResponse = await fetchWithAdminSession(
        `${API_URL}/admin/events/${event.id}/fight-card/preview/${fightCardPreview.previewToken}/progress`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ manualRowUpdates: {} })
        }
      );
      const refreshedPreview = await refreshResponse.json().catch(() => ({}));
      if (!refreshResponse.ok) {
        throw new Error(buildApiErrorMessage(refreshedPreview, 'Scrapes completed, but the preview could not be refreshed'));
      }

      if (refreshedPreview.isImported) {
        invalidateEventCaches(event.id);
        onFightCardImportComplete?.(event.id);
      }
      setFightCardPreview(refreshedPreview);
      setFightCardPreviewEdits((current) => omitEditFields(current, successfulFieldsByRow));
      await loadFightCardScrapeLog(event, { silent: true });
      const failureSuffix = failures.length > 0
        ? ` ${failures.length} failed: ${failures.map((failure) => failure.fighterName).join(', ')}.`
        : '';
      const savedSuffix = refreshedPreview.isImported && successCount > 0
        ? ' Successful results were saved to the fight card.'
        : '';
      setFightCardFeedback({
        type: successCount > 0 ? 'success' : 'error',
        message: `Fighter-source lookup completed for ${successCount}/${rowsToScrape.length} fighter${rowsToScrape.length === 1 ? '' : 's'}.${failureSuffix}${savedSuffix}`
      });
    } catch (err) {
      await loadFightCardScrapeLog(event, { silent: true });
      setFightCardFeedback({
        type: 'error',
        message: err.message || 'Failed to scrape preview fighters'
      });
    } finally {
      setScrapingPreviewTapologyRowKeys([]);
      setPreviewTapologyScrapeProgress(null);
    }
  };

  const handleSaveFightCardPreviewProgress = async (event, rowKey = null) => {
    if (!event?.id || !fightCardPreview?.previewToken) return;
    const updatesToSave = rowKey === null
      ? manualPreviewUpdates
      : Object.fromEntries(
        Object.entries(manualPreviewUpdates).filter(([key]) => key === rowKey)
      );
    if (Object.keys(updatesToSave).length === 0) return;

    setAdminAccessFeedback(null);
    setFightCardFeedback(null);
    setSavingPreviewProgressRowKey(rowKey || 'all');

    try {
      const response = await fetchWithAdminSession(
        `${API_URL}/admin/events/${event.id}/fight-card/preview/${fightCardPreview.previewToken}/progress`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ manualRowUpdates: updatesToSave })
        }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(buildApiErrorMessage(payload, 'Failed to save preview progress'));
      }

      if (payload.isImported) {
        invalidateEventCaches(event.id);
        onFightCardImportComplete?.(event.id);
      }
      setFightCardPreview(payload);
      setFightCardPreviewEdits((current) => omitEditRows(current, Object.keys(updatesToSave)));
      setFightCardFeedback({
        type: 'success',
        message: payload.isImported
          ? `Saved ${payload.appliedManualUpdateCount || 0} value${payload.appliedManualUpdateCount === 1 ? '' : 's'} and updated ${payload.updatedFightCardRows || 0} fight-card row${payload.updatedFightCardRows === 1 ? '' : 's'}.`
          : `Saved ${payload.appliedManualUpdateCount || 0} preview value${payload.appliedManualUpdateCount === 1 ? '' : 's'}.`
      });
    } catch (err) {
      setFightCardFeedback({
        type: 'error',
        message: err.message || 'Failed to save preview progress'
      });
    } finally {
      setSavingPreviewProgressRowKey(null);
    }
  };

  const handleFightCardPreviewEditChange = (rowKey, field, value) => {
    setFightCardPreviewEdits((current) => ({
      ...current,
      [rowKey]: {
        ...(current[rowKey] || {}),
        [field]: value,
      },
    }));
  };

  useEffect(() => {
    setFinalizeFeedback(null);
    setFightCardFeedback(null);
    setFightCardPreview(null);
    setFightCardPreviewEdits({});
    setFightCardScrapeLog([]);
    setAdminAccessFeedback(null);
    setAdminToolsOpen(false);
  }, [selectedEventId]);

  const handleCarouselKeyDown = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const nextIndex = currentIndex + (event.key === 'ArrowLeft' ? -1 : 1);
    if (!events[nextIndex]) return;
    event.preventDefault();
    handleSelect(nextIndex);
    cardRefs.current[nextIndex]?.focus({ preventScroll: true });
  };

  if (isLoading || error) {
    return (
      <div>
        <h2 className="app-content-heading event-selector-heading">Events</h2>
        <div className={isLoading ? 'loading-message' : 'error-message'} role={isLoading ? 'status' : 'alert'}>
          {isLoading ? 'Loading events…' : error}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="event-selector-toolbar">
        <h2 className="app-content-heading event-selector-heading">Events</h2>
        <div className="event-season-nav" role="group" aria-label="Season navigation">
          <button
            type="button"
            className="event-season-nav__button"
            onClick={() => handleSeasonChange(previousSeasonYear)}
            disabled={!isPrevSeasonEnabled}
            aria-label={previousSeasonYear ? `Previous season, ${previousSeasonYear}` : 'Previous season'}
            title={previousSeasonYear && !isPrevSeasonEnabled ? 'Scroll to the first event to change season' : undefined}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <div className="event-season-nav__label">
            {activeSeasonYear ? `${activeSeasonYear} Season` : 'Season'}
          </div>
          <button
            type="button"
            className="event-season-nav__button"
            onClick={() => handleSeasonChange(nextSeasonYear)}
            disabled={!isNextSeasonEnabled}
            aria-label={nextSeasonYear ? `Next season, ${nextSeasonYear}` : 'Next season'}
            title={nextSeasonYear && !isNextSeasonEnabled ? 'Scroll to the last event to change season' : undefined}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="event-selector-carousel-container">
        {events.length === 0 ? (
          <div className="loading-message">No events found for this season.</div>
        ) : (
          <div className="event-poster-browser">
            <div
              id={carouselId}
              className="event-carousel"
              ref={carouselRef}
              role="group"
              aria-label="Season event posters"
              onKeyDown={handleCarouselKeyDown}
            >
              {events.map((event, idx) => (
                <EventPoster key={event.id} event={event} selected={idx === currentIndex}
                  onSelect={() => handleSelect(idx)} cardRef={(element) => { cardRefs.current[idx] = element; }} />
              ))}
            </div>
            {events.length > 1 && (
              <div className="event-poster-pager" role="group" aria-label="Event navigation">
                <button type="button" onClick={() => handleSelect(currentIndex - 1)}
                  aria-label="Previous event" aria-controls={carouselId} disabled={currentIndex === 0}>
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <span aria-live="polite" aria-atomic="true">
                  {currentIndex + 1} of {events.length}
                  <span className="sr-only"> · {selectedEvent?.name}</span>
                </span>
                <button type="button" onClick={() => handleSelect(currentIndex + 1)}
                  aria-label="Next event" aria-controls={carouselId} disabled={currentIndex === events.length - 1}>
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>
            )}
            {fightCardAnchor && (
              <a className="event-fight-card-link" href={fightCardAnchor}>
                Fight card <ChevronDown size={16} aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </div>
      {selectedEvent && userType === 'admin' && (
        <div className="event-admin-panel">
          <div className="event-admin-panel__content">
            <div className="event-admin-panel__header">
              <div className="event-admin-panel__text">
                <h3 className="app-subsection-heading event-admin-panel__title">Event admin</h3>
                {!canManageAdminActions && (
                  <AdminFeedback feedback={{ type: 'error', message: 'Admin access unavailable. Log out and back in to restore admin controls.' }} />
                )}
              </div>
              {canManageAdminActions && (
                <button
                  type="button"
                  className="event-admin-tools-toggle"
                  aria-controls={adminToolsId}
                  aria-expanded={adminToolsOpen}
                  onClick={() => setAdminToolsOpen((open) => !open)}
                >
                  {adminToolsOpen ? 'Hide admin tools' : 'Open admin tools'}
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            {canManageAdminActions && (
              <section
                id={adminToolsId}
                aria-label="Admin tools"
                className="event-admin-panel__actions"
                hidden={!adminToolsOpen}
              >
                <div className="event-admin-tool-groups">
                  <div className="event-admin-tool-group">
                    <h3 className="app-subsection-heading">Fight card</h3>
                    <div className="event-admin-action-row">
                      <button
                        type="button"
                        className={canImportFightCard ? 'event-admin-control' : 'event-admin-control event-admin-control--primary'}
                        onClick={() => handlePreviewFightCard(selectedEvent)}
                        disabled={isFightCardActionBusy}
                      >
                        {previewingEventId === selectedEvent.id
                          ? 'Scraping…'
                          : selectedEvent.has_fight_data
                          ? 'Refresh fight card preview'
                          : 'Scrape fight card'}
                      </button>
                      {canImportFightCard && (
                        <button
                          type="button"
                          className="event-admin-control event-admin-control--primary"
                          onClick={() => requestImportFightCard(selectedEvent)}
                          disabled={isFightCardActionBusy}
                        >
                          {importingEventId === selectedEvent.id ? 'Importing…' : 'Import fight card'}
                        </button>
                      )}
                      {hasFightCardPreview ? (
                        <button
                          type="button"
                          className="event-admin-control"
                          onClick={handleDiscardFightCardPreview}
                          disabled={isFightCardActionBusy || discoveringUfcEvents}
                        >
                          {fightCardPreview.isImported ? 'Close editor' : 'Discard preview'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="event-admin-control"
                          onClick={() => handleToggleImportedFightCardEditor(selectedEvent)}
                          disabled={isFightCardActionBusy || discoveringUfcEvents || selectedEvent.has_fight_data === false}
                        >
                          {openingImportedEditorEventId === selectedEvent.id ? 'Opening editor…' : 'Edit fight card'}
                        </button>
                      )}
                    </div>
                    {selectedEvent.has_fight_data === false && (
                      <p className="event-admin-tool-note">Import a fight card to enable editing and odds refresh.</p>
                    )}
                  </div>
                  <div className="event-admin-tool-group">
                    <h3 className="app-subsection-heading">Maintenance</h3>
                    <div className="event-admin-action-row">
                      <button
                        type="button"
                        className="event-admin-control"
                        onClick={() => handleRefreshOdds(selectedEvent)}
                        disabled={isFightCardActionBusy || discoveringUfcEvents || selectedEvent.has_fight_data === false}
                      >
                        {refreshingOddsEventId === selectedEvent.id ? 'Refreshing odds…' : 'Refresh odds'}
                      </button>
                      <button
                        type="button"
                        className="event-admin-control"
                        onClick={handleDiscoverUfcEvents}
                        disabled={isFightCardActionBusy || discoveringUfcEvents}
                      >
                        {discoveringUfcEvents ? 'Discovering events…' : 'Discover UFC events'}
                      </button>
                    </div>
                  </div>
                </div>
                <AdminFeedback feedback={adminAccessFeedback} />
                {showFightCardFeedback && <AdminFeedback feedback={fightCardFeedback} />}
                {showScrapeProgress && (
                  <div
                    className={`event-admin-scrape-progress event-admin-scrape-progress--${fightCardScrapeProgress.status || 'running'}`}
                    role={showScrapeFailure ? 'alert' : 'status'}
                  >
                    <div className="event-admin-scrape-progress__heading">
                      <span>{fightCardScrapeProgress.label || 'Refreshing fight card'}</span>
                      <strong>{scrapePercent}%</strong>
                    </div>
                    <div
                      className="event-admin-scrape-progress__track"
                      role="progressbar"
                      aria-label="Fight-card refresh progress"
                      aria-valuemin="0"
                      aria-valuemax="100"
                      aria-valuenow={scrapePercent}
                    >
                      <span style={{ width: `${scrapePercent}%` }} />
                    </div>
                    <div className="event-admin-scrape-progress__detail">
                      <span>{fightCardScrapeProgress.detail || 'Working…'}</span>
                      {Number.isFinite(Number(fightCardScrapeProgress.current))
                        && Number.isFinite(Number(fightCardScrapeProgress.total))
                        && Number(fightCardScrapeProgress.total) > 0 && (
                          <small>
                            {fightCardScrapeProgress.current}/{fightCardScrapeProgress.total}
                          </small>
                        )}
                    </div>
                  </div>
                )}
                <div className="event-admin-results">
                  <div>
                    <h3 className="app-subsection-heading">Results</h3>
                    {!selectedEvent.is_completed && (
                      <p className="event-admin-tool-note">Verify scores before marking the event final.</p>
                    )}
                  </div>
                  <button
                    type="button"
                    className={selectedEvent.is_completed ? 'event-admin-control' : 'event-admin-control event-admin-control--finalize'}
                    onClick={() => requestFinalizeEvent(selectedEvent)}
                    disabled={finalizingEventId === selectedEvent.id}
                  >
                    {finalizingEventId === selectedEvent.id
                      ? 'Finalizing…'
                      : selectedEvent.is_completed
                      ? 'Recalculate winners'
                      : 'Mark final & crown winners'}
                  </button>
                  <AdminFeedback feedback={finalizeFeedback} />
                </div>
                {adminToolsOpen && fightCardPreview && (
                  <div className="event-admin-import-preview">
                    <h3 className="app-subsection-heading">{fightCardPreview.isImported ? 'Imported fight card' : 'Preview details'}</h3>
                    <div className="event-admin-import-preview__stats">
                      <span>{formatCount(fightCardPreview.fightCount, 'fight')}</span>
                      <span>{formatCount(fightCardPreview.rowCount, 'row')}</span>
                      <span>{formatCount(fightCardPreview.existingFightCardRowCount, 'existing row')}</span>
                      <span>{formatCount(fightCardPreview.existingFightResultCount, 'existing result')}</span>
                    </div>
                    {previewCompletenessItems.length > 0 && (
                      <div className="event-admin-import-preview__section">
                        <h4 className="event-admin-import-preview__title">Scrape Coverage</h4>
                        <div className="event-admin-import-preview__coverage">
                          {previewCompletenessItems.map((item) => (
                            <span
                              key={item.key}
                              className={`event-admin-import-preview__coverage-pill event-admin-import-preview__coverage-pill--${item.tone}`}
                            >
                              {item.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {fightCardPreview.previewEvent && (
                      <div className="event-admin-import-preview__summary">
                        {fightCardPreview.previewEvent.name}
                        {fightCardPreview.previewEvent.venue ? ` at ${fightCardPreview.previewEvent.venue}` : ''}
                        {fightCardPreview.previewEvent.location_city
                          ? `, ${fightCardPreview.previewEvent.location_city}`
                          : ''}
                        {fightCardPreview.previewEvent.location_state
                          ? `, ${fightCardPreview.previewEvent.location_state}`
                          : ''}
                        {fightCardPreview.previewEvent.location_country
                          ? `, ${fightCardPreview.previewEvent.location_country}`
                          : ''}
                      </div>
                    )}
                    {fightCardPreview.csvFileName && (
                      <div className="event-admin-import-preview__meta">
                        Source file: {fightCardPreview.csvFileName}
                      </div>
                    )}
                    {previewStatusMessage && (
                      <div className="event-admin-import-preview__meta">
                        {previewStatusMessage}
                      </div>
                    )}
                    {fightCardPreview.eventFieldChanges?.length > 0 && (
                      <div className="event-admin-import-preview__section">
                        <h4 className="event-admin-import-preview__title">Event updates</h4>
                        <ul className="event-admin-import-preview__list">
                          {fightCardPreview.eventFieldChanges.map((change) => (
                            <li key={change.field}>
                              {change.field}: {change.from || 'empty'} {' -> '} {change.to || 'empty'}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {fightCardPreview.warnings?.length > 0 && (
                      <div className="event-admin-import-preview__section">
                        <h4 className="event-admin-import-preview__title">Warnings</h4>
                        <ul className="event-admin-import-preview__list">
                          {fightCardPreview.warnings.map((warning) => (
                            <li key={warning}>{warning}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {fightCardPreview.blockers?.length > 0 && (
                      <div className="event-admin-import-preview__section event-admin-import-preview__section--blocker">
                        <h4 className="event-admin-import-preview__title">Blockers</h4>
                        <ul className="event-admin-import-preview__list">
                          {fightCardPreview.blockers.map((blocker) => (
                            <li key={blocker}>{blocker}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {editablePreviewRows.length > 0 && (
                      <Suspense fallback={<p role="status">Loading fighter editor…</p>}>
                      <FighterDetailsEditor
                        title={fightCardPreview.isImported ? 'Fight Card Editor' : 'Fight Card Preview'}
                        rows={editablePreviewRows}
                        edits={fightCardPreviewEdits}
                        filter={previewEditorFilter}
                        onFilterChange={setPreviewEditorFilter}
                        onChange={handleFightCardPreviewEditChange}
                        onSave={(rowKey) => handleSaveFightCardPreviewProgress(selectedEvent, rowKey)}
                        onScrape={(row) => handleScrapePreviewTapologyFighter(selectedEvent, row)}
                        onScrapeAll={() => handleScrapeAllPreviewTapologyFighters(selectedEvent)}
                        busy={isFightCardActionBusy}
                        savingKey={savingPreviewProgressRowKey}
                        scrapingKeys={scrapingPreviewTapologyRowKeys}
                        scrapeProgress={previewTapologyScrapeProgress}
                        saveLabel={fightCardPreview.isImported ? 'Save Changes' : 'Save Progress'}
                      />
                      </Suspense>
                    )}
                    <div className="event-admin-import-preview__section event-admin-scrape-log">
                      <div className="event-admin-scrape-log__header">
                        <div>
                          <h4 className="event-admin-import-preview__title">Fighter Source Scrape Log</h4>
                          <div className="event-admin-import-preview__meta">Newest attempts first</div>
                        </div>
                        <button
                          type="button"
                          className="event-admin-scrape-log__refresh"
                          onClick={() => loadFightCardScrapeLog(selectedEvent)}
                          disabled={loadingFightCardScrapeLog}
                          aria-label="Refresh fighter source scrape log"
                          title="Refresh fighter source scrape log"
                        >
                          <RefreshCw size={16} aria-hidden="true" />
                        </button>
                      </div>
                      <div className="event-admin-scrape-log__entries">
                        {fightCardScrapeLog.map((entry) => {
                          const status = entry.status || 'failed';
                          const fighterLabel = entry.fighterName
                            || (entry.fighterId ? `Fighter ${entry.fighterId}` : 'Unknown fighter');
                          return (
                            <div key={entry.id} className={`event-admin-scrape-log__entry event-admin-scrape-log__entry--${status}`}>
                              <div className="event-admin-scrape-log__summary">
                                <strong>{fighterLabel}</strong>
                                <span className="event-admin-scrape-log__status">{status}</span>
                                <time dateTime={entry.createdAt}>
                                  {new Date(entry.createdAt).toLocaleString([], {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: 'numeric',
                                    minute: '2-digit'
                                  })}
                                </time>
                              </div>
                              <div className="event-admin-scrape-log__detail">
                                Source: {SCRAPE_SOURCE_LABELS[entry.source] || entry.source || 'Unknown'}
                                {entry.updatedFields?.length > 0
                                  ? ` · Updated: ${formatScrapeFields(entry.updatedFields)}`
                                  : ' · No fight-card fields changed'}
                              </div>
                              {entry.fieldsMissing?.length > 0 && (
                                <div className="event-admin-scrape-log__missing">
                                  Missing: {formatScrapeFields(entry.fieldsMissing)}
                                </div>
                              )}
                              {entry.streakDetail && (
                                <div className="event-admin-scrape-log__streak">Streak: {entry.streakDetail}</div>
                              )}
                              {entry.tapologyError && (
                                <div className="event-admin-scrape-log__error">Source error: {entry.tapologyError}</div>
                              )}
                              {entry.fallbackError && (
                                <div className="event-admin-scrape-log__error">Fallback: {entry.fallbackError}</div>
                              )}
                              {entry.warnings?.map((warning) => (
                                <div key={warning} className="event-admin-scrape-log__warning">{warning}</div>
                              ))}
                            </div>
                          );
                        })}
                        {fightCardScrapeLog.length === 0 && (
                          <div className="event-admin-stats-editor__empty">
                            {loadingFightCardScrapeLog ? 'Loading scrape attempts...' : 'No fighter source scrape attempts recorded for this event.'}
                          </div>
                        )}
                      </div>
                    </div>
                    {fightCardPreview.previewToken && fightCardPreview.expiresAt && (
                      <div className="event-admin-import-preview__expiry">
                        {fightCardPreview.isImported ? 'Editor session' : 'Preview token'} ready until {new Date(fightCardPreview.expiresAt).toLocaleTimeString([], {
                          hour: 'numeric',
                          minute: '2-digit'
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(adminConfirmation)}
        title={adminConfirmation?.title || ''}
        summary={adminConfirmation?.summary || ''}
        details={adminConfirmation?.details || []}
        confirmLabel={adminConfirmation?.confirmLabel || 'Confirm'}
        tone={adminConfirmation?.tone || 'caution'}
        onCancel={() => setAdminConfirmation(null)}
        onConfirm={handleAdminConfirmation}
      />
    </>
  );
}

export default EventSelector;
