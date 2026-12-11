import { ArrowLeft, CircleAlert, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useParams } from 'react-router';
import type { MovieDetailsRequestError } from '../api/movie-details';
import { GeneratedQuizzes } from '../components/MovieDetails/GeneratedQuizzes';
import { MovieCredits } from '../components/MovieDetails/MovieCredits';
import { MovieGallery } from '../components/MovieDetails/MovieGallery';
import { MovieHero, MovieHeroSkeleton } from '../components/MovieDetails/MovieHero';
import { MovieKeywords } from '../components/MovieDetails/MovieKeywords';
import { MovieOverview } from '../components/MovieDetails/MovieOverview';
import { MovieProduction } from '../components/MovieDetails/MovieProduction';
import { useMovieDetails } from '../hooks/useMovieDetails';
import { useQuizGeneration } from '../hooks/useQuizGeneration';
import type { MovieDetailsResponse } from '../types/movie-details';
import styles from './MovieDetailsPage.module.css';
import simpleStyles from './SimplePage.module.css';

const tabs = ['Overview', 'Cast', 'Crew', 'Production', 'Gallery', 'Keywords'] as const;
type MovieTab = typeof tabs[number];
const generationErrorTitles = {
  request: 'Couldn’t generate quizzes',
  storage: 'Couldn’t save generated quizzes',
};

function describeError(error: MovieDetailsRequestError) {
  switch (error.code) {
    case 'INVALID_MOVIE_ID':
      return { title: 'Invalid movie ID', message: 'Choose a movie from Discover.', retry: false };
    case 'MOVIE_NOT_FOUND':
      return { title: 'Movie not found', message: 'This movie could not be found in TMDB.', retry: false };
    case 'MOVIE_NOT_RELEASED':
      return { title: 'Movie not released', message: 'Materials are available for released movies.', retry: false };
    case 'MOVIE_ADULT':
      return { title: 'Movie unavailable', message: 'Materials for this movie are unavailable here.', retry: false };
    case 'TMDB_NOT_CONFIGURED':
    case 'TMDB_AUTH_ERROR':
      return { title: 'Movie materials unavailable', message: 'The server could not access TMDB.', retry: false };
    case 'TMDB_RATE_LIMITED':
      return { title: 'Too many requests', message: 'Please wait a moment before trying again.', retry: true };
    case 'TMDB_TIMEOUT':
      return { title: 'Request timed out', message: 'Loading the movie materials took too long.', retry: true };
    default:
      if (error.status === 404) {
        return { title: 'Movie not found', message: 'This movie could not be found.', retry: false };
      }
      return {
        title: 'Couldn’t load movie materials',
        message: 'Something interrupted the request. Please try again.',
        retry: true,
      };
  }
}

function MovieDetailsError({ error, retry }: { error: MovieDetailsRequestError; retry: () => void }) {
  const description = describeError(error);

  return (
    <div className={styles.error}>
      <CircleAlert size={22} aria-hidden="true" />
      <div role="alert">
        <h1>{description.title}</h1>
        <p>{description.message}</p>
      </div>
      {description.retry && (
        <button type="button" className={styles.retry} onClick={retry}>
          <RefreshCw size={15} aria-hidden="true" /> Retry
        </button>
      )}
    </div>
  );
}

function MovieMaterials({ data }: { data: MovieDetailsResponse }) {
  const [activeTab, setActiveTab] = useState<MovieTab>('Overview');
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const { movie, cast, crew, companies, images, keywords } = data;
  const { quizzes, generation, isGenerating, error, storageError, generate, retry } = useQuizGeneration(movie.id);
  const panels = {
    Overview: <MovieOverview movie={movie} />,
    Cast: <MovieCredits kind="cast" people={cast} creditsSourceUrl={movie.creditsSourceUrl} />,
    Crew: <MovieCredits kind="crew" people={crew} creditsSourceUrl={movie.creditsSourceUrl} />,
    Production: (
      <MovieProduction
        budget={movie.budget}
        revenue={movie.revenue}
        countries={movie.productionCountries}
        companies={companies}
      />
    ),
    Gallery: <MovieGallery images={images} movieTitle={movie.title} />,
    Keywords: <MovieKeywords keywords={keywords} />,
  };

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index - 1 + tabs.length) % tabs.length; break;
      case 'ArrowRight': next = (index + 1) % tabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setActiveTab(tabs[next]);
    tabButtons.current[next]?.focus();
  }

  return (
    <>
      <MovieHero movie={movie} isGenerating={isGenerating} hasQuizzes={quizzes.length > 0} onGenerate={generate} />
      {(error || storageError) && (
        <div className={styles.generationError}>
          <CircleAlert size={20} aria-hidden="true" />
          <div role="alert">
            <p><strong>{error ? generationErrorTitles[error.kind] : 'Couldn’t load saved quizzes'}</strong></p>
            <p>{error?.message ?? storageError}</p>
          </div>
          {error && (
            <button type="button" className={styles.retry} onClick={retry}>
              <RefreshCw size={15} aria-hidden="true" /> {error.kind === 'storage' ? 'Retry Save' : 'Retry'}
            </button>
          )}
        </div>
      )}
      {quizzes.length > 0 && <GeneratedQuizzes quizzes={quizzes} generation={generation} />}
      <div className={styles.tabList} role="tablist" aria-label="Movie materials">
        {tabs.map((tab, index) => (
          <button
            key={tab}
            id={`movie-tab-${tab}`}
            ref={element => { tabButtons.current[index] = element; }}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            aria-controls={`movie-panel-${tab}`}
            tabIndex={activeTab === tab ? 0 : -1}
            onClick={() => setActiveTab(tab)}
            onKeyDown={event => handleTabKey(event, index)}
          >
            {tab}
          </button>
        ))}
      </div>
      {tabs.map(tab => (
        <div
          key={tab}
          id={`movie-panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`movie-tab-${tab}`}
          tabIndex={0}
          hidden={activeTab !== tab}
        >
          {activeTab === tab && panels[tab]}
        </div>
      ))}
    </>
  );
}

export function MovieDetailsPage() {
  const { id } = useParams();
  const { state, retry } = useMovieDetails(id);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  return (
    <div>
      <Link to="/discover" className={simpleStyles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Discover
      </Link>
      {state.status === 'loading' && <MovieHeroSkeleton />}
      {state.status === 'error' && <MovieDetailsError error={state.error} retry={retry} />}
      {state.status === 'ready' && <MovieMaterials key={id} data={state.data} />}
    </div>
  );
}
