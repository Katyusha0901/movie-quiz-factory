import { X } from 'lucide-react';
import { useRef, useState, type SyntheticEvent } from 'react';
import type { MovieDetailsResponse, MovieImage } from '../../types/movie-details';
import { EmptyMaterials, SourceLink } from './DetailsContent';
import { DetailsImage } from './DetailsImage';
import styles from './MovieGallery.module.css';
import panelStyles from './MoviePanels.module.css';

interface GalleryPreview {
  image: MovieImage;
  label: string;
}

interface GallerySectionProps {
  kind: 'poster' | 'backdrop';
  images: MovieImage[];
  movieTitle: string;
  openPreview: (preview: GalleryPreview, trigger: HTMLButtonElement) => void;
}

function GallerySection({ kind, images, movieTitle, openPreview }: GallerySectionProps) {
  const isPoster = kind === 'poster';
  const label = isPoster ? 'Poster' : 'Backdrop';

  return (
    <section className={panelStyles.section}>
      <div className={panelStyles.headingGroup}>
        <h2>{label}s</h2>
        <p className={panelStyles.count}>{images.length} {images.length === 1 ? 'image' : 'images'}</p>
      </div>
      {images.length === 0 ? (
        <EmptyMaterials>{isPoster ? 'No posters are available.' : 'No backdrops are available.'}</EmptyMaterials>
      ) : (
        <ul className={`${styles.grid} ${isPoster ? styles.posters : styles.backdrops}`}>
          {images.map((image, index) => {
            const imageLabel = `${label} ${index + 1} for ${movieTitle}`;
            return (
              <li key={image.id} className={styles.item}>
                <div className={styles.thumbnail}>
                  <DetailsImage
                    src={image.url}
                    alt={imageLabel}
                    kind="gallery"
                    fit={isPoster ? 'cover' : 'contain'}
                    onPreview={trigger => openPreview({ image, label: imageLabel }, trigger)}
                  />
                </div>
                <SourceLink href={image.sourceUrl} label={`${imageLabel} on TMDB`}>View on TMDB</SourceLink>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function MovieGallery({ images, movieTitle }: { images: MovieDetailsResponse['images']; movieTitle: string }) {
  const [preview, setPreview] = useState<GalleryPreview | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  function openPreview(nextPreview: GalleryPreview, trigger: HTMLButtonElement) {
    opener.current = trigger;
    setPreview(nextPreview);
    dialog.current?.showModal();
    closeButton.current?.focus();
  }

  function restoreFocus(event: SyntheticEvent<HTMLDialogElement>) {
    // A queued close event can arrive after the dialog has reopened.
    if (event.currentTarget.open) {
      return;
    }
    setPreview(null);
    opener.current?.focus();
    opener.current = null;
  }

  return (
    <div className={panelStyles.panelStack}>
      <GallerySection kind="poster" images={images.posters} movieTitle={movieTitle} openPreview={openPreview} />
      <GallerySection kind="backdrop" images={images.backdrops} movieTitle={movieTitle} openPreview={openPreview} />
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="image-preview-title"
        onClose={restoreFocus}
        onClick={event => {
          if (event.target === event.currentTarget) {
            event.currentTarget.close();
          }
        }}
      >
        <div className={styles.dialogContent}>
          <div className={styles.dialogHeader}>
            <h2 id="image-preview-title">{preview?.label ?? 'Image preview'}</h2>
            <button
              ref={closeButton}
              type="button"
              className={styles.close}
              aria-label="Close image preview"
              onClick={() => dialog.current?.close()}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          {preview && (
            <>
              <div className={styles.fullImage}>
                <DetailsImage key={preview.image.id} src={preview.image.url} alt={preview.label} kind="gallery" fit="contain" eager />
              </div>
              <SourceLink href={preview.image.sourceUrl}>View on TMDB</SourceLink>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
