import { Clapperboard } from 'lucide-react';
import { Link, NavLink, useMatch } from 'react-router';
import styles from './Header.module.css';

export function Header() {
  const isMovieDetails = useMatch('/movies/:id') !== null;
  const isQuizEditor = useMatch('/quizzes/:quizId/edit') !== null;

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link to="/discover" className={styles.brand}>
          <span className={styles.brandIcon}>
            <Clapperboard size={19} aria-hidden="true" />
          </span>
          Movie quiz factory
        </Link>

        <nav className={styles.navigation} aria-label="Main navigation">
          <NavLink to="/discover" data-current-section={isMovieDetails || undefined}>
            Discover
          </NavLink>
          <NavLink to="/my-quizzes" data-current-section={isQuizEditor || undefined}>My Quizzes</NavLink>
          <NavLink to="/play">Play</NavLink>
        </nav>
      </div>
    </header>
  );
}
