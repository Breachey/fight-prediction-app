import { useEffect, useState } from 'react';
import { API_URL } from '../config';
import { cachedFetchJson } from '../utils/apiCache';

export default function usePlayerStats(userId, period) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const cacheKey = `stats:${userId}:${period}:v10`;

  useEffect(() => {
    let current = true;
    const endpoint = `${API_URL}/user/${encodeURIComponent(userId)}/highlights/${period}`;
    cachedFetchJson(endpoint, { ttlMs: 300000, cacheKey, privateCache: true, force: attempt > 0 })
      .then(data => { if (current) setResult({ cacheKey, attempt, data, error: !data?.summary }); })
      .catch(() => { if (current) setResult({ cacheKey, attempt, error: true }); });
    return () => { current = false; };
  }, [attempt, cacheKey, period, userId]);

  const ready = result?.cacheKey === cacheKey && result.attempt === attempt;
  return {
    loading: !ready,
    data: ready ? result.data : null,
    error: ready && result.error,
    retry: () => setAttempt(previous => previous + 1),
  };
}
