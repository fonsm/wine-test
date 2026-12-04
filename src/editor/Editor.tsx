import { type KeyboardEvent, lazy, type ReactNode, Suspense, useId, useRef } from 'react';
import { DEFAULT_FONT_FAMILY } from '../fonts/fonts';
import { useT } from '../i18n/I18nContext';
import type { LabelSize } from '../print/geometry';
import { SaveLabelPanel, type LabelSave } from '../embed/SaveLabelPanel';
import { bottleShape, templateDesign } from '../templates/catalog';
import { CollarPanel } from './CollarPanel';
import { GalleryPanel } from '../templates/GalleryPanel';
import { UploadField } from '../upload/UploadField';
import type { CleanImage } from '../upload/types';
import './editor.css';
import { blobToDataUrl, newId } from './ids';
import { LazyGraphicsPanel } from '../graphics/LazyGraphicsPanel';
import { graphicAspect, loadGraphicSvg } from '../graphics/load';
import { LabelCanvas } from './LabelCanvas';
import { resizeLabel } from './operations';
import { LayersPanel } from './LayersPanel';
import type { ElementPatch } from './operations';
import { PropertiesPanel } from './PropertiesPanel';
import { canRedo, canUndo, selectedElement, type EditorState } from './state';
import type { EditorDispatch } from './useEditorState';

// The print download and the label size are only in the workshop (never in the shop or the
// admin page): loaded when they are shown.
const ExportPanel = lazy(() =>
  import('../export/ExportPanel').then((module) => ({ default: module.ExportPanel })),
);
const LabelSizePanel = lazy(() =>
  import('./LabelSizePanel').then((module) => ({ default: module.LabelSizePanel })),
);
// The end of the side panel (design file, licences): loaded right after the editor.
const DesignFileControls = lazy(() =>
  import('../model/DesignFileControls').then((module) => ({ default: module.DesignFileControls })),
);
const LicencesButton = lazy(() =>
  import('./LicencesButton').then((module) => ({ default: module.LicencesButton })),
);

const NUDGE_MM = 1;
const NUDGE_LARGE_MM = 10;

const ARROWS: Readonly<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Keys typed into form fields belong to the field (including the browser's own undo). */
function isFormField(target: EventTarget): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

interface EditorProps {
  /** Document state from useEditorState, owned by the app. */
  state: EditorState;
  dispatch: EditorDispatch;
  /** Shown beside the canvas, for example the bottle preview. */
  preview?: ReactNode;
  /** "Save label" for the personalised label in a shop's popup (embedded only). */
  labelSave?: LabelSave | null;
  /** The bottle is set from outside (the shop's product): no bottle choice. */
  fixedBottle?: boolean;
  /** The collar label may be offered (the shop switches it on per bottle; standalone always). */
  collarAllowed?: boolean;
  /** The label size is set from outside (the shop's bottle): no size choice. */
  fixedLabelSize?: LabelSize | null;
  /**
   * The "Print PDF" section (download for one's own printer or a print shop, calibration page).
   * Not in the shop: there "Save label" makes the PDF for the order.
   */
  printDownload?: boolean;
}

export function Editor({
  state,
  dispatch,
  preview,
  labelSave = null,
  fixedBottle = false,
  collarAllowed = true,
  fixedLabelSize = null,
  printDownload = true,
}: EditorProps) {
  const t = useT();
  const design = state.history.present;
  const selected = selectedElement(state);
  const textFieldRef = useRef<HTMLTextAreaElement>(null);
  const helpId = useId();

  function update(patch: ElementPatch, merge = false) {
    if (selected) dispatch({ type: 'update', id: selected.id, patch, merge });
  }

  async function addImage(image: CleanImage) {
    const dataUrl = await blobToDataUrl(image.blob);
    dispatch({
      type: 'addImage',
      elementId: newId(),
      assetId: newId(),
      dataUrl,
      widthPx: image.width,
      heightPx: image.height,
    });
  }

  const onCanvas = (target: EventTarget) =>
    target instanceof Element && target.closest('.label-canvas') !== null;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (isFormField(event.target)) return;
    const command = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();

    if (command && key === 'z') {
      dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
    } else if (command && key === 'y') {
      dispatch({ type: 'redo' });
    } else if (selected && (event.key === 'Delete' || event.key === 'Backspace')) {
      dispatch({ type: 'delete', id: selected.id });
    } else if (selected && event.key === 'Escape' && onCanvas(event.target)) {
      // Only on the canvas, where the selection is worked with. Elsewhere Escape is left to the
      // page, for example to close the shop's popup.
      dispatch({ type: 'select', id: null });
    } else if (selected && !command && event.key in ARROWS) {
      const [dx, dy] = ARROWS[event.key] ?? [0, 0];
      const step = event.shiftKey ? NUDGE_LARGE_MM : NUDGE_MM;
      // Nudges in a row become one undo step.
      update({ x: selected.x + dx * step, y: selected.y + dy * step }, true);
    } else {
      return;
    }
    event.preventDefault();
  }

  /** Adds a graphic from the library, once its file is loaded (its size gives its proportions). */
  function addGraphic(graphicId: string, at?: { x: number; y: number }) {
    void loadGraphicSvg(graphicId).then((svg) => {
      if (!svg) return;
      dispatch({
        type: 'addGraphic',
        elementId: newId(),
        graphicId,
        aspect: graphicAspect(svg),
        at,
      });
    });
  }

  return (
    // Keyboard shortcuts for everything inside the editor (they bubble up to here).
    // The order of the parts is the focus order; it matches the layout (see editor.css).
    <div className="editor" onKeyDown={handleKeyDown}>
      <div className="editor-toolbar">
        <button
          type="button"
          onClick={() => {
            dispatch({
              type: 'addText',
              id: newId(),
              text: t('editor:defaultText'),
              fontFamily: DEFAULT_FONT_FAMILY,
            });
          }}
        >
          {t('editor:addText')}
        </button>
        <button
          type="button"
          disabled={!canUndo(state)}
          onClick={() => {
            dispatch({ type: 'undo' });
          }}
        >
          {t('editor:undo')}
        </button>
        <button
          type="button"
          disabled={!canRedo(state)}
          onClick={() => {
            dispatch({ type: 'redo' });
          }}
        >
          {t('editor:redo')}
        </button>
        <button
          type="button"
          disabled={!selected}
          onClick={() => {
            if (selected) dispatch({ type: 'delete', id: selected.id });
          }}
        >
          {t('editor:delete')}
        </button>
      </div>

      <div className="editor-layers-area">
        <LayersPanel
          design={design}
          selectedId={state.selectedId}
          onSelect={(id) => {
            dispatch({ type: 'select', id });
          }}
          onMove={(id, index) => {
            dispatch({ type: 'moveLayer', id, index });
          }}
          onReorder={(id, direction) => {
            dispatch({ type: 'reorder', id, direction });
          }}
        />
      </div>

      <div className="editor-stage">
        <LabelCanvas
          design={design}
          selectedId={state.selectedId}
          label={t('editor:canvasLabel')}
          helpId={helpId}
          onSelect={(id) => {
            dispatch({ type: 'select', id });
          }}
          onChange={(id, patch) => {
            dispatch({ type: 'update', id, patch });
          }}
          onEditText={(id) => {
            dispatch({ type: 'select', id });
            // Wait for the panel to show this element's text field.
            requestAnimationFrame(() => textFieldRef.current?.focus());
          }}
          onDropGraphic={(graphicId, at) => {
            addGraphic(graphicId, at);
          }}
        />
        <p id={helpId} className="editor-hint">
          {t('editor:canvasHelp')}
        </p>
      </div>

      <div className="editor-upload">
        <UploadField labelSize={design.labelSize} onImage={(image) => void addImage(image)} />
      </div>

      {preview && <div className="editor-preview">{preview}</div>}

      <div className="editor-panel">
        <GalleryPanel
          design={design}
          onApplyTemplate={(id) => {
            // A fixed size (the shop's bottle) stays; the template's elements keep their place
            // relative to the centre, as when the size changes.
            const template = templateDesign(id);
            dispatch({
              type: 'applyTemplate',
              design: fixedLabelSize ? resizeLabel(template, fixedLabelSize) : template,
            });
          }}
          onPickBottle={
            fixedBottle
              ? undefined
              : (bottleId) => {
                  dispatch({ type: 'setBottle', bottleId });
                }
          }
        />
        <LazyGraphicsPanel
          onAdd={(graphicId) => {
            addGraphic(graphicId);
          }}
        />
        {!fixedLabelSize && (
          <Suspense fallback={null}>
            <LabelSizePanel
              size={design.labelSize}
              onChange={(size, merge) => {
                dispatch({ type: 'resizeLabel', size, merge });
              }}
            />
          </Suspense>
        )}
        {collarAllowed && bottleShape(design.bottleId).collar && (
          <CollarPanel
            collar={design.collar}
            onSwitch={(enabled) => {
              dispatch({ type: 'switchCollar', enabled });
            }}
            onChange={(patch, merge) => {
              dispatch({ type: 'setCollar', patch, merge });
            }}
          />
        )}
        <PropertiesPanel
          element={selected}
          onMakeBackground={() => {
            if (selected) dispatch({ type: 'makeBackground', id: selected.id });
          }}
          textFieldRef={textFieldRef}
          onChange={update}
          onReorder={(direction) => {
            if (selected) dispatch({ type: 'reorder', id: selected.id, direction });
          }}
        />
        {labelSave && <SaveLabelPanel design={design} save={labelSave} />}
        {printDownload && (
          <Suspense fallback={null}>
            <ExportPanel design={design} />
          </Suspense>
        )}
        <Suspense fallback={null}>
          <DesignFileControls
            design={design}
            onLoad={(loaded) => {
              // A fixed bottle and label size (the shop's product) stay, whatever the file was made
              // for.
              const kept = fixedBottle ? { ...loaded, bottleId: design.bottleId } : loaded;
              dispatch({
                type: 'load',
                design: fixedLabelSize ? resizeLabel(kept, fixedLabelSize) : kept,
              });
            }}
          />
          <LicencesButton />
        </Suspense>
      </div>
    </div>
  );
}
