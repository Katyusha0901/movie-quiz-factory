import type { Quiz, QuizFact, QuizMedia, QuizQuestion } from '../types/quiz-generation';

export const QUIZ_STORAGE_KEY = 'movie-quiz-factory.quizzes.v1';

interface LatestQuizBatch {
  movieId: number;
  quizIds: string[];
}

export interface QuizLibrary {
  quizzes: Quiz[];
  latestBatches: LatestQuizBatch[];
}

export const EMPTY_QUIZ_LIBRARY: QuizLibrary = { quizzes: [], latestBatches: [] };

export class QuizStorageError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function isSourceUrl(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('https://');
}

function isFact(value: unknown): value is QuizFact {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.label !== 'string' || !isSourceUrl(value.sourceUrl)) {
    return false;
  }
  const data = value.value;
  if (value.category === 'movie') {
    return typeof data === 'number' || typeof data === 'string' || isTextList(data);
  }
  if (!isRecord(data) || typeof data.name !== 'string') {
    return false;
  }
  switch (value.category) {
    case 'cast': return data.characters === undefined || isTextList(data.characters);
    case 'crew': return isTextList(data.jobs);
    case 'production': return data.originCountry === undefined || typeof data.originCountry === 'string';
    default: return false;
  }
}

function isMedia(value: unknown): value is QuizMedia {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' &&
    (value.type === 'portrait' || value.type === 'logo') && isSourceUrl(value.imageUrl) &&
    isSourceUrl(value.sourceUrl) && isTextList(value.relatedFactIds);
}

function isQuestion(value: unknown): value is QuizQuestion {
  return isRecord(value) && typeof value.id === 'string' && typeof value.question === 'string' &&
    typeof value.explanation === 'string' && (value.type === 'text' || value.type === 'image') &&
    (value.difficulty === 'easy' || value.difficulty === 'medium' || value.difficulty === 'hard') &&
    isTextList(value.options) && value.options.length === 4 && Number.isInteger(value.correctAnswerIndex) &&
    typeof value.correctAnswerIndex === 'number' && value.correctAnswerIndex >= 0 && value.correctAnswerIndex < 4 &&
    isTextList(value.factIds) && (value.imageId === null || typeof value.imageId === 'string') &&
    Array.isArray(value.supportingFacts) && value.supportingFacts.every(isFact) &&
    (value.image === null || isMedia(value.image));
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isQuiz(value: unknown): value is Quiz {
  return isRecord(value) && typeof value.id === 'string' && value.id.length > 0 &&
    typeof value.title === 'string' && typeof value.description === 'string' && typeof value.category === 'string' &&
    typeof value.movieId === 'number' && typeof value.movieTitle === 'string' &&
    (value.status === 'draft' || value.status === 'ready') && isDate(value.createdAt) && isDate(value.updatedAt) &&
    Array.isArray(value.questions) && value.questions.length > 0 && value.questions.every(isQuestion);
}

function isQuizLibrary(value: unknown): value is QuizLibrary {
  if (!isRecord(value) || !Array.isArray(value.quizzes) || !value.quizzes.every(isQuiz) ||
      !Array.isArray(value.latestBatches)) {
    return false;
  }
  const quizzes = new Map(value.quizzes.map(quiz => [quiz.id, quiz.movieId]));
  return quizzes.size === value.quizzes.length && value.latestBatches.every(batch =>
    isRecord(batch) && typeof batch.movieId === 'number' && isTextList(batch.quizIds) &&
    batch.quizIds.every(id => quizzes.get(id) === batch.movieId),
  );
}

export function readQuizLibrary(): QuizLibrary {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(QUIZ_STORAGE_KEY);
  } catch {
    throw new QuizStorageError('Quiz storage is unavailable in this browser.');
  }
  if (raw === null) {
    return EMPTY_QUIZ_LIBRARY;
  }

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new QuizStorageError('Saved quiz data is damaged and could not be read.');
  }
  if (!isQuizLibrary(value)) {
    throw new QuizStorageError('Saved quiz data is damaged and could not be read.');
  }
  return value;
}

export function findQuiz(library: QuizLibrary, id: string | undefined): Quiz | undefined {
  return library.quizzes.find(quiz => quiz.id === id);
}

export function findLatestQuizzes(library: QuizLibrary, movieId: number): Quiz[] {
  const batch = library.latestBatches.find(item => item.movieId === movieId);
  if (!batch) {
    return [];
  }
  const byId = new Map(library.quizzes.map(quiz => [quiz.id, quiz]));
  return batch.quizIds.flatMap(id => {
    const quiz = byId.get(id);
    return quiz ? [quiz] : [];
  });
}

function writeQuizLibrary(library: QuizLibrary): QuizLibrary {
  if (!isQuizLibrary(library)) {
    throw new QuizStorageError('The quiz data could not be saved in its current format.');
  }
  try {
    window.localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(library));
  } catch {
    throw new QuizStorageError('The browser could not save the changes. Check that storage is available and has enough space.');
  }
  return library;
}

export function saveQuizBatch(quizzes: Quiz[]): QuizLibrary {
  const library = readQuizLibrary();
  const movieId = quizzes[0]?.movieId;
  if (movieId === undefined || quizzes.some(quiz => quiz.movieId !== movieId)) {
    throw new QuizStorageError('The quiz batch could not be saved.');
  }
  return writeQuizLibrary({
    quizzes: [...quizzes, ...library.quizzes],
    latestBatches: [
      { movieId, quizIds: quizzes.map(quiz => quiz.id) },
      ...library.latestBatches.filter(batch => batch.movieId !== movieId),
    ],
  });
}

export function updateSavedQuiz(previous: Quiz, changes: Pick<Quiz, 'questions' | 'status'>): QuizLibrary {
  const library = readQuizLibrary();
  const current = findQuiz(library, previous.id);
  if (!current) {
    throw new QuizStorageError('This quiz is no longer saved.');
  }
  if (current.updatedAt !== previous.updatedAt) {
    throw new QuizStorageError('This quiz was updated elsewhere. Discard your changes to load the saved version.');
  }
  const updated = { ...current, ...changes, updatedAt: new Date().toISOString() };
  return writeQuizLibrary({
    ...library,
    quizzes: library.quizzes.map(quiz => quiz.id === updated.id ? updated : quiz),
  });
}

export function deleteSavedQuiz(id: string): QuizLibrary {
  const library = readQuizLibrary();
  return writeQuizLibrary({
    quizzes: library.quizzes.filter(quiz => quiz.id !== id),
    latestBatches: library.latestBatches.map(batch => ({
      ...batch, quizIds: batch.quizIds.filter(quizId => quizId !== id),
    })).filter(batch => batch.quizIds.length > 0),
  });
}
