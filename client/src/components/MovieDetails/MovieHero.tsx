import { CalendarDays, Clock3, LoaderCircle, Sparkles, Star } from 'lucide-react';
import type { MovieDetails } from '../../types/movie-details';
import { SourceLink } from './DetailsContent';
import { DetailsImage } from './DetailsImage';
import { formatRuntime } from './movie-format';
import styles from './MovieHero.module.css';

const rating = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

type HeroMovie = Pick<MovieDetails,
  'title' | 'originalTitle' | 'tagline' | 'overview' | 'releaseDate' | 'runtime' |
  'genres' | 'voteAverage' | 'voteCount' | 'popularity' | 'posterUrl' | 'sourceUrl'
>;

interface MovieHeroProps {
  movie: HeroMovie;
  isGenerating: boolean;
  hasQuizzes: boolean;
  onGenerate: () => void;
}

export function MovieHero({ movie, isGenerating, hasQuizzes, onGenerate }: MovieHeroProps) {
  const GenerationIcon = isGenerating ? LoaderCircle : Sparkles;
  const generationLabel = hasQuizzes ? 'Regenerate Quizzes' : 'Generate Quizzes';

  return (
    <header className={styles.hero}>
      <div className={styles.poster}>
        <DetailsImage src={movie.posterUrl} alt={`${movie.title} poster`} kind="poster" eager />
      </div>

      <div className={styles.summary}>
        <div className={styles.titleBlock}>
          <h1>{movie.title}</h1>
          {movie.originalTitle && movie.originalTitle !== movie.title && (
            <p className={styles.originalTitle}>Original title: {movie.originalTitle}</p>
          )}
          {movie.tagline && <p className={styles.tagline}>{movie.tagline}</p>}
        </div>

        <div className={styles.release}>
          <span>
            <CalendarDays size={15} aria-hidden="true" />
            <time dateTime={movie.releaseDate}>{movie.releaseDate.slice(0, 4)}</time>
          </span>
          {movie.runtime !== null && (
            <span><Clock3 size={15} aria-hidden="true" /> {formatRuntime(movie.runtime)}</span>
          )}
          {movie.genres.length > 0 && <span>{movie.genres.join(' · ')}</span>}
        </div>

        <dl className={styles.metrics}>
          <div>
            <dt>Rating</dt>
            <dd><Star size={15} aria-hidden="true" /> {rating.format(movie.voteAverage)}<span>/10</span></dd>
          </div>
          <div>
            <dt>Votes</dt>
            <dd>{number.format(movie.voteCount)}</dd>
          </div>
          <div>
            <dt>Popularity</dt>
            <dd>{number.format(movie.popularity)}</dd>
          </div>
        </dl>

        <div className={styles.synopsis}>
          <h2>Synopsis</h2>
          <p>{movie.overview ?? 'Synopsis unavailable.'}</p>
        </div>

        <div className={styles.actions}>
          <SourceLink href={movie.sourceUrl}>View on TMDB</SourceLink>
          <div className={styles.generation}>
            <button
              type="button"
              disabled={isGenerating}
              aria-describedby={isGenerating ? 'generation-note' : undefined}
              onClick={onGenerate}
            >
              <GenerationIcon
                className={isGenerating ? styles.spinner : undefined}
                size={15}
                aria-hidden="true"
              />
              {isGenerating ? 'Generating quizzes...' : generationLabel}
            </button>
            {isGenerating && (
              <p id="generation-note" role="status">Creating five quizzes based on the movie's verified materials.</p>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export function MovieHeroSkeleton() {
  return (
    <>
      <p className={styles.visuallyHidden} role="status">Loading movie materials…</p>
      <div className={`${styles.hero} ${styles.skeleton}`} aria-hidden="true">
        <div className={styles.poster} />
        <div className={styles.summary}>
          <div className={styles.skeletonTitle} />
          <div className={styles.skeletonMetadata} />
          <div className={styles.skeletonMetrics} />
          <div className={styles.skeletonSynopsis} />
        </div>
      </div>
    </>
  );
}
