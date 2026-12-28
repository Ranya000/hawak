import { useCallback, useEffect, useRef, useState } from 'react';

// Load data with `fetcher`, optionally refreshing every `refreshMs` without flashing a loader.
export function useLoad(fetcher, deps, refreshMs) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const alive = useRef(true);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setState((s) => ({ ...s, status: 'loading' }));
    try {
      const data = await fetcher();
      if (alive.current) setState({ status: 'ready', data, error: null });
    } catch (error) {
      if (alive.current) setState((s) => ({ status: s.data && quiet ? 'ready' : 'error', data: s.data, error }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    alive.current = true;
    load();
    if (!refreshMs) return () => { alive.current = false; };
    const id = setInterval(() => load(true), refreshMs);
    return () => { alive.current = false; clearInterval(id); };
  }, [load, refreshMs]);

  return { ...state, reload: load };
}
