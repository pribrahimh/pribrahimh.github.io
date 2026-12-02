import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useAuth } from '../auth/AuthProvider.tsx';

/**
 * Loads data with the signed-in user's token and reloads whenever the screen
 * comes back into focus (e.g. after making a payment in a modal).
 */
export function useData<T>(load: (token: string) => Promise<T>, deps: unknown[] = []) {
  const { call } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef(load);
  loadRef.current = load;

  const fetchIt = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      setData(await call(t => loadRef.current(t)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      if (isRefresh) setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call, ...deps]);

  useFocusEffect(useCallback(() => { fetchIt(); }, [fetchIt]));

  return { data, error, refreshing, reload: () => fetchIt(true) };
}

export function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong. Please try again.';
}
