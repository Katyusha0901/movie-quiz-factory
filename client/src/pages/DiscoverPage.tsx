import { CircleAlert, Film, RefreshCw, Search, SearchX, TrendingUp, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { MovieCard, MovieCardSkeleton } from '../components/MovieCard';
import { useTrendingMovies } from '../hooks/useTrendingMovies';
import styles from './DiscoverPage.module.css';

function movieCountLabel(visible: number, total: number) {
  if (visible === total) return `${total} ${total === 1 ? 'movie' : 'movies'}`;
  return `${visible} of ${total} ${total === 1 ? 'movie' : 'movies'}`;
}

export function DiscoverPage() {
  const { state, retry } = useTrendingMovies();
  const [search, setSearch] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const movies = state.status === 'ready' ? state.data.movies : [];
  const query = search.trim().toLocaleLowerCase('en-US');
  const visibleMovies = movies.filter(movie => movie.title.toLocaleLowerCase('en-US').includes(query));

  function clearSearch() {
    setSearch('');
    searchInput.current?.focus();
  }

  return (
    <section aria-labelledby="discover-heading">
      <div className={styles.intro}>
        <h1 id="discover-heading">Discover trending movies</h1>
        <p>Pick a movie to use as the starting point for your next quiz.</p>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search size={18} aria-hidden="true" />
          <input
            ref={searchInput}
            type="search"
            aria-label="Search movies by title"
            placeholder="Search movies by title"
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
          {search && (
            <button type="button" className={styles.clear} aria-label="Clear search" onClick={clearSearch}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <p className={styles.source}>
          <TrendingUp size={17} aria-hidden="true" />
          <span>
            Weekly trends from <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">TMDB</a>
          </span>
          <span className={styles.sort}>Sorted by popularity</span>
        </p>
      </div>

      {state.status === 'loading' && (
        <>
          <p className={styles.count} role="status">Loading movies…</p>
          <ul className={styles.grid} aria-hidden="true">
            {[1, 2, 3, 4].map(placeholder => <li key={placeholder}><MovieCardSkeleton /></li>)}
          </ul>
        </>
      )}

      {state.status === 'error' && (
        <div className={styles.statePanel}>
          <CircleAlert className={styles.stateIcon} size={40} aria-hidden="true" />
          <div role="alert">
            <h2>Couldn’t load movies</h2>
            <p>Trending movies are temporarily unavailable. Try again in a moment.</p>
          </div>
          <button className={styles.retry} type="button" onClick={retry}>
            <RefreshCw size={15} aria-hidden="true" /> Retry
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <p className={styles.count} role="status">{movieCountLabel(visibleMovies.length, movies.length)}</p>
          {movies.length === 0 && (
            <div className={styles.statePanel}>
              <Film className={styles.stateIcon} size={40} aria-hidden="true" />
              <h2>No trending movies</h2>
              <p>There are no movies to show from this week’s trends.</p>
            </div>
          )}
          {movies.length > 0 && visibleMovies.length === 0 && (
            <div className={styles.statePanel}>
              <SearchX className={styles.stateIcon} size={40} aria-hidden="true" />
              <h2>No matching movies</h2>
              <p>Try a different title or clear the search.</p>
            </div>
          )}
          {visibleMovies.length > 0 && (
            <ul className={styles.grid} aria-label="Trending movies">
              {visibleMovies.map(movie => <li key={movie.id}><MovieCard movie={movie} /></li>)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
