import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Quiz } from '../types/quiz-generation';
import {
  deleteSavedQuiz,
  EMPTY_QUIZ_LIBRARY,
  QUIZ_STORAGE_KEY,
  QuizStorageError,
  readQuizLibrary,
  saveQuizBatch,
  updateSavedQuiz,
  type QuizLibrary,
} from './quiz-storage';

interface LibraryState {
  library: QuizLibrary;
  storageError: string | null;
}

interface QuizLibraryContextValue extends LibraryState {
  addBatch: (quizzes: Quiz[]) => void;
  updateQuiz: (previous: Quiz, changes: Pick<Quiz, 'questions' | 'status'>) => void;
  removeQuiz: (id: string) => void;
}

const QuizLibraryContext = createContext<QuizLibraryContextValue | null>(null);

function loadState(previous = EMPTY_QUIZ_LIBRARY): LibraryState {
  try {
    return { library: readQuizLibrary(), storageError: null };
  } catch (error) {
    const storageError = error instanceof QuizStorageError ? error.message : 'Saved quizzes could not be read.';
    return { library: previous, storageError };
  }
}

export function QuizLibraryProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() => loadState());

  useEffect(() => {
    function syncLibrary(event: StorageEvent) {
      if (event.key === QUIZ_STORAGE_KEY || event.key === null) {
        setState(previous => loadState(previous.library));
      }
    }
    window.addEventListener('storage', syncLibrary);
    return () => window.removeEventListener('storage', syncLibrary);
  }, []);

  const value: QuizLibraryContextValue = {
    ...state,
    addBatch: quizzes => setState({ library: saveQuizBatch(quizzes), storageError: null }),
    updateQuiz: (previous, changes) => setState({ library: updateSavedQuiz(previous, changes), storageError: null }),
    removeQuiz: id => setState({ library: deleteSavedQuiz(id), storageError: null }),
  };

  return <QuizLibraryContext.Provider value={value}>{children}</QuizLibraryContext.Provider>;
}

export function useQuizLibrary(): QuizLibraryContextValue {
  const value = useContext(QuizLibraryContext);
  if (!value) {
    throw new Error('useQuizLibrary must be used within QuizLibraryProvider.');
  }
  return value;
}
