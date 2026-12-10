import { ArrowRight, ArrowUpRight, ImageOff } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { TrendingMovie } from '../types/trending-movie';
import styles from './MovieCard.module.css';

const popularityFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const ratingFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const votesFormat = new Intl.NumberFormat('en-US');

export function MovieCard({ movie }: { movie: TrendingMovie }) {
  const [failedPosterUrl, setFailedPosterUrl] = useState<string | null>(null);
  const posterUrl = movie.posterUrl;

  return (
    <article className={styles.card}>
      <div className={styles.poster}>
        {posterUrl && posterUrl !== failedPosterUrl ? (
          <img
            src={posterUrl}
            alt={`${movie.title} poster`}
            loading="lazy"
            decoding="async"
            onError={() => setFailedPosterUrl(posterUrl)}
          />
        ) : (
          <div className={styles.posterPlaceholder}>
            <ImageOff size={26} strokeWidth={1.5} aria-hidden="true" />
            <span>Poster unavailable</span>
          </div>
        )}
      </div>

      <div className={styles.content}>
        <h2 className={styles.title}>{movie.title}</h2>
        <div className={styles.metadata}>
          <time dateTime={movie.releaseDate}>{movie.releaseDate.slice(0, 4)}</time>
          <a
            className={styles.source}
            href={movie.sourceUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`${movie.title} on TMDB`}
          >
            TMDB <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>

        <dl className={styles.stats}>
          <div>
            <dt>Popularity</dt>
            <dd>{popularityFormat.format(movie.popularity)}</dd>
          </div>
          <div>
            <dt>Rating</dt>
            <dd>{ratingFormat.format(movie.voteAverage)}<span>/10</span></dd>
          </div>
          <div>
            <dt>Votes</dt>
            <dd>{votesFormat.format(movie.voteCount)}</dd>
          </div>
        </dl>

        <Link
          className={styles.explore}
          to={`/movies/${movie.id}`}
          aria-label={`Explore movie: ${movie.title}`}
        >
          Explore movie <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

export function MovieCardSkeleton() {
  return (
    <div className={`${styles.card} ${styles.skeleton}`} aria-hidden="true">
      <div className={styles.poster} />
      <div className={styles.content}>
        <div className={styles.skeletonTitle} />
        <div className={styles.skeletonMetadata} />
        <div className={styles.skeletonStats} />
        <div className={styles.skeletonButton} />
      </div>
    </div>
  );
}
