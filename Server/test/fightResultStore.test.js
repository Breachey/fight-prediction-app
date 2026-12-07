const assert = require('node:assert/strict');
const test = require('node:test');
const { createFightResultStore } = require('../lib/fightResultStore');

const missingColumn = { code: '42703', message: 'column fight_results.finish_method does not exist' };
const missingSchemaCacheColumn = { code: 'PGRST204', message: "Could not find the 'finish_round' column of 'fight_results' in the schema cache" };
const outcome = { fight_id: 1, fighter_id: 2, result_type: 'winner', is_completed: true };

function fixture({ onRead, onSave }) {
  const calls = [];
  const store = createFightResultStore({
    from(table) {
      assert.equal(table, 'fight_results');
      return {
        select(fields) {
          return {
            in(column, values) {
              calls.push({ fields, column, values });
              return onRead(fields);
            },
          };
        },
        upsert([row], options) {
          calls.push({ row, options });
          return onSave(row);
        },
      };
    },
  });
  return { store, calls };
}

test('fight results retry missing finish columns with the same fight filter', async () => {
  const { store, calls } = fixture({
    onRead: (fields) => fields.includes('finish_method') ? { error: missingColumn } : { data: [outcome] },
  });
  assert.deepEqual(await store.read((query) => query.in('fight_id', [1])), { data: [outcome] });
  assert.deepEqual(calls.map(({ column, values }) => ({ column, values })), [
    { column: 'fight_id', values: [1] },
    { column: 'fight_id', values: [1] },
  ]);
  assert.equal(calls[1].fields, 'fight_id, fighter_id, is_completed, result_type');
});

test('fight results retain finish metadata on the migrated schema', async () => {
  const result = { ...outcome, finish_method: 'Decision', finish_round: 3 };
  const { store, calls } = fixture({ onRead: () => ({ data: [result] }) });
  assert.deepEqual(await store.read((query) => query.in('fight_id', [1])), { data: [result] });
  assert.equal(calls.length, 1);
});

test('unrelated read failures do not fall back to the legacy columns', async () => {
  const error = { code: '42703', message: 'column fight_results.result_type does not exist' };
  const { store, calls } = fixture({ onRead: () => ({ error }) });
  assert.deepEqual(await store.read((query) => query.in('fight_id', [1])), { error });
  assert.equal(calls.length, 1);
});

test('admin can save a plain outcome before the migration without dropping supplied finish details', async () => {
  const { store, calls } = fixture({
    onSave: (row) => 'finish_round' in row ? { error: missingSchemaCacheColumn } : { error: null },
  });
  assert.deepEqual(await store.save({ ...outcome, finish_method: null, finish_round: null }), { error: null });
  assert.deepEqual(calls[1], { row: outcome, options: { onConflict: ['fight_id'] } });

  assert.deepEqual(await store.save({ ...outcome, finish_method: 'Decision', finish_round: 3 }), {
    error: missingSchemaCacheColumn,
    finishDetailsUnavailable: true,
  });
  assert.equal(calls.length, 3);
});
