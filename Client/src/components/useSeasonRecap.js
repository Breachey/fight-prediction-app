import { useEffect, useState } from 'react';
import { API_URL } from '../config';
import { cachedFetchJson, invalidateCache } from '../utils/apiCache';

export default function useSeasonRecap(year) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!year) return;
    let current = true;
    const cacheKey = `season-recap:${year}:v4`;
    cachedFetchJson(`${API_URL}/seasons/${year}/recap`, {
      cacheKey, ttlMs: 60000, allowStaleOnError: false,
    }).then(recap => {
      // Show the standings now, but fetch again on the next visit if awards were unavailable.
      if (!recap.awards?.best_nights || !recap.fight_awards || !recap.projections) invalidateCache(cacheKey);
      if (current) setResult({ year, recap });
    }).catch(() => {
      if (current) setResult({ year, failed: true });
    });
    return () => { current = false; };
  }, [year, attempt]);

  return {
    ...(year && result?.year === year ? result : {}),
    retry: () => {
      setResult(null);
      setAttempt(n => n + 1);
    },
  };
}
