import { Link } from 'react-router';
import styles from './SimplePage.module.css';

export function MyQuizzesPage() {
  return (
    <section className={styles.page}>
      <h1>My Quizzes</h1>
      <p>Quiz management is coming soon.</p>
    </section>
  );
}

export function PlayPage() {
  return (
    <section className={styles.page}>
      <h1>Play</h1>
      <p>Playing quizzes is coming soon.</p>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section className={styles.page}>
      <h1>Page not found</h1>
      <Link to="/discover" className={styles.back}>Back to Discover</Link>
    </section>
  );
}
