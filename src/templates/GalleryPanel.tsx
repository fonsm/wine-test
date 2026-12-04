import { useEffect, useId, useState } from 'react';
import { LabelRenderer, prepareDesign } from '../render/renderLabel';
import { useT } from '../i18n/I18nContext';
import type { Design } from '../model/schema';
import type { BottleShape } from './bottles';
import { activeBottles, activeTemplates } from './catalog';
import './gallery.css';
import { silhouette } from './silhouette';
import { thumbnailUrl } from './thumbnails';

interface GalleryPanelProps {
  design: Design;
  onApplyTemplate: (templateId: string) => void;
  /** Without it, no bottle choice: embedded in a shop, the product sets the bottle. */
  onPickBottle?: (bottleId: string) => void;
}

export function GalleryPanel({ design, onApplyTemplate, onPickBottle }: GalleryPanelProps) {
  const t = useT();
  const headingId = useId();
  const hintId = useId();
  return (
    <section className="editor-section gallery" aria-labelledby={headingId}>
      <h2 id={headingId}>{t(onPickBottle ? 'templates:title' : 'templates:titleTemplatesOnly')}</h2>
      <div className="gallery-group" role="group" aria-label={t('templates:templates')}>
        {activeTemplates().map((template) => (
          <button
            key={template.id}
            type="button"
            className="gallery-item"
            aria-pressed={design.templateId === template.id}
            aria-describedby={hintId}
            onClick={() => {
              onApplyTemplate(template.id);
            }}
          >
            <TemplateThumbnail id={template.id} design={template.design} />
            {/* A shop's template carries its own name (plain text from the shop). */}
            <span>{template.name ?? t(`templates:templateNames.${template.id}`)}</span>
          </button>
        ))}
      </div>
      <p id={hintId} className="editor-hint">
        {t('templates:replaceHint')}
      </p>
      {onPickBottle && (
        <div className="gallery-group" role="group" aria-label={t('templates:bottles')}>
          {activeBottles().map((bottle) => (
            <button
              key={bottle.id}
              type="button"
              className="gallery-item"
              aria-pressed={design.bottleId === bottle.id}
              onClick={() => {
                onPickBottle(bottle.id);
              }}
            >
              <BottleSilhouette bottle={bottle} />
              <span>{bottle.name ?? t(`templates:bottleNames.${bottle.id}`)}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Longer side of a live-drawn preview in pixels (as the pre-rendered thumbnails). */
const LIVE_THUMBNAIL_PX = 160;

/** A preview drawn from the design, for a shop's template (it has no pre-rendered picture). */
function useLiveThumbnail(design: Design, needed: boolean): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!needed) return;
    let active = true;
    const renderer = new LabelRenderer();
    void prepareDesign(design).then(() => {
      if (!active) return;
      setSrc(renderer.draw(design, LIVE_THUMBNAIL_PX).toDataURL('image/png'));
      renderer.dispose();
    });
    return () => {
      active = false;
    };
  }, [design, needed]);
  return src;
}

/** The template's picture: pre-rendered, or drawn live. Decorative: the button has the name. */
function TemplateThumbnail({ id, design }: { id: string; design: Design }) {
  const prerendered = thumbnailUrl(id);
  const live = useLiveThumbnail(design, prerendered === null);
  const src = prerendered ?? live;
  const { widthMm, heightMm } = design.labelSize;
  return (
    <span
      className="gallery-picture gallery-label"
      style={{ aspectRatio: `${String(widthMm)} / ${String(heightMm)}` }}
    >
      {src && <img src={src} alt="" />}
    </span>
  );
}

function BottleSilhouette({ bottle }: { bottle: BottleShape }) {
  const clipId = useId();
  const { viewBox, outline, capsuleHeight } = silhouette(bottle);
  return (
    <span className="gallery-picture">
      <svg
        viewBox={`${String(viewBox.x)} ${String(viewBox.y)} ${String(viewBox.width)} ${String(viewBox.height)}`}
        aria-hidden="true"
        focusable="false"
      >
        <clipPath id={clipId}>
          <path d={outline} />
        </clipPath>
        <path d={outline} fill={bottle.glassColor} />
        <rect
          x={viewBox.x}
          y={0}
          width={viewBox.width}
          height={capsuleHeight}
          fill={bottle.capsuleColor}
          clipPath={`url(#${clipId})`}
        />
      </svg>
    </span>
  );
}
