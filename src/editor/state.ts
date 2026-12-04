// Editor state: the design (with undo history) is the only document state. The selection is
// view state and is never saved or put on the undo stack.
import { collarDefaults } from '../collar/defaults';
import { graphicInfo } from '../graphics/library';
import { designSchema, type Design, type DesignElement } from '../model/schema';
import type { LabelSize } from '../print/geometry';
import {
  commit,
  createHistory,
  redo,
  undo,
  canRedo as historyCanRedo,
  canUndo as historyCanUndo,
  type History,
} from './history';
import {
  addGraphicElement,
  addImageElement,
  addTextElement,
  deleteElement,
  type ElementPatch,
  type LayerDirection,
  makeBackground,
  moveElementTo,
  reorderElement,
  resizeLabel,
  updateElement,
} from './operations';

export interface EditorState {
  history: History<Design>;
  selectedId: string | null;
}

export type EditorAction =
  | { type: 'addText'; id: string; text: string; fontFamily: string }
  | {
      type: 'addImage';
      elementId: string;
      assetId: string;
      dataUrl: string;
      widthPx: number;
      heightPx: number;
    }
  /** A graphic from the library; `at`: where it was dropped (label mm), else in the middle. */
  | {
      type: 'addGraphic';
      elementId: string;
      graphicId: string;
      aspect: number;
      at?: { x: number; y: number };
    }
  /** "Use as background": over the whole label with bleed, behind everything. */
  | { type: 'makeBackground'; id: string }
  /** `merge`: consecutive changes to the same fields of the same element become one undo step (typing). */
  | { type: 'update'; id: string; patch: ElementPatch; merge?: boolean }
  | { type: 'delete'; id: string }
  | { type: 'reorder'; id: string; direction: LayerDirection }
  /** Drag-and-drop in the layers panel: to a place in the order (0 = back). */
  | { type: 'moveLayer'; id: string; index: number }
  /** `merge`: typing a size into the fields becomes one undo step. */
  | { type: 'resizeLabel'; size: LabelSize; merge?: boolean }
  | { type: 'select'; id: string | null }
  | { type: 'undo' }
  | { type: 'redo' }
  /** Replaces the label with a template (one undo step); the chosen bottle stays. */
  | { type: 'applyTemplate'; design: Design }
  | { type: 'setBottle'; bottleId: string }
  /** Switched on with no text yet, the collar starts with the label's text and colour. */
  | { type: 'switchCollar'; enabled: boolean }
  /** `merge`: typing the text becomes one undo step. */
  | { type: 'setCollar'; patch: Partial<Omit<Design['collar'], 'enabled'>>; merge?: boolean }
  /** Replaces the design (opened from a file) and starts a fresh history. */
  | { type: 'load'; design: Design };

export function createEditorState(design: Design): EditorState {
  return { history: createHistory(design), selectedId: null };
}

const hasElement = (design: Design, id: string | null): id is string =>
  id !== null && design.elements.some((element) => element.id === id);

/** Keeps the selection only if the element still exists (for example after undo). */
function withHistory(
  state: EditorState,
  history: History<Design>,
  selectedId = state.selectedId,
): EditorState {
  if (history === state.history && selectedId === state.selectedId) return state;
  return { history, selectedId: hasElement(history.present, selectedId) ? selectedId : null };
}

function mergeKey(id: string, patch: ElementPatch): string {
  const fields = Object.keys(patch).filter((key) => key !== 'style');
  const styleFields = Object.keys(patch.style ?? {}).map((key) => `style.${key}`);
  return `update:${id}:${[...fields, ...styleFields].sort().join(',')}`;
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const design = state.history.present;
  switch (action.type) {
    case 'addText':
      return withHistory(state, commit(state.history, addTextElement(design, action)), action.id);
    case 'addImage': {
      const next = addImageElement(design, action);
      // The image data comes from outside the editor: validate the whole design once.
      if (!designSchema.safeParse(next).success) return state;
      return withHistory(state, commit(state.history, next), action.elementId);
    }
    case 'addGraphic': {
      const graphic = graphicInfo(action.graphicId);
      if (!graphic) return state;
      const next = addGraphicElement(design, { ...action, graphic });
      if (!designSchema.safeParse(next).success) return state;
      return withHistory(state, commit(state.history, next), action.elementId);
    }
    case 'makeBackground':
      return withHistory(state, commit(state.history, makeBackground(design, action.id)));
    case 'update': {
      const next = updateElement(design, action.id, action.patch);
      const key = action.merge ? mergeKey(action.id, action.patch) : undefined;
      return withHistory(state, commit(state.history, next, key));
    }
    case 'delete':
      return withHistory(state, commit(state.history, deleteElement(design, action.id)));
    case 'reorder':
      return withHistory(
        state,
        commit(state.history, reorderElement(design, action.id, action.direction)),
      );
    case 'moveLayer': {
      const next = moveElementTo(design, action.id, action.index);
      return next === design ? state : withHistory(state, commit(state.history, next));
    }
    case 'resizeLabel':
      return withHistory(
        state,
        commit(
          state.history,
          resizeLabel(design, action.size),
          action.merge ? 'resizeLabel' : undefined,
        ),
      );
    case 'select':
      return action.id === null || hasElement(design, action.id)
        ? { ...state, selectedId: action.id }
        : state;
    case 'undo':
      return withHistory(state, undo(state.history));
    case 'redo':
      return withHistory(state, redo(state.history));
    case 'applyTemplate': {
      const next = { ...action.design, bottleId: design.bottleId, collar: design.collar };
      if (!designSchema.safeParse(next).success) return state;
      return withHistory(state, commit(state.history, next), null);
    }
    case 'setBottle':
      if (action.bottleId === design.bottleId) return state;
      return withHistory(state, commit(state.history, { ...design, bottleId: action.bottleId }));
    case 'switchCollar': {
      if (action.enabled === design.collar.enabled) return state;
      const collar =
        action.enabled && design.collar.text === ''
          ? collarDefaults(design)
          : { ...design.collar, enabled: action.enabled };
      return withHistory(state, commit(state.history, { ...design, collar }));
    }
    case 'setCollar': {
      const next = { ...design, collar: { ...design.collar, ...action.patch } };
      if (!designSchema.safeParse(next).success) return state;
      return withHistory(
        state,
        // Typing the text, or dragging the colour, each in a row is one undo step.
        commit(
          state.history,
          next,
          action.merge ? `collar:${Object.keys(action.patch).join(',')}` : undefined,
        ),
      );
    }
    case 'load':
      return createEditorState(action.design);
  }
}

export const canUndo = (state: EditorState): boolean => historyCanUndo(state.history);
export const canRedo = (state: EditorState): boolean => historyCanRedo(state.history);

export function selectedElement(state: EditorState): DesignElement | null {
  return state.history.present.elements.find((element) => element.id === state.selectedId) ?? null;
}
