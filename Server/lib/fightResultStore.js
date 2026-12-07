const BASE_FIELDS = 'fight_id, fighter_id, is_completed, result_type';
const FINISH_FIELDS = `${BASE_FIELDS}, finish_method, finish_round`;

function isMissingFinishColumn(error) {
  return (error?.code === '42703' || error?.code === 'PGRST204')
    && /\bfinish_(method|round)\b/i.test(error.message || '');
}

function createFightResultStore(supabase) {
  const buildRead = (fields) => supabase.from('fight_results').select(fields);
  const upsert = (result) => supabase.from('fight_results').upsert([result], { onConflict: ['fight_id'] });

  return {
    async read(configure = (query) => query) {
      const response = await configure(buildRead(FINISH_FIELDS));
      // Finish metadata is optional while this migration is rolling out.
      return isMissingFinishColumn(response.error) ? configure(buildRead(BASE_FIELDS)) : response;
    },
    async save({ finish_method, finish_round, ...result }) {
      const response = await upsert({ ...result, finish_method, finish_round });
      if (!isMissingFinishColumn(response.error)) return response;
      if (finish_method != null || finish_round != null) {
        return { ...response, finishDetailsUnavailable: true };
      }
      return upsert(result);
    },
  };
}

module.exports = { createFightResultStore };
