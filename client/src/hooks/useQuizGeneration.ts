import { useEffect, useRef, useState } from 'react';
import { generateMovieQuizzes, QuizGenerationRequestError } from '../api/quiz-generation';
import type { QuizGenerationResponse } from '../types/quiz-generation';

interface QuizGenerationState {
  result: QuizGenerationResponse | null;
  isGenerating: boolean;
  error: string | null;
}

export function useQuizGeneration(movieId: number) {
  const [state, setState] = useState<QuizGenerationState>({ result: null, isGenerating: false, error: null });
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  async function generate() {
    if (request.current) {
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setState(previous => ({ ...previous, isGenerating: true, error: null }));

    try {
      const result = await generateMovieQuizzes(movieId, controller.signal);
      if (!controller.signal.aborted) {
        setState({ result, isGenerating: false, error: null });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = error instanceof QuizGenerationRequestError
          ? error.message
          : 'The request was interrupted. Please try again.';
        setState(previous => ({ ...previous, isGenerating: false, error: message }));
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
      }
    }
  }

  return { ...state, generate };
}
