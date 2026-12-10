import { Building2, ImageOff, Maximize2, RotateCw, UserRound } from 'lucide-react';
import { useState } from 'react';
import styles from './DetailsImage.module.css';

const placeholders = {
  poster: { Icon: ImageOff, text: 'Poster unavailable' },
  profile: { Icon: UserRound, text: 'Photo unavailable' },
  logo: { Icon: Building2, text: 'Logo unavailable' },
  gallery: { Icon: ImageOff, text: 'Image unavailable' },
};

interface DetailsImageProps {
  src: string | null;
  alt: string;
  kind: keyof typeof placeholders;
  fit?: 'cover' | 'contain';
  eager?: boolean;
  onPreview?: (trigger: HTMLButtonElement) => void;
}

export function DetailsImage({
  src,
  alt,
  kind,
  fit = 'cover',
  eager = false,
  onPreview,
}: DetailsImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (src && src !== failedSrc) {
    const image = (
      <img
        className={`${styles.image} ${fit === 'contain' ? styles.contain : ''}`}
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => setFailedSrc(src)}
      />
    );

    return onPreview ? (
      <button type="button" className={styles.preview} onClick={event => onPreview(event.currentTarget)}>
        {image}
        <span className={styles.visuallyHidden}>Open full-size image</span>
        <Maximize2 className={styles.previewIcon} size={16} aria-hidden="true" />
      </button>
    ) : image;
  }

  const { Icon, text } = placeholders[kind];
  const compact = kind === 'profile' || kind === 'logo';
  return (
    <div className={styles.placeholder}>
      <Icon size={compact ? 20 : 27} strokeWidth={1.5} aria-hidden="true" />
      <span className={compact ? styles.visuallyHidden : undefined}>{text}</span>
      {kind === 'gallery' && src && (
        <button type="button" className={styles.retry} onClick={() => setFailedSrc(null)}>
          <RotateCw size={13} aria-hidden="true" /> Retry image
        </button>
      )}
    </div>
  );
}
