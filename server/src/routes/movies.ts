import { Router, type NextFunction, type Request, type Response } from 'express';
import { getMovieDetails } from '../services/movie-details.ts';
import { TmdbError, type TmdbErrorCode } from '../services/tmdb.ts';
import { listTrendingMovies } from '../services/trending-movies.ts';

const tmdbErrors = {
  MOVIE_NOT_FOUND: { status: 404, message: 'Movie not found.' },
  MOVIE_NOT_RELEASED: { status: 422, message: 'The movie has not been released.' },
  MOVIE_ADULT: { status: 403, message: 'Adult movies are excluded.' },
  TMDB_NOT_CONFIGURED: { status: 503, message: 'TMDB access is not configured.' },
  TMDB_AUTH_ERROR: { status: 502, message: 'TMDB rejected the server credentials.' },
  TMDB_RATE_LIMITED: { status: 503, message: 'The TMDB API rate limit was reached.' },
  TMDB_UNAVAILABLE: { status: 503, message: 'The TMDB API is temporarily unavailable.' },
  TMDB_TIMEOUT: { status: 504, message: 'The TMDB API request timed out.' },
  TMDB_INVALID_RESPONSE: { status: 502, message: 'The TMDB API returned an invalid response.' },
} satisfies Record<TmdbErrorCode, { status: number; message: string }>;

export const moviesRouter = Router();

function sendInvalidMovieId(response: Response) {
  response.status(400).json({
    error: { code: 'INVALID_MOVIE_ID', message: 'Movie ID must be a positive 32-bit integer.' },
  });
}

function sendMovieError(response: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof TmdbError) {
    const { status, message } = tmdbErrors[error.code];
    response.status(status).json({ error: { code: error.code, message } });
    return;
  }

  response.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: fallbackMessage },
  });
}

moviesRouter.get('/trending', async (_request, response) => {
  try {
    response.json(await listTrendingMovies());
  } catch (error) {
    sendMovieError(response, error, 'Could not load trending movies.');
  }
});

moviesRouter.get('/:id', async (request, response) => {
  const rawId = request.params.id;
  const id = Number(rawId);
  // TMDB movie IDs are signed 32-bit integers.
  if (/[^0-9]/.test(rawId) || !Number.isInteger(id) || id <= 0 || id > 2_147_483_647) {
    sendInvalidMovieId(response);
    return;
  }

  try {
    response.json(await getMovieDetails(id));
  } catch (error) {
    sendMovieError(response, error, 'Could not load movie details.');
  }
});

moviesRouter.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
  if (error instanceof URIError) {
    // Express decodes route parameters before running the route handler.
    sendInvalidMovieId(response);
    return;
  }
  next(error);
});
