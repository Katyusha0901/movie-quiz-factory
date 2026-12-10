import { EmptyMaterials } from './DetailsContent';
import styles from './MoviePanels.module.css';

export function MovieKeywords({ keywords }: { keywords: string[] }) {
  return (
    <section className={styles.section}>
      <h2>Keywords</h2>
      <p className={styles.description}>Keywords describe the themes and concepts associated with this movie.</p>
      {keywords.length === 0 ? (
        <EmptyMaterials>No keywords are available.</EmptyMaterials>
      ) : (
        <ul className={styles.keywords}>
          {keywords.map(keyword => <li key={keyword}>{keyword}</li>)}
        </ul>
      )}
    </section>
  );
}
