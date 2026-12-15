const eventYear = event => Number(event?.date?.slice(0, 4)) || null;

function defaultCard(cards) {
  const finale = cards.at(-1);
  if (finale?.has_season_recap) return finale;
  return cards.find(card => !card.is_completed) || finale;
}

export function seasonSelection(events, year) {
  const target = defaultCard(events.filter(event => eventYear(event) === year));
  if (!target) return null;
  return { eventId: target.id, tapeYear: target.has_season_recap ? year : null };
}

// Keep the recap separate from the real cards used by event APIs and admin tools.
export function seasonCarousel(events, selectedId, tapeYear, currentYear = new Date().getFullYear()) {
  const years = [...new Set(events.map(eventYear).filter(Boolean))].sort((a, b) => b - a);
  const selected = events.find(event => String(event.id) === String(selectedId));
  const requested = tapeYear && events.some(event => eventYear(event) === tapeYear && event.has_season_recap);
  const year = requested ? tapeYear : eventYear(selected) || (years.includes(currentYear) ? currentYear : years[0]);
  const cards = events.filter(event => eventYear(event) === year);
  const finale = cards.at(-1);
  const showTape = Boolean(finale?.has_season_recap && (requested || !selected));
  const target = showTape ? finale : selected || defaultCard(cards);
  if (finale?.has_season_recap) cards.push({ tapeYear: year, name: `${year} Tale of the Tape` });
  return {
    years, year, cards, index: showTape ? cards.length - 1 : cards.indexOf(target),
    eventId: target?.id, tapeYear: showTape ? year : null,
  };
}
