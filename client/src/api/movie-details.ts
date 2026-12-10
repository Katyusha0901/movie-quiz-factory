import type { MovieDetailsResponse } from '../types/movie-details';

export class MovieDetailsRequestError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMovieDetailsResponse(value: unknown, id: number): value is MovieDetailsResponse {
  if (!isRecord(value) || !isRecord(value.movie) || !isRecord(value.images)) {
    return false;
  }

  const { movie, images } = value;
  return (
    value.source === 'TMDB' &&
    typeof value.fetchedAt === 'string' &&
    movie.id === id &&
    typeof movie.title === 'string' &&
    typeof movie.releaseDate === 'string' &&
    typeof movie.sourceUrl === 'string' &&
    typeof movie.creditsSourceUrl === 'string' &&
    Array.isArray(movie.genres) &&
    Array.isArray(movie.spokenLanguages) &&
    Array.isArray(movie.productionCountries) &&
    Array.isArray(value.cast) &&
    Array.isArray(value.crew) &&
    Array.isArray(value.companies) &&
    Array.isArray(value.keywords) &&
    Array.isArray(images.posters) &&
    Array.isArray(images.backdrops)
  );
}

export async function fetchMovieDetails(
  id: string | undefined,
  signal: AbortSignal,
): Promise<MovieDetailsResponse> {
  const movieId = Number(id);
  if (!id || /[^0-9]/.test(id) || !Number.isInteger(movieId) || movieId < 1 || movieId > 2_147_483_647) {
    throw new MovieDetailsRequestError('INVALID_MOVIE_ID', 400);
  }

  const response = await fetch(`/api/movies/${movieId}`, {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const error = isRecord(body) ? body.error : null;
    const code = isRecord(error) && typeof error.code === 'string' ? error.code : 'REQUEST_FAILED';
    throw new MovieDetailsRequestError(code, response.status);
  }

  const data: unknown = await response.json().catch(() => null);
  if (!isMovieDetailsResponse(data, movieId)) {
    throw new MovieDetailsRequestError('TMDB_INVALID_RESPONSE', 502);
  }

  return data;
}
