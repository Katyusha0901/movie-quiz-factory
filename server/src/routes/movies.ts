import { Router, type NextFunction, type Request, type Response } from 'express';
import { GroqError, type GroqErrorCode } from '../services/groq.ts';
import { getMovieDetails } from '../services/movie-details.ts';
import { QuestionSeedError } from '../services/question-seeds.ts';
import {
  generateMovieQuizzes,
  QuizGenerationError,
  type QuizGenerationErrorCode,
  type QuizGenerationStage,
} from '../services/quiz-generation.ts';
import { TmdbError, type TmdbErrorCode } from '../services/tmdb.ts';
import { listTrendingMovies } from '../services/trending-movies.ts';

const TMDB_ERRORS = {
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

const GROQ_ERROR_STATUS = {
  GROQ_NOT_CONFIGURED: 503,
  GROQ_AUTH_ERROR: 502,
  GROQ_MODEL_NOT_FOUND: 502,
  GROQ_INVALID_REQUEST: 502,
  GROQ_RATE_LIMITED: 503,
  GROQ_UNAVAILABLE: 503,
  GROQ_HTTP_ERROR: 502,
  GROQ_NETWORK_ERROR: 503,
  GROQ_TIMEOUT: 504,
  GROQ_CANCELLED: 499,
  GROQ_INVALID_RESPONSE: 502,
  GROQ_INCOMPLETE: 502,
  GROQ_NO_TEXT: 502,
  GROQ_INVALID_JSON: 502,
} satisfies Record<GroqErrorCode, number>;

const QUIZ_ERROR_STATUS = {
  QUIZ_INVALID_SETTINGS: 400,
  QUIZ_NO_FACTS: 422,
  QUIZ_NO_IMAGES: 422,
  QUIZ_VALIDATION_FAILED: 502,
  QUIZ_MATERIAL_REFERENCE_MISSING: 500,
  QUIZ_GENERATION_CANCELLED: 499,
  QUIZ_GENERATION_INTERNAL_ERROR: 500,
} satisfies Record<QuizGenerationErrorCode, number>;

export const moviesRouter = Router();

function parseMovieId(rawId: string): number | null {
  const id = Number(rawId);
  // TMDB movie IDs are signed 32-bit integers.
  if (/[^0-9]/.test(rawId) || !Number.isInteger(id) || id <= 0 || id > 2_147_483_647) {
    return null;
  }
  return id;
}

function sendInvalidMovieId(response: Response) {
  response.status(400).json({
    error: { code: 'INVALID_MOVIE_ID', message: 'Movie ID must be a positive 32-bit integer.' },
  });
}

function sendMovieError(
  response: Response,
  error: unknown,
  fallbackMessage: string,
  stage?: QuizGenerationStage,
) {
  if (error instanceof TmdbError) {
    const { status, message } = TMDB_ERRORS[error.code];
    response.status(status).json({ error: { code: error.code, message, stage } });
    return;
  }

  response.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: fallbackMessage },
  });
}

function sendQuizGenerationError(response: Response, error: unknown) {
  if (error instanceof TmdbError) {
    sendMovieError(response, error, 'Could not load movie materials.', 'fetch_materials');
    return;
  }
  if (error instanceof GroqError) {
    const retryAfter = error.metadata?.rateLimits['retry-after'];
    if (error.code === 'GROQ_RATE_LIMITED' && retryAfter) {
      response.set('Retry-After', retryAfter);
    }
    response.status(GROQ_ERROR_STATUS[error.code]).json({
      error: { code: error.code, message: error.message, stage: 'groq', metadata: error.metadata },
    });
    return;
  }
  if (error instanceof QuestionSeedError) {
    response.status(422).json({
      error: {
        code: 'QUIZ_INSUFFICIENT_MATERIALS', message: error.message, stage: 'prepare_materials',
        category: error.category, slot: error.slot,
      },
    });
    return;
  }
  if (error instanceof QuizGenerationError) {
    response.status(QUIZ_ERROR_STATUS[error.code]).json({
      error: {
        code: error.code, message: error.message, stage: error.stage, issues: error.issues, metadata: error.metadata,
      },
    });
    return;
  }
  response.status(500).json({
    error: { code: 'QUIZ_GENERATION_INTERNAL_ERROR', message: 'Quiz generation could not be completed.' },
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
  const id = parseMovieId(request.params.id);
  if (id === null) {
    sendInvalidMovieId(response);
    return;
  }

  try {
    response.json(await getMovieDetails(id));
  } catch (error) {
    sendMovieError(response, error, 'Could not load movie details.');
  }
});

moviesRouter.post('/:id/quizzes', async (request, response) => {
  const id = parseMovieId(request.params.id);
  if (id === null) {
    sendInvalidMovieId(response);
    return;
  }

  const controller = new AbortController();
  function abortOnDisconnect() {
    if (!response.writableFinished) {
      controller.abort();
    }
  }
  function canRespond() {
    return !controller.signal.aborted && !response.destroyed && !response.writableEnded;
  }

  response.once('close', abortOnDisconnect);
  try {
    if (!canRespond()) {
      return;
    }
    const result = await generateMovieQuizzes(id, undefined, controller.signal);
    if (canRespond()) {
      response.status(200).json(result);
    }
  } catch (error) {
    if (canRespond()) {
      sendQuizGenerationError(response, error);
    }
  } finally {
    response.off('close', abortOnDisconnect);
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
