import { useEffect, useState } from 'react';

interface QueryState<T> {
  key: string;
  data: T | null;
  error: unknown;
  at: string | null;
}

/**
 * Loads data for a key (the filters of a tab plus a reload counter). `loading` is derived — the key on screen differs
 * from the requested one — so nothing is set synchronously in the effect. The previous data stays while the next key
 * loads (the tab dims it), and a late answer for an old key is dropped.
 * `load` must read only values that are part of `key`.
 */
export function useAdminQuery<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<QueryState<T>>({ key: '', data: null, error: null, at: null });
  useEffect(() => {
    let alive = true;
    load().then(
      (data) => {
        if (alive) setState({ key, data, error: null, at: new Date().toISOString() });
      },
      (error: unknown) => {
        if (alive) setState((s) => ({ ...s, key, error }));
      },
    );
    return () => {
      alive = false;
    };
    // `load` is a new function on every render; `key` carries everything it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { data: state.data, error: state.error, loading: state.key !== key, loadedAt: state.at };
}
