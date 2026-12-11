import type { QuizGenerationResponse } from '../types/quiz-generation';

export class QuizGenerationRequestError extends Error {
  constructor(readonly code: string, readonly status: number, message: string) {
    super(message);
    this.name = 'QuizGenerationRequestError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isQuizGenerationResponse(value: unknown, movieId: number): value is QuizGenerationResponse {
  return isRecord(value) &&
    value.movieId === movieId &&
    typeof value.movieTitle === 'string' &&
    typeof value.generatedAt === 'string' &&
    isRecord(value.settings) &&
    isRecord(value.metadata) &&
    Array.isArray(value.quizzes) &&
    value.quizzes.length > 0 &&
    value.quizzes.every(quiz =>
      isRecord(quiz) &&
      quiz.movieId === movieId &&
      typeof quiz.id === 'string' &&
      typeof quiz.title === 'string' &&
      typeof quiz.description === 'string' &&
      typeof quiz.category === 'string' &&
      (quiz.status === 'draft' || quiz.status === 'ready') &&
      Array.isArray(quiz.questions) &&
      quiz.questions.every(question =>
        isRecord(question) &&
        (question.type === 'text' || question.type === 'image') &&
        (question.difficulty === 'easy' || question.difficulty === 'medium' || question.difficulty === 'hard'),
      ),
    );
}

export async function generateMovieQuizzes(movieId: number, signal?: AbortSignal): Promise<QuizGenerationResponse> {
  const response = await fetch(`/api/movies/${movieId}/quizzes`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    signal,
  });
  const body: unknown = await response.json().catch(() => null);
  signal?.throwIfAborted();

  if (!response.ok) {
    const error = isRecord(body) ? body.error : null;
    if (isRecord(error) && typeof error.code === 'string' && typeof error.message === 'string' && error.message.trim()) {
      throw new QuizGenerationRequestError(error.code, response.status, error.message);
    }
    throw new QuizGenerationRequestError('REQUEST_FAILED', response.status, 'Please try generating the quizzes again.');
  }
  if (!isQuizGenerationResponse(body, movieId)) {
    throw new QuizGenerationRequestError('INVALID_RESPONSE', response.status, 'The server returned an invalid set of quizzes.');
  }

  return body;
}
