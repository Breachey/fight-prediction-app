const FIGHTER_REACTION_RANKING_LIMIT = 5;

function summarizeFighterReactions(rows, { ranked = false } = {}) {
  const fighters = new Map();
  for (const row of rows) {
    const side = row.reminder_type === 'heart_eyes' ? 'liked'
      : (row.reminder_type == null || row.reminder_type === 'broken_heart') ? 'disliked'
      : null;
    if (!side || row.fighter_id == null) continue;

    const id = String(row.fighter_id);
    if (!fighters.has(id)) fighters.set(id, { fighter_id: row.fighter_id, fighter_name: '', liked: 0, disliked: 0 });
    const fighter = fighters.get(id);
    fighter.fighter_name ||= row.fighter_name?.trim() || '';
    fighter[side] += 1;
  }

  const sortByName = (a, b) => a.fighter_name.localeCompare(b.fighter_name)
    || String(a.fighter_id).localeCompare(String(b.fighter_id));
  const entriesFor = (side) => {
    const entries = [...fighters.values()]
      .filter((fighter) => fighter[side] > 0)
      .map(({ fighter_id, fighter_name, [side]: count }) => ({
        fighter_id,
        fighter_name: fighter_name || `Fighter ${fighter_id}`,
        ...(ranked && { count }),
      }));
    return ranked
      ? entries.sort((a, b) => b.count - a.count || sortByName(a, b)).slice(0, FIGHTER_REACTION_RANKING_LIMIT)
      : entries.sort(sortByName);
  };

  return { liked: entriesFor('liked'), disliked: entriesFor('disliked') };
}

module.exports = { summarizeFighterReactions };
