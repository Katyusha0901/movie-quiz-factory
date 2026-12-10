import type { MovieDetails } from '../../types/movie-details';
import { MovieFacts } from './DetailsContent';
import {
  formatNamedCodes,
  formatOriginalLanguage,
  formatReleaseDate,
  formatRuntime,
  NOT_AVAILABLE,
} from './movie-format';
import styles from './MoviePanels.module.css';

type OverviewMovie = Pick<MovieDetails,
  'releaseDate' | 'status' | 'runtime' | 'genres' | 'originalLanguage' |
  'spokenLanguages' | 'productionCountries'
>;

export function MovieOverview({ movie }: { movie: OverviewMovie }) {
  return (
    <section className={styles.section}>
      <h2>Film details</h2>
      <MovieFacts facts={[
        { label: 'Release date', value: formatReleaseDate(movie.releaseDate) },
        { label: 'Status', value: movie.status },
        { label: 'Runtime', value: formatRuntime(movie.runtime) },
        { label: 'Genres', value: movie.genres.join(', ') || NOT_AVAILABLE },
        { label: 'Original language', value: formatOriginalLanguage(movie.originalLanguage, movie.spokenLanguages) },
        { label: 'Spoken languages', value: formatNamedCodes(movie.spokenLanguages) },
        { label: 'Production countries', value: formatNamedCodes(movie.productionCountries) },
      ]} />
    </section>
  );
}
