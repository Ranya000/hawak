import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';

export function useRoom(roomId) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setState((s) => ({ ...s, status: 'loading' }));
    try {
      const data = await api.getRoom(roomId);
      setState({ status: 'ready', data, error: null });
    } catch (error) {
      if (!quiet) setState({ status: 'error', data: null, error });
    }
  }, [roomId]);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
}
