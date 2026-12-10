import type { TrendingMovie, TrendingMoviesResponse } from '../types/trending-movie';

function isMovie(value: unknown): value is TrendingMovie {
  if (typeof value !== 'object' || value === null) return false;

  const movie = value as Partial<TrendingMovie>;
  return (
    typeof movie.id === 'number' &&
    typeof movie.title === 'string' &&
    typeof movie.overview === 'string' &&
    typeof movie.releaseDate === 'string' &&
    typeof movie.popularity === 'number' &&
    typeof movie.voteAverage === 'number' &&
    typeof movie.voteCount === 'number' &&
    (movie.posterUrl === null || typeof movie.posterUrl === 'string') &&
    (movie.backdropUrl === null || typeof movie.backdropUrl === 'string') &&
    typeof movie.sourceUrl === 'string'
  );
}

function isTrendingResponse(value: unknown): value is TrendingMoviesResponse {
  if (typeof value !== 'object' || value === null) return false;

  const data = value as Partial<TrendingMoviesResponse>;
  return (
    data.source === 'TMDB' &&
    data.period === 'week' &&
    typeof data.fetchedAt === 'string' &&
    Array.isArray(data.movies) &&
    data.movies.every(isMovie)
  );
}

export async function fetchTrendingMovies(signal: AbortSignal): Promise<TrendingMoviesResponse> {
  const response = await fetch('/api/movies/trending', {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Could not load trending movies (HTTP ${response.status})`);
  }

  const data: unknown = await response.json();
  if (!isTrendingResponse(data)) {
    throw new Error('Invalid trending movies response');
  }

  return data;
}
