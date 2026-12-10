import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';
import styles from './SimplePage.module.css';

export function MovieDetailsPage() {
  const { id } = useParams();

  return (
    <section className={styles.page}>
      <Link to="/discover" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Discover
      </Link>
      <h1>Movie details</h1>
      <p>Movie ID: {id}</p>
    </section>
  );
}
