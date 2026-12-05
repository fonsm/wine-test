// The graphics gallery: the library's drawings by category. Drag one onto the label (it lands
// where it is dropped), or press it to place it in the middle (keyboard, phones).
import { useEffect, useId, useState, type DragEvent } from 'react';
import { useT } from '../i18n/I18nContext';
import {
  GRAPHICS,
  GRAPHIC_CATEGORIES,
  GRAPHIC_DRAG_TYPE,
  graphicName,
  shopGraphics,
  type GraphicCategory,
  type GraphicInfo,
} from './library';
import { cachedGraphicSvg, graphicDataUrl, loadGraphicSvg } from './load';

interface GraphicsPanelProps {
  /** Adds the graphic in the middle of the label. */
  onAdd: (graphicId: string) => void;
}

/** Loads the graphics of a category, and re-renders once they are there. */
function useLoadedGraphics(graphics: readonly GraphicInfo[]): void {
  const [, setLoaded] = useState(0);
  useEffect(() => {
    let active = true;
    void Promise.all(graphics.map((graphic) => loadGraphicSvg(graphic.id))).then(() => {
      if (active) setLoaded((count) => count + 1);
    });
    return () => {
      active = false;
    };
  }, [graphics]);
}

function Thumbnail({ graphic, name }: { graphic: GraphicInfo; name: string }) {
  const svg = cachedGraphicSvg(graphic.id);
  return svg ? (
    <img
      src={graphicDataUrl(svg, graphic.colors, graphic.defaultColor ?? null)}
      alt={name}
      draggable={false}
    />
  ) : (
    <span className="graphics-placeholder" role="img" aria-label={name} />
  );
}

/** The graphics of one kind: built-in, or the shop's own. */
function graphicsOf(category: GraphicCategory): readonly GraphicInfo[] {
  return category === 'shop'
    ? shopGraphics()
    : GRAPHICS.filter((each) => each.category === category);
}

export default function GraphicsPanel({ onAdd }: GraphicsPanelProps) {
  const t = useT();
  const headingId = useId();
  const categoryId = useId();
  const hintId = useId();
  // The shop's own graphics come first, when it has any.
  const categories: GraphicCategory[] =
    shopGraphics().length > 0 ? ['shop', ...GRAPHIC_CATEGORIES] : [...GRAPHIC_CATEGORIES];
  const [category, setCategory] = useState<GraphicCategory>(categories[0] ?? 'frames');
  const [shown, setShown] = useState(() => graphicsOf(categories[0] ?? 'frames'));
  useLoadedGraphics(shown);

  function startDrag(event: DragEvent<HTMLButtonElement>, graphicId: string) {
    event.dataTransfer.setData(GRAPHIC_DRAG_TYPE, graphicId);
    event.dataTransfer.effectAllowed = 'copy';
  }

  return (
    <section className="editor-section graphics-panel" aria-labelledby={headingId}>
      <h2 id={headingId}>{t('editor:graphics.title')}</h2>
      <div className="editor-field">
        <label htmlFor={categoryId}>{t('editor:graphics.category')}</label>
        <select
          id={categoryId}
          value={category}
          onChange={(event) => {
            const next = event.target.value as GraphicCategory;
            setCategory(next);
            setShown(graphicsOf(next));
          }}
        >
          {categories.map((each) => (
            <option key={each} value={each}>
              {t(`graphics:categories.${each}`)}
            </option>
          ))}
        </select>
      </div>
      <p id={hintId} className="editor-hint">
        {t('editor:graphics.hint')}
      </p>
      <ul className="graphics-grid" aria-label={t(`graphics:categories.${category}`)}>
        {shown.map((graphic) => {
          const name = graphicName(graphic.id) ?? t(`graphics:names.${graphic.id}`);
          return (
            <li key={graphic.id}>
              <button
                type="button"
                draggable
                title={name}
                aria-describedby={hintId}
                onDragStart={(event) => {
                  startDrag(event, graphic.id);
                }}
                onClick={() => {
                  onAdd(graphic.id);
                }}
              >
                <Thumbnail graphic={graphic} name={name} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
