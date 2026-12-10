import type { MovieCompany, NamedCode } from '../../types/movie-details';
import { EmptyMaterials, MovieFacts, SourceLink } from './DetailsContent';
import { DetailsImage } from './DetailsImage';
import { formatCountry, formatMoney, formatNamedCodes } from './movie-format';
import styles from './MoviePanels.module.css';

interface MovieProductionProps {
  budget: number | null;
  revenue: number | null;
  countries: NamedCode[];
  companies: MovieCompany[];
}

export function MovieProduction({ budget, revenue, countries, companies }: MovieProductionProps) {
  return (
    <div className={styles.panelStack}>
      <section className={styles.section}>
        <h2>Production and finances</h2>
        <MovieFacts facts={[
          { label: 'Budget', value: formatMoney(budget) },
          { label: 'Box office', value: formatMoney(revenue) },
          { label: 'Production countries', value: formatNamedCodes(countries) },
        ]} />
      </section>

      <section className={styles.section}>
        <h2>Production companies</h2>
        {companies.length === 0 ? (
          <EmptyMaterials>No production companies are available.</EmptyMaterials>
        ) : (
          <ul className={styles.creditGrid}>
            {companies.map(company => (
              <li key={company.id} className={styles.creditCard}>
                <div className={styles.companyLogo}>
                  <DetailsImage src={company.logoUrl} alt={`${company.name} logo`} kind="logo" fit="contain" />
                </div>
                <div className={styles.creditInfo}>
                  <h3>{company.name}</h3>
                  {company.originCountry && <p>{formatCountry(company.originCountry)}</p>}
                  <SourceLink href={company.sourceUrl} label={`${company.name} on TMDB`}>TMDB</SourceLink>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
