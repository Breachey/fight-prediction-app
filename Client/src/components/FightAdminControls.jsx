import React, { lazy, Suspense, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import ConfirmDialog from './ConfirmDialog';

const FightDetailsPanel = lazy(() => import('./FightDetailsPanel'));
const NEUTRAL_RESULTS = [
  ['draw', 'Draw'],
  ['no_contest', 'No contest'],
];

export default function FightAdminControls({ fight, eventId, resultLabel, onResult, onCancelFight, onDetailsSaved }) {
  const panelId = useId();
  const resultHeadingRef = useRef(null);
  const pending = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [editingResult, setEditingResult] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const busy = feedback?.type === 'pending';
  const showResultChoices = !fight.is_canceled && (!fight.is_completed || editingResult);

  const corners = [
    { corner: 'red', label: 'Red corner', id: fight.fighter1_id, name: fight.fighter1_name },
    { corner: 'blue', label: 'Blue corner', id: fight.fighter2_id, name: fight.fighter2_name },
  ];
  const winner = corners.find(({ id }) => fight.winner != null && String(id) === String(fight.winner));
  const resultSummary = winner ? `Winner: ${winner.name}` : resultLabel || 'Completed';

  const submit = async ({ request, progress, success, failure }) => {
    if (pending.current) return;
    pending.current = true;
    setFeedback({ type: 'pending', message: progress });
    try {
      await request();
      setEditingResult(false);
      setFeedback({ type: 'success', message: success });
      resultHeadingRef.current?.focus({ preventScroll: true });
    } catch (error) {
      console.error('Fight admin action failed:', error);
      setFeedback({ type: 'error', message: failure });
    } finally {
      pending.current = false;
    }
  };

  const saveResult = (winnerId, resultType) => submit({
    request: () => onResult(winnerId, resultType),
    progress: resultType ? 'Saving result…' : 'Clearing result…',
    success: resultType ? 'Result saved.' : 'Result cleared.',
    failure: resultType ? 'Could not save the result. Try again.' : 'Could not clear the result. Try again.',
  });

  const cancelFight = () => {
    setConfirmCancel(false);
    return submit({
      request: onCancelFight,
      progress: 'Canceling fight…',
      success: 'Fight canceled.',
      failure: 'Could not cancel the fight. Try again.',
    });
  };

  return (
    <div className="fight-admin">
      <button
        type="button"
        className="fight-admin__button fight-admin__toggle"
        aria-label={`Admin controls for ${fight.fighter1_name} vs. ${fight.fighter2_name}`}
        aria-controls={panelId}
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
      >
        Admin controls
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div id={panelId} className="fight-admin__content" hidden={!expanded}>
        {expanded && (
          <>
            <div className="fight-admin__result">
              <div className="fight-admin__result-header">
                <div>
                  <h4 ref={resultHeadingRef} tabIndex={-1} className="app-subsection-heading fight-admin__heading">
                    {fight.is_completed || fight.is_canceled ? 'Fight result' : 'Record result'}
                  </h4>
                  {fight.is_canceled && <p className="fight-admin__summary">Canceled</p>}
                  {!fight.is_canceled && fight.is_completed && <p className="fight-admin__summary">{resultSummary}</p>}
                </div>
                {!fight.is_canceled && fight.is_completed && (
                  <button type="button" className="fight-admin__button" disabled={busy}
                    onClick={() => setEditingResult((current) => !current)}>
                    {editingResult ? 'Done editing' : 'Edit result'}
                  </button>
                )}
              </div>
              {showResultChoices && (
                <div className="fight-admin__corners" role="group" aria-label="Record a winner">
                  {corners.map(({ corner, label, id, name }) => (
                    <button key={corner} type="button" aria-label={`Record ${name} as winner, ${label}`}
                      className={`fight-admin__button fight-admin__corner fight-admin__corner--${corner}`}
                      aria-pressed={winner?.corner === corner} disabled={busy}
                      onClick={() => saveResult(id, 'winner')}>
                      <span className="fight-admin__corner-label">{label}</span>
                      {winner?.corner === corner && <Check size={16} aria-hidden="true" />}
                      <strong>{name}</strong>
                    </button>
                  ))}
                </div>
              )}
              {!fight.is_canceled && (
                <div className="fight-admin__actions">
                  {showResultChoices && (
                    <div className="fight-admin__actions" role="group" aria-label="Record a neutral result">
                      {NEUTRAL_RESULTS.map(([type, label]) => (
                        <button key={type} type="button" className="fight-admin__button" disabled={busy}
                          aria-pressed={fight.result_type === type} onClick={() => saveResult(null, type)}>
                          {fight.result_type === type && <Check size={16} aria-hidden="true" />}
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="fight-admin__actions fight-admin__result-actions">
                    {showResultChoices && fight.is_completed && (
                      <button type="button" className="fight-admin__button" disabled={busy}
                        onClick={() => saveResult(null, null)}>
                        Clear result
                      </button>
                    )}
                    <button type="button" className="fight-admin__button fight-admin__button--danger"
                      disabled={busy} onClick={() => setConfirmCancel(true)}>
                      Cancel fight
                    </button>
                  </div>
                </div>
              )}
              {feedback && (
                <p className="fight-admin__feedback" role={feedback.type === 'error' ? 'alert' : 'status'}>
                  {feedback.message}
                </p>
              )}
            </div>
            <Suspense fallback={<p className="fight-admin__feedback" role="status">Loading fighter editor…</p>}>
              <FightDetailsPanel eventId={eventId} fightId={fight.id} onSaved={onDetailsSaved} />
            </Suspense>
          </>
        )}
      </div>
      {confirmCancel && (
        <ConfirmDialog open title="Cancel this fight?" tone="danger"
          summary={`${fight.fighter1_name} vs. ${fight.fighter2_name} will be marked canceled. Any saved result and scored picks for this fight will be cleared.`}
          cancelLabel="Keep fight" confirmLabel="Cancel fight"
          onConfirm={cancelFight} onCancel={() => setConfirmCancel(false)} />
      )}
    </div>
  );
}
