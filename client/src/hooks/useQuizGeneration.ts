import { useEffect, useMemo, useRef, useState } from 'react';
import { generateMovieQuizzes, QuizGenerationRequestError } from '../api/quiz-generation';
import { useQuizLibrary } from '../storage/QuizLibraryContext';
import { findLatestQuizzes, QuizStorageError } from '../storage/quiz-storage';
import type { Quiz } from '../types/quiz-generation';

interface QuizGenerationError {
  kind: 'request' | 'storage';
  message: string;
}

export function useQuizGeneration(movieId: number) {
  const { library, storageError, addBatch } = useQuizLibrary();
  const quizzes = useMemo(() => findLatestQuizzes(library, movieId), [library, movieId]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [error, setError] = useState<QuizGenerationError | null>(null);
  const unsavedBatch = useRef<Quiz[] | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  function saveBatch(batch: Quiz[]) {
    try {
      addBatch(batch);
      unsavedBatch.current = null;
      setError(null);
      setGeneration(previous => previous + 1);
    } catch (error) {
      unsavedBatch.current = batch;
      const message = error instanceof QuizStorageError ? error.message : 'The generated quizzes could not be saved.';
      setError({ kind: 'storage', message });
    }
  }

  async function generate() {
    if (request.current) {
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    unsavedBatch.current = null;
    setIsGenerating(true);
    setError(null);

    try {
      const result = await generateMovieQuizzes(movieId, controller.signal);
      if (!controller.signal.aborted) {
        saveBatch(result.quizzes);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = error instanceof QuizGenerationRequestError
          ? error.message
          : 'The request was interrupted. Please try again.';
        setError({ kind: 'request', message });
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setIsGenerating(false);
      }
    }
  }

  function retry() {
    if (unsavedBatch.current) {
      saveBatch(unsavedBatch.current);
    } else {
      void generate();
    }
  }

  return { quizzes, generation, isGenerating, error, storageError, generate, retry };
}
