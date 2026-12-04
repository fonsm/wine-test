// The layers panel, left of the label: collapsed by default, so it takes one line. Opened, it
// lists the elements front first, each with a coloured indicator (layerSwatch.ts), the selected
// one highlighted. Reordering: drag a row by its grip, or Alt + arrow keys on a row (WCAG 2.5.7:
// a way without dragging; "Forward/Backward" in Properties does the same).
import type { TFunction } from 'i18next';
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useT } from '../i18n/I18nContext';
import type { Design, DesignElement } from '../model/schema';
import { graphicName } from '../graphics/library';
import { layerSwatch } from './layerSwatch';
import type { LayerDirection } from './operations';

interface LayersPanelProps {
  design: Design;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** To a place in the stored order (0 = back). */
  onMove: (id: string, index: number) => void;
  onReorder: (id: string, direction: LayerDirection) => void;
}

const MAX_NAME_LENGTH = 40;
/** A drag starts after this many pixels, so a plain click on the grip selects nothing. */
const DRAG_THRESHOLD_PX = 4;

export function layerName(t: TFunction, element: DesignElement): string {
  switch (element.type) {
    case 'text': {
      const text = element.text.replace(/\s+/g, ' ').trim();
      if (!text) return t('editor:emptyText');
      return text.length > MAX_NAME_LENGTH ? `${text.slice(0, MAX_NAME_LENGTH)}…` : text;
    }
    case 'image':
      return t('editor:imageLayer');
    case 'shape':
      return t('editor:shapeLayer');
    case 'graphic':
      return (
        graphicName(element.graphicId) ??
        t(`graphics:names.${element.graphicId}`, { defaultValue: t('editor:graphicLayer') })
      );
  }
}

function Swatch({ element, design }: { element: DesignElement; design: Design }) {
  const swatch = layerSwatch(element, design);
  const style =
    swatch.kind === 'color'
      ? { backgroundColor: swatch.color }
      : swatch.kind === 'outline'
        ? { borderColor: swatch.color }
        : { backgroundImage: `url("${swatch.src}")` };
  return <span className={`layer-swatch layer-swatch-${swatch.kind}`} style={style} aria-hidden />;
}

interface Drag {
  id: string;
  pointerId: number;
  startY: number;
  moving: boolean;
  /** Front-first row the dragged one would go to. */
  target: number;
}

export function LayersPanel({ design, selectedId, onSelect, onMove, onReorder }: LayersPanelProps) {
  const t = useT();
  const headingId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const { elements } = design;
  const frontFirst = [...elements].reverse();
  const last = elements.length - 1;

  /** Front-first row under the pointer's height. */
  function rowAt(clientY: number): number {
    let index = 0;
    frontFirst.forEach((element, row) => {
      const box = rowRefs.current.get(element.id)?.getBoundingClientRect();
      if (box && clientY > box.top + box.height / 2) index = row;
    });
    return index;
  }

  function startDrag(event: PointerEvent<HTMLSpanElement>, id: string) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const row = frontFirst.findIndex((element) => element.id === id);
    setDrag({ id, pointerId: event.pointerId, startY: event.clientY, moving: false, target: row });
  }

  function moveDrag(event: PointerEvent<HTMLSpanElement>) {
    if (drag?.pointerId !== event.pointerId) return;
    const moving = drag.moving || Math.abs(event.clientY - drag.startY) > DRAG_THRESHOLD_PX;
    setDrag({ ...drag, moving, target: moving ? rowAt(event.clientY) : drag.target });
  }

  function endDrag(event: PointerEvent<HTMLSpanElement>) {
    if (drag?.pointerId !== event.pointerId) return;
    if (drag.moving) onMove(drag.id, last - drag.target);
    setDrag(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    // The list shows the front first: up is towards the front.
    onReorder(id, event.key === 'ArrowUp' ? 'forward' : 'backward');
    // The moved row keeps the focus once React has moved it.
    requestAnimationFrame(() => buttonRefs.current.get(id)?.focus());
  }

  return (
    <section className="editor-section layers-panel" aria-labelledby={headingId}>
      <h2 id={headingId} className="layers-heading">
        <button
          type="button"
          className="layers-toggle"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <span className="layers-chevron" aria-hidden>
            ▸
          </span>
          {t('editor:layers')}
          <span className="layers-count">{elements.length}</span>
        </button>
      </h2>
      <div id={listId} hidden={!open}>
        {elements.length === 0 && <p className="editor-hint">{t('editor:noLayers')}</p>}
        <ul className="editor-layers" aria-label={t('editor:layers')}>
          {frontFirst.map((element, row) => {
            const dragged = drag?.moving && drag.id === element.id;
            const dropBefore = drag?.moving && !dragged && drag.target === row;
            return (
              <li
                key={element.id}
                ref={(node) => {
                  if (node) rowRefs.current.set(element.id, node);
                  else rowRefs.current.delete(element.id);
                }}
                className={[
                  'layer-row',
                  element.id === selectedId ? 'layer-row-selected' : '',
                  dragged ? 'layer-row-dragged' : '',
                  dropBefore ? 'layer-row-drop' : '',
                ].join(' ')}
              >
                {/* Mouse and touch only; the keyboard way is Alt + arrow keys on the row. */}
                <span
                  className="layer-grip"
                  aria-hidden
                  onPointerDown={(event) => {
                    startDrag(event, element.id);
                  }}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={() => {
                    setDrag(null);
                  }}
                >
                  ⋮⋮
                </span>
                {/* Layer names come from user text: rendered as plain text. */}
                <button
                  ref={(node) => {
                    if (node) buttonRefs.current.set(element.id, node);
                    else buttonRefs.current.delete(element.id);
                  }}
                  type="button"
                  aria-pressed={element.id === selectedId}
                  aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                  onClick={() => {
                    onSelect(element.id);
                  }}
                  onKeyDown={(event) => {
                    handleKeyDown(event, element.id);
                  }}
                >
                  <Swatch element={element} design={design} />
                  <span className="layer-name">{layerName(t, element)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
