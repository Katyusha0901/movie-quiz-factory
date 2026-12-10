import { useEffect, useState } from 'react';
import { fetchTrendingMovies } from '../api/trending-movies';
import type { TrendingMoviesResponse } from '../types/trending-movie';

type TrendingMoviesState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: TrendingMoviesResponse };

export function useTrendingMovies() {
  const [state, setState] = useState<TrendingMoviesState>({ status: 'loading' });
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMovies() {
      try {
        const data = await fetchTrendingMovies(controller.signal);
        if (!controller.signal.aborted) setState({ status: 'ready', data });
      } catch {
        if (!controller.signal.aborted) setState({ status: 'error' });
      }
    }

    void loadMovies();
    return () => controller.abort();
  }, [requestVersion]);

  function retry() {
    setState({ status: 'loading' });
    setRequestVersion(version => version + 1);
  }

  return { state, retry };
}
