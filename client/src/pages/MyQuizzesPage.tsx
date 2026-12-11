import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { QuizCard } from '../components/QuizCard';
import cardStyles from '../components/QuizCard.module.css';
import { useQuizLibrary } from '../storage/QuizLibraryContext';
import { QuizStorageError } from '../storage/quiz-storage';
import type { Quiz } from '../types/quiz-generation';
import styles from './MyQuizzesPage.module.css';
import simpleStyles from './SimplePage.module.css';

export function MyQuizzesPage() {
  const { library, storageError, removeQuiz } = useQuizLibrary();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const movies = new Map<number, { title: string; quizzes: Quiz[] }>();
  for (const quiz of library.quizzes) {
    const group = movies.get(quiz.movieId);
    if (group) {
      group.quizzes.push(quiz);
    } else {
      movies.set(quiz.movieId, { title: quiz.movieTitle, quizzes: [quiz] });
    }
  }

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  function confirmDelete(quiz: Quiz) {
    if (!window.confirm('Delete "' + quiz.title + '" from My Quizzes?')) {
      return;
    }
    setDeleteError(null);
    try {
      removeQuiz(quiz.id);
    } catch (error) {
      setDeleteError(error instanceof QuizStorageError ? error.message : 'The quiz could not be deleted.');
    }
  }

  return (
    <>
      <header className={simpleStyles.page}><h1>My Quizzes</h1></header>
      {(deleteError || storageError) && (
        <p className={styles.notice} role="alert">{deleteError || storageError}</p>
      )}
      {!storageError && movies.size === 0 && (
        <section className={styles.empty}>
          <h2>No saved quizzes yet</h2>
          <p>Choose a movie in Discover to generate your first set of quizzes.</p>
          <Link to="/discover">Explore Discover</Link>
        </section>
      )}
      {[...movies.entries()].map(([id, group]) => (
        <section key={id} className={styles.group} aria-labelledby={'quiz-movie-' + id}>
          <header className={styles.heading}>
            <h2 id={'quiz-movie-' + id}>{group.title}</h2>
            <p>{group.quizzes.length} {group.quizzes.length === 1 ? 'quiz' : 'quizzes'}</p>
          </header>
          <div className={cardStyles.grid}>
            {group.quizzes.map(quiz => <QuizCard key={quiz.id} quiz={quiz} onDelete={confirmDelete} />)}
          </div>
        </section>
      ))}
    </>
  );
}
