import { useId, type ReactNode, type Ref } from 'react';
import { useT } from '../i18n/I18nContext';
import './preview.css';

export type PreviewMode = 'loading' | '3d' | 'flat' | 'error';

/** The frame around the preview, shared by the loading state and the loaded preview. */
export function PreviewSection({
  mode,
  bottleId,
  fallback,
  sectionRef,
  small = false,
  children,
}: {
  mode: PreviewMode;
  /** The bottle shown (data-bottle), once known. */
  bottleId?: string;
  /** Why the flat preview is shown, for diagnosis (data-fallback). */
  fallback?: string | null;
  sectionRef?: Ref<HTMLElement>;
  /** The small preview next to "Edit label" on a shop's product page. */
  small?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const headingId = useId();
  return (
    <section
      ref={sectionRef}
      className={small ? 'bottle-preview bottle-preview-small' : 'editor-section bottle-preview'}
      aria-labelledby={headingId}
      data-testid={small ? 'bottle-preview-small' : 'bottle-preview'}
      data-mode={mode}
      data-bottle={bottleId}
      data-fallback={fallback ?? undefined}
    >
      <h2 id={headingId}>{t(small ? 'preview:smallTitle' : 'preview:title')}</h2>
      {children}
    </section>
  );
}
