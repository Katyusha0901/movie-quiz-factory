import { ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './MoviePanels.module.css';

export function SourceLink({ href, children, label }: { href: string; children: ReactNode; label?: string }) {
  return (
    <a
      className={styles.source}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
    >
      {children} <ArrowUpRight size={14} aria-hidden="true" />
    </a>
  );
}

export function MovieFacts({ facts }: { facts: { label: string; value: string }[] }) {
  return (
    <dl className={styles.facts}>
      {facts.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function EmptyMaterials({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}
