import type { MovieCastMember, MovieCrewMember } from '../../types/movie-details';
import { EmptyMaterials, SourceLink } from './DetailsContent';
import { DetailsImage } from './DetailsImage';
import styles from './MoviePanels.module.css';

type MovieCreditsProps = {
  creditsSourceUrl: string;
} & (
  | { kind: 'cast'; people: MovieCastMember[] }
  | { kind: 'crew'; people: MovieCrewMember[] }
);

export function MovieCredits({ kind, people, creditsSourceUrl }: MovieCreditsProps) {
  const isCast = kind === 'cast';

  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <div className={styles.headingGroup}>
          <h2>{isCast ? 'Cast' : 'Crew'}</h2>
          <p className={styles.count}>{people.length} {people.length === 1 ? 'person' : 'people'}</p>
        </div>
        <SourceLink href={creditsSourceUrl}>
          {isCast ? 'View full cast on TMDB' : 'View full crew on TMDB'}
        </SourceLink>
      </div>

      {people.length === 0 ? (
        <EmptyMaterials>{isCast ? 'No cast members are available.' : 'No crew members are available.'}</EmptyMaterials>
      ) : (
        <ul className={styles.creditGrid}>
          {people.map(person => {
            const credits = 'character' in person ? person.character : person.jobs;
            return (
              <li key={person.id} className={styles.creditCard}>
                <div className={styles.profilePhoto}>
                  <DetailsImage src={person.profileUrl} alt={`Photo of ${person.name}`} kind="profile" />
                </div>
                <div className={styles.creditInfo}>
                  <h3>{person.name}</h3>
                  {credits.length > 0 && <p>{credits.join(' · ')}</p>}
                  <SourceLink href={person.sourceUrl} label={`${person.name} on TMDB`}>TMDB</SourceLink>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
