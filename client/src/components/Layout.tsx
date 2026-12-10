import { Outlet } from 'react-router';
import tmdbLogo from '../assets/tmdb-logo.svg';
import { Header } from './Header';
import styles from './Layout.module.css';

export function Layout() {
  return (
    <div className={styles.layout}>
      <Header />

      <main className={styles.main}>
        <Outlet />
      </main>

      <footer className={styles.footer}>
        <section className={styles.credits} aria-labelledby="credits-heading">
          <h2 id="credits-heading" className={styles.creditsHeading}>Credits</h2>
          <div className={styles.attribution}>
            <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">
              <img src={tmdbLogo} alt="The Movie Database" />
            </a>
            <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
          </div>
        </section>
      </footer>
    </div>
  );
}
