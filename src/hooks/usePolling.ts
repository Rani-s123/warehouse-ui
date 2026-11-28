import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';

/**
 * Fetches immediately, then every `intervalMs` while the tab is visible.
 * Requests never overlap; a hidden tab pauses polling and refreshes on return.
 */
export function usePolling<T>(fetcher: (signal: AbortSignal) => Promise<T>, intervalMs: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const timer = useRef<number | undefined>(undefined);
  const controller = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    window.clearTimeout(timer.current);
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;
    try {
      const result = await fetcherRef.current(ctrl.signal);
      if (ctrl.signal.aborted) return;
      setData(result);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (ctrl.signal.aborted || (err as Error).name === 'AbortError') return;
      setError(err instanceof ApiError ? err : new ApiError('Unexpected error while loading data.', 0));
    }
    if (!ctrl.signal.aborted && document.visibilityState === 'visible') {
      timer.current = window.setTimeout(refresh, intervalMs);
    }
  }, [intervalMs]);

  useEffect(() => {
    refresh();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
      else window.clearTimeout(timer.current);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearTimeout(timer.current);
      controller.current?.abort();
    };
  }, [refresh]);

  return { data, error, lastUpdated, refresh };
}
