export const VALID_WORKSPACE_VIEWS = new Set(['picks', 'props', 'leaderboard', 'highlights']);

export function resolveWorkspaceState(search = '', storedEventId = null) {
  const params = new URLSearchParams(search);
  const requestedView = params.get('view');
  const tape = params.get('tape');
  return {
    ...(/^\d{4}$/.test(tape) && { tapeYear: Number(tape) }),
    eventId: params.get('event') || storedEventId || null,
    view: VALID_WORKSPACE_VIEWS.has(requestedView) ? requestedView : 'picks',
    hasValidView: VALID_WORKSPACE_VIEWS.has(requestedView),
  };
}

export function buildWorkspaceSearch(eventId, view, tapeYear = null) {
  const params = new URLSearchParams();
  if (eventId !== null && eventId !== undefined && eventId !== '') {
    params.set('event', String(eventId));
  }
  params.set('view', VALID_WORKSPACE_VIEWS.has(view) ? view : 'picks');
  if (tapeYear) params.set('tape', String(tapeYear));
  return `?${params.toString()}`;
}
