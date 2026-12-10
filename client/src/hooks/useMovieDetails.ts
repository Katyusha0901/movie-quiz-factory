import { useEffect, useState } from 'react';
import { fetchMovieDetails, MovieDetailsRequestError } from '../api/movie-details';
import type { MovieDetailsResponse } from '../types/movie-details';

type MovieDetailsResult =
  | { status: 'ready'; data: MovieDetailsResponse }
  | { status: 'error'; error: MovieDetailsRequestError };

type MovieDetailsState = MovieDetailsResult | { status: 'loading' };

export function useMovieDetails(id: string | undefined) {
  const [requestVersion, setRequestVersion] = useState(0);
  const [settledRequest, setSettledRequest] = useState<{
    id: string | undefined;
    version: number;
    result: MovieDetailsResult;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMovieDetails() {
      let result: MovieDetailsResult;
      try {
        const data = await fetchMovieDetails(id, controller.signal);
        result = { status: 'ready', data };
      } catch (error) {
        result = {
          status: 'error',
          error: error instanceof MovieDetailsRequestError
            ? error
            : new MovieDetailsRequestError('NETWORK_ERROR', 0),
        };
      }

      if (!controller.signal.aborted) {
        setSettledRequest({ id, version: requestVersion, result });
      }
    }

    void loadMovieDetails();
    return () => controller.abort();
  }, [id, requestVersion]);

  const state: MovieDetailsState = settledRequest?.id === id && settledRequest?.version === requestVersion
    ? settledRequest.result
    : { status: 'loading' };

  function retry() {
    setRequestVersion(version => version + 1);
  }

  return { state, retry };
}
