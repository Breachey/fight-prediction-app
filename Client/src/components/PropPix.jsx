import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, CircleAlert, Flag, LockKeyhole, Plus, X } from 'lucide-react';
import { API_URL } from '../config';
import { fetchWithAdminSession, hasActiveAdminSession } from '../utils/adminSession';
import { fetchWithUserSession } from '../utils/userSession';
import { cachedFetchJson, invalidateCache } from '../utils/apiCache';
import ConfirmDialog from './ConfirmDialog';
import './PropPix.css';

const WAGER_PRESETS = ['1 Shot', '2 Shots', '3 Shots', 'Drink', 'Dinner'];
const EMPTY_DRAFT = {
  question: '',
  responseType: 'options',
  options: ['', ''],
  wagerLabel: '1 Shot',
  customWager: '',
};
const TABS = [['open', 'Open bets'], ['closed', 'Results']];
const STATUS_LABELS = {
  open: 'Open',
  claim_pending: 'Awaiting confirmation',
  closed: 'Settled',
  cancelled: 'Canceled',
};

function formatTimestamp(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function getVoteLabel(bet, vote) {
  return vote.response_text || bet.options.find((option) => String(option.id) === String(vote.option_id))?.label || '';
}

function ActionError({ message }) {
  if (!message) return null;
  return <p className="prop-pix-feedback is-error" role="alert"><CircleAlert size={17} aria-hidden="true" />{message}</p>;
}

function BetComposer({ id, draft, setDraft, pending, error, onSave, onClose }) {
  const questionRef = useRef(null);
  const [validation, setValidation] = useState('');

  useEffect(() => {
    questionRef.current?.focus({ preventScroll: true });
  }, []);

  const changeDraft = (patch) => {
    setDraft((previous) => ({ ...previous, ...patch }));
    if (validation) setValidation('');
  };

  const submit = (event) => {
    event.preventDefault();
    const question = draft.question.trim();
    const options = draft.options.map((option) => option.trim());
    const wager = draft.wagerLabel === 'custom' ? draft.customWager.trim() : draft.wagerLabel;
    if (question.length < 3) return setValidation('Enter a question with at least 3 characters.');
    if (!wager) return setValidation('Enter a wager.');
    if (draft.responseType === 'options' && (
      options.some((option) => !option) || new Set(options.map((option) => option.toLowerCase())).size !== options.length
    )) {
      return setValidation('Enter a different answer for each option.');
    }
    onSave({ question, response_type: draft.responseType, options: draft.responseType === 'options' ? options : [], wager_label: wager });
  };

  return (
    <form className="prop-pix-composer" id={id} aria-label="Create a Prop Pix bet" onSubmit={submit}>
      <h3 className="app-subsection-heading">Create a bet</h3>
      <fieldset className="prop-pix-form-fields" disabled={pending}>
        <div className="prop-pix-form-grid">
          <label className="prop-pix-field">
            <span>Question</span>
            <input ref={questionRef} value={draft.question} onChange={(event) => changeDraft({ question: event.target.value })}
              placeholder="Will the main event go the distance?" maxLength={240} required />
          </label>
          <label className="prop-pix-field">
            <span>Wager</span>
            <select value={draft.wagerLabel} onChange={(event) => changeDraft({ wagerLabel: event.target.value })}>
              {WAGER_PRESETS.map((wager) => <option key={wager} value={wager}>{wager}</option>)}
              <option value="custom">Custom wager</option>
            </select>
          </label>
        </div>
        {draft.wagerLabel === 'custom' && (
          <label className="prop-pix-field">
            <span>Custom wager</span>
            <input value={draft.customWager} onChange={(event) => changeDraft({ customWager: event.target.value })}
              placeholder="Loser buys tacos" maxLength={80} required />
          </label>
        )}
        <fieldset className="prop-pix-options">
          <legend>Answer format</legend>
          <div className="prop-pix-choices">
            <label className="prop-pix-choice">
              <input type="radio" name={id + '-format'} checked={draft.responseType === 'options'}
                onChange={() => changeDraft({ responseType: 'options' })} />
              <span>Set options</span>
            </label>
            <label className="prop-pix-choice">
              <input type="radio" name={id + '-format'} checked={draft.responseType === 'manual'}
                onChange={() => changeDraft({ responseType: 'manual' })} />
              <span>Write-in answers</span>
            </label>
          </div>
        </fieldset>
        {draft.responseType === 'options' && (
          <fieldset className="prop-pix-options">
            <legend>Options</legend>
            <div className="prop-pix-option-editor">
              {draft.options.map((option, index) => (
                <div className="prop-pix-option-row" key={index}>
                  <input aria-label={`Option ${index + 1}`} value={option} placeholder={`Option ${index + 1}`} maxLength={120} required
                    onChange={(event) => changeDraft({ options: draft.options.map((value, position) => position === index ? event.target.value : value) })} />
                  {index >= 2 && (
                    <button className="prop-pix-icon-button" type="button" aria-label={`Remove option ${index + 1}`}
                      onClick={() => changeDraft({ options: draft.options.filter((_, position) => position !== index) })}>
                      <X size={17} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
              {draft.options.length < 12 && (
                <button className="prop-pix-secondary-button" type="button"
                  onClick={() => changeDraft({ options: [...draft.options, ''] })}>
                  <Plus size={16} aria-hidden="true" /> Add option
                </button>
              )}
            </div>
          </fieldset>
        )}
      </fieldset>
      <ActionError message={validation || error} />
      <div className="prop-pix-actions">
        <button className="prop-pix-primary-button" type="submit" disabled={pending}>{pending ? 'Creating…' : 'Create bet'}</button>
        <button className="prop-pix-link-button" type="button" onClick={onClose} disabled={pending}>Close</button>
      </div>
    </form>
  );
}

function BetCard({ bet, userId, canManageAdminActions, pending, error, submitAction, onCancel }) {
  const questionId = useId();
  const [answer, setAnswer] = useState('');
  const [claimOpen, setClaimOpen] = useState(false);
  const [outcomeOption, setOutcomeOption] = useState('');
  const [customOutcome, setCustomOutcome] = useState('');
  const isOptionsBet = bet.response_type === 'options';
  const pendingClaim = bet.claims.find((claim) => claim.status === 'pending');
  const ownClaim = pendingClaim && String(pendingClaim.claimant_user_id) === String(userId);
  const canVote = bet.status === 'open' && !bet.my_vote;
  const canClaim = bet.status === 'open' && bet.my_vote;
  const canCancel = String(bet.creator_user_id) === String(userId) && ['open', 'claim_pending'].includes(bet.status);
  const timestamp = bet.closed_at || bet.created_at;
  const outcome = isOptionsBet && outcomeOption !== 'other'
    ? bet.options.find((option) => String(option.id) === outcomeOption)?.label?.trim() || ''
    : customOutcome.trim();

  const vote = (event) => {
    event.preventDefault();
    if (!answer.trim()) return;
    submitAction(bet.id, 'vote', `/prop-pix/${bet.id}/vote`, {
      body: { option_id: isOptionsBet ? answer : null, response_text: isOptionsBet ? null : answer.trim() },
      success: 'Pick saved.',
      fallback: 'Could not save your pick. Try again.',
    });
  };

  const claim = (event) => {
    event.preventDefault();
    if (!outcome) return;
    submitAction(bet.id, 'claim', `/prop-pix/${bet.id}/claim`, {
      body: { outcome_text: outcome },
      success: 'Outcome reported. Waiting for another voter to confirm.',
      fallback: 'Could not report the outcome. Try again.',
      onSuccess: () => {
        setClaimOpen(false);
        setOutcomeOption('');
        setCustomOutcome('');
      },
    });
  };

  const closeBet = (asAdmin) => {
    const path = `/prop-pix/${bet.id}/claim/${pendingClaim.id}`;
    submitAction(bet.id, asAdmin ? 'admin' : 'confirm', asAdmin ? `/admin${path}/close` : `${path}/confirm`, {
      asAdmin,
      success: 'Bet settled. Results are ready.',
      fallback: 'Could not settle the bet. Try again.',
    });
  };

  return (
    <article className="prop-pix-card" aria-labelledby={questionId} aria-busy={Boolean(pending)} data-prop-bet-id={bet.id}>
      <header className="prop-pix-card-header">
        <div className="prop-pix-card-topline">
          <span className={`prop-pix-status is-${bet.status}`}>{STATUS_LABELS[bet.status]}</span>
          <span className="prop-pix-wager"><span>Wager</span> {bet.wager_label}</span>
        </div>
        <h3 id={questionId}>{bet.question}</h3>
        <p className="prop-pix-card-meta">Started by {bet.creator_username} <span aria-hidden="true">·</span> {bet.participant_count} {bet.participant_count === 1 ? 'vote' : 'votes'}</p>
      </header>

      {canVote && (
        <form className="prop-pix-vote-area" onSubmit={vote}>
          {isOptionsBet ? (
            <fieldset className="prop-pix-options" disabled={Boolean(pending)}>
              <legend>Your pick</legend>
              <div className="prop-pix-choices">
                {bet.options.map((option) => (
                  <label key={option.id} className="prop-pix-choice">
                    <input type="radio" name={questionId + '-vote'} value={option.id}
                      checked={answer === String(option.id)} onChange={(event) => setAnswer(event.target.value)} />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <label className="prop-pix-field">
              <span>Your pick</span>
              <input value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Write your answer"
                maxLength={240} required disabled={Boolean(pending)} />
            </label>
          )}
          <button className="prop-pix-primary-button" type="submit" disabled={Boolean(pending) || !answer.trim()}>
            {pending === 'vote' ? 'Saving…' : 'Lock in pick'}
          </button>
        </form>
      )}

      {bet.status === 'closed' && (
        <div className="prop-pix-outcome">
          <div><span className="prop-pix-label">Outcome</span><strong>{bet.outcome_text}</strong></div>
          {bet.my_result && (
            <span className={`prop-pix-result is-${bet.my_result.is_correct ? 'correct' : 'owed'}`}>
              {bet.my_result.is_correct ? 'You won' : `You owe ${bet.my_result.wager_label}`}
            </span>
          )}
        </div>
      )}

      {bet.my_vote && (
        <div className="prop-pix-vote-summary">
          <div className="prop-pix-your-vote">
            {bet.status === 'open' ? <LockKeyhole size={17} aria-hidden="true" /> : <Check size={17} aria-hidden="true" />}
            <div><span className="prop-pix-label">Your pick</span><strong>{getVoteLabel(bet, bet.my_vote)}</strong></div>
          </div>
          {bet.votes.length > 0 && (
            <details className="prop-pix-voter-list">
              <summary>Group votes <span>{bet.votes.length}</span><ChevronDown size={16} aria-hidden="true" /></summary>
              <ul>
                {bet.votes.map((vote) => (
                  <li key={vote.id}><strong>{vote.username}</strong><span>{getVoteLabel(bet, vote)}</span></li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {bet.status === 'claim_pending' && pendingClaim && (
        <div className="prop-pix-claim-box">
          <div>
            <span className="prop-pix-label">Reported by {pendingClaim.claimant_username}</span>
            <strong>{pendingClaim.outcome_text}</strong>
          </div>
          {ownClaim && <small>Waiting for another voter to confirm.</small>}
          {((bet.my_vote && !ownClaim) || canManageAdminActions) && (
            <div className="prop-pix-actions">
              {bet.my_vote && !ownClaim && (
                <button className="prop-pix-primary-button" type="button" onClick={() => closeBet(false)} disabled={Boolean(pending)}>
                  {pending === 'confirm' ? 'Confirming…' : 'Agree and close bet'}
                </button>
              )}
              {canManageAdminActions && (
                <button className="prop-pix-secondary-button" type="button" onClick={() => closeBet(true)} disabled={Boolean(pending)}>
                  {pending === 'admin' ? 'Closing…' : 'Admin close bet'}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {canClaim && claimOpen && (
        <form className="prop-pix-claim-editor" onSubmit={claim}>
          {isOptionsBet && (
            <label className="prop-pix-field">
              <span>Outcome</span>
              <select value={outcomeOption} onChange={(event) => setOutcomeOption(event.target.value)} required disabled={Boolean(pending)}>
                <option value="">Choose the outcome</option>
                {bet.options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                <option value="other">Other</option>
              </select>
            </label>
          )}
          {(!isOptionsBet || outcomeOption === 'other') && (
            <label className="prop-pix-field">
              <span>{isOptionsBet ? 'Other outcome' : 'Outcome'}</span>
              <input value={customOutcome} onChange={(event) => setCustomOutcome(event.target.value)}
                maxLength={240} required disabled={Boolean(pending)} />
            </label>
          )}
          <div className="prop-pix-actions">
            <button className="prop-pix-primary-button" type="submit" disabled={Boolean(pending) || !outcome}>
              {pending === 'claim' ? 'Submitting…' : 'Submit claim'}
            </button>
            <button className="prop-pix-link-button" type="button" onClick={() => setClaimOpen(false)} disabled={Boolean(pending)}>Close</button>
          </div>
        </form>
      )}
      <ActionError message={error} />
      <footer className="prop-pix-card-footer">
        <time dateTime={timestamp}>{formatTimestamp(timestamp)}</time>
        <div className="prop-pix-actions">
          {canClaim && !claimOpen && (
            <button className="prop-pix-link-button" type="button" onClick={() => setClaimOpen(true)} disabled={Boolean(pending)}>
              <Flag size={15} aria-hidden="true" /> Report outcome
            </button>
          )}
          {canCancel && (
            <button className="prop-pix-link-button is-danger" type="button" onClick={() => onCancel(bet)} disabled={Boolean(pending)}>
              {pending === 'cancel' ? 'Canceling…' : 'Cancel bet'}
            </button>
          )}
        </div>
      </footer>
    </article>
  );
}

export default function PropPix({ eventId, userId, userType, focusKey }) {
  const id = useId();
  const regionRef = useRef(null);
  const newBetRef = useRef(null);
  const loadSequence = useRef(0);
  const actionsInFlight = useRef(new Set());
  const [bets, setBets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [activeTab, setActiveTab] = useState('open');
  const [pending, setPending] = useState({});
  const [actionErrors, setActionErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [cancelBet, setCancelBet] = useState(null);
  const canManageAdminActions = userType === 'admin' && hasActiveAdminSession();

  const loadBets = useCallback(async (force = false) => {
    if (!eventId || !userId) return;
    const sequence = ++loadSequence.current;
    setLoading(true);
    setLoadError(false);
    try {
      const cacheKey = `prop-pix:${userId}:${eventId}`;
      if (force) invalidateCache(cacheKey);
      const data = await cachedFetchJson(`${API_URL}/events/${eventId}/prop-pix`, {
        cacheKey,
        ttlMs: 30000,
        privateCache: true,
        staleWhileRevalidate: !force,
        force,
        fetcher: fetchWithUserSession,
        fetchOptions: { cache: 'no-store' },
      });
      if (sequence === loadSequence.current) setBets(Array.isArray(data) ? data : []);
    } catch {
      if (sequence === loadSequence.current) setLoadError(true);
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [eventId, userId]);

  useEffect(() => {
    loadBets();
    return () => { loadSequence.current += 1; };
  }, [loadBets]);

  useEffect(() => {
    if (!focusKey || !eventId) return undefined;
    const frame = requestAnimationFrame(() => {
      regionRef.current?.scrollIntoView({ block: 'start' });
      regionRef.current?.querySelector('h2')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [eventId, focusKey]);

  const submitAction = async (key, action, path, { body, asAdmin, onSuccess, success, fallback }) => {
    if (actionsInFlight.current.has(key)) return;
    actionsInFlight.current.add(key);
    setPending((previous) => ({ ...previous, [key]: action }));
    setActionErrors((previous) => ({ ...previous, [key]: '' }));
    setNotice('');
    try {
      const fetcher = asAdmin ? fetchWithAdminSession : fetchWithUserSession;
      const response = await fetcher(API_URL + path, {
        method: 'POST',
        ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || fallback);
      }
      onSuccess?.();
      setNotice(success);
      await loadBets(true);
    } catch (error) {
      setActionErrors((previous) => ({ ...previous, [key]: error.message || fallback }));
    } finally {
      actionsInFlight.current.delete(key);
      setPending((previous) => ({ ...previous, [key]: null }));
    }
  };

  const closeComposer = () => {
    setComposerOpen(false);
    const focusTarget = newBetRef.current?.disabled ? regionRef.current?.querySelector('h2') : newBetRef.current;
    focusTarget?.focus({ preventScroll: true });
  };

  const createBet = (body) => submitAction('create', 'create', `/events/${eventId}/prop-pix`, {
    body,
    success: 'Bet created.',
    fallback: 'Could not create the bet. Try again.',
    onSuccess: () => {
      setDraft(EMPTY_DRAFT);
      closeComposer();
      setActiveTab('open');
    },
  });

  const confirmCancellation = () => {
    const bet = cancelBet;
    setCancelBet(null);
    submitAction(bet.id, 'cancel', `/prop-pix/${bet.id}/cancel`, {
      success: 'Bet canceled.',
      fallback: 'Could not cancel the bet. Try again.',
    });
  };

  const betsByTab = {
    open: bets.filter((bet) => ['open', 'claim_pending'].includes(bet.status)),
    closed: bets.filter((bet) => ['closed', 'cancelled'].includes(bet.status)),
  };

  const handleTabKey = (event) => {
    const { key } = event;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    const nextTab = key === 'Home' || (key !== 'End' && activeTab === 'closed') ? 'open' : 'closed';
    setActiveTab(nextTab);
    document.getElementById(`${id}-${nextTab}`)?.focus();
  };

  if (!eventId) return null;

  return (
    <section className="prop-pix-container" aria-labelledby={id + '-title'} ref={regionRef}>
      <header className="prop-pix-header">
        <div>
          <h2 className="app-page-heading" id={id + '-title'} tabIndex={-1}>Prop Pix</h2>
          <p className="prop-pix-subtitle">Side bets for this event. No leaderboard points.</p>
        </div>
        <button ref={newBetRef} className="prop-pix-primary-button prop-pix-create-button" type="button"
          aria-expanded={composerOpen} aria-controls={id + '-composer'} disabled={Boolean(pending.create)}
          onClick={() => composerOpen ? closeComposer() : setComposerOpen(true)}>
          {composerOpen ? <X size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
          {composerOpen ? 'Close form' : 'New bet'}
        </button>
      </header>

      <div id={id + '-composer'} hidden={!composerOpen}>
        {composerOpen && (
          <BetComposer id={id + '-form'} draft={draft} setDraft={setDraft} pending={Boolean(pending.create)}
            error={actionErrors.create} onSave={createBet} onClose={closeComposer} />
        )}
      </div>
      <div className="prop-pix-feedback is-success" role="status">
        {notice && <><Check size={17} aria-hidden="true" />{notice}</>}
      </div>

      <div className="prop-pix-tabs" role="tablist" aria-label="Prop Pix status" onKeyDown={handleTabKey}>
        {TABS.map(([key, label]) => (
          <button key={key} type="button" id={`${id}-${key}`} role="tab" aria-selected={activeTab === key}
            aria-controls={`${id}-${key}-bets`} tabIndex={activeTab === key ? 0 : -1} onClick={() => setActiveTab(key)}>
            {label} <span>{betsByTab[key].length}</span>
          </button>
        ))}
      </div>

      {TABS.map(([key]) => (
        <div key={key} id={`${id}-${key}-bets`} role="tabpanel" aria-labelledby={`${id}-${key}`}
          hidden={activeTab !== key} tabIndex={0}>
          {loadError && (
            <div className="prop-pix-empty">
              <ActionError message="Could not load Prop Pix." />
              <button className="prop-pix-secondary-button" type="button" onClick={() => loadBets(true)}>Try again</button>
            </div>
          )}
          {loading && !bets.length && <p className="prop-pix-empty" role="status">Loading Prop Pix…</p>}
          {!loading && !loadError && betsByTab[key].length === 0 && (
            <div className="prop-pix-empty">
              <strong>{key === 'open' ? 'No open bets yet' : 'No results yet'}</strong>
              <p>{key === 'open' ? 'Start a bet for the group.' : 'Settled and canceled bets appear here.'}</p>
            </div>
          )}
          <div className="prop-pix-list">
            {betsByTab[key].map((bet) => (
              <BetCard key={bet.id} bet={bet} userId={userId} canManageAdminActions={canManageAdminActions}
                pending={pending[bet.id]} error={actionErrors[bet.id]} submitAction={submitAction} onCancel={setCancelBet} />
            ))}
          </div>
        </div>
      ))}

      <ConfirmDialog open={Boolean(cancelBet)} tone="danger" title="Cancel this bet?"
        summary="This bet will move to Results as canceled." confirmLabel="Cancel bet" cancelLabel="Keep bet"
        onConfirm={confirmCancellation} onCancel={() => setCancelBet(null)} />
    </section>
  );
}
