import { Router } from 'express';
import { TmdbError } from '../services/tmdb.ts';
import type { TmdbErrorCode } from '../services/tmdb.ts';
import { listTrendingMovies } from '../services/trending-movies.ts';

const tmdbErrors = {
  TMDB_NOT_CONFIGURED: { status: 503, message: 'TMDB access is not configured.' },
  TMDB_AUTH_ERROR: { status: 502, message: 'TMDB rejected the server credentials.' },
  TMDB_RATE_LIMITED: { status: 503, message: 'The TMDB API rate limit was reached.' },
  TMDB_UNAVAILABLE: { status: 503, message: 'The TMDB API is temporarily unavailable.' },
  TMDB_TIMEOUT: { status: 504, message: 'The TMDB API request timed out.' },
  TMDB_INVALID_RESPONSE: { status: 502, message: 'The TMDB API returned an invalid response.' },
} satisfies Record<TmdbErrorCode, { status: number; message: string }>;

export const moviesRouter = Router();

moviesRouter.get('/trending', async (_request, response) => {
  try {
    response.json(await listTrendingMovies());
  } catch (error) {
    if (error instanceof TmdbError) {
      const { status, message } = tmdbErrors[error.code];
      response.status(status).json({ error: { code: error.code, message } });
      return;
    }

    response.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'Could not load trending movies.' },
    });
  }
});
