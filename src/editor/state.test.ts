import { describe, expect, it } from 'vitest';
import { createEmptyDesign, type Design } from '../model/schema';
import { PNG_DATA_URL, sampleDesign } from '../model/testing/fixtures';
import {
  canRedo,
  canUndo,
  createEditorState,
  editorReducer,
  selectedElement,
  type EditorAction,
  type EditorState,
} from './state';

const run = (state: EditorState, ...actions: EditorAction[]) =>
  actions.reduce(editorReducer, state);
const design = (state: EditorState) => state.history.present;
const ids = (state: EditorState) => design(state).elements.map((element) => element.id);

const addText: EditorAction = { type: 'addText', id: 't1', text: 'Riesling', fontFamily: 'Inter' };
const addImage: EditorAction = {
  type: 'addImage',
  elementId: 'i1',
  assetId: 'a1',
  dataUrl: PNG_DATA_URL,
  widthPx: 100,
  heightPx: 50,
};

describe('editorReducer', () => {
  it('starts with the given design and nothing selected', () => {
    const start = createEditorState(sampleDesign());
    expect(design(start)).toEqual(sampleDesign());
    expect(start.selectedId).toBeNull();
    expect(canUndo(start)).toBe(false);
  });

  it('adding text adds and selects it; undo removes it and clears the selection', () => {
    const added = run(createEditorState(createEmptyDesign()), addText);
    expect(ids(added)).toEqual(['t1']);
    expect(added.selectedId).toBe('t1');

    const undone = run(added, { type: 'undo' });
    expect(ids(undone)).toEqual([]);
    expect(undone.selectedId).toBeNull();

    const redone = run(undone, { type: 'redo' });
    expect(ids(redone)).toEqual(['t1']);
  });

  it('adding an image adds the asset and the element in one undo step', () => {
    const added = run(createEditorState(createEmptyDesign()), addImage);
    expect(Object.keys(design(added).assets)).toEqual(['a1']);
    expect(added.selectedId).toBe('i1');
    const undone = run(added, { type: 'undo' });
    expect(design(undone)).toEqual(createEmptyDesign());
  });

  it('add text, add image, move, undo: the move is undone, the elements stay', () => {
    const moved = run(createEditorState(createEmptyDesign()), addText, addImage, {
      type: 'update',
      id: 'i1',
      patch: { x: 1, y: 2 },
    });
    expect(selectedElement(moved)).toMatchObject({ id: 'i1', x: 1, y: 2 });

    const undone = run(moved, { type: 'undo' });
    expect(ids(undone)).toEqual(['t1', 'i1']);
    expect(selectedElement(undone)?.x).not.toBe(1);
    expect(canRedo(undone)).toBe(true);
  });

  it('every drag is its own undo step', () => {
    const state = run(
      createEditorState(createEmptyDesign()),
      addText,
      { type: 'update', id: 't1', patch: { x: 1 } },
      { type: 'update', id: 't1', patch: { x: 2 } },
    );
    expect(selectedElement(run(state, { type: 'undo' }))?.x).toBe(1);
  });

  it('typing into one field is merged into one undo step', () => {
    const state = run(
      createEditorState(createEmptyDesign()),
      addText,
      { type: 'update', id: 't1', patch: { text: 'R' }, merge: true },
      { type: 'update', id: 't1', patch: { text: 'Ro' }, merge: true },
      { type: 'update', id: 't1', patch: { text: 'Rosé' }, merge: true },
    );
    const undone = run(state, { type: 'undo' });
    expect(selectedElement(undone)).toMatchObject({ text: 'Riesling' });
  });

  it('changes to different fields are separate undo steps even when merged', () => {
    const state = run(
      createEditorState(createEmptyDesign()),
      addText,
      { type: 'update', id: 't1', patch: { text: 'Rosé' }, merge: true },
      { type: 'update', id: 't1', patch: { style: { fontSizePt: 30 } }, merge: true },
    );
    expect(selectedElement(run(state, { type: 'undo' }))).toMatchObject({ text: 'Rosé' });
  });

  it('delete removes and deselects; undo brings the element and its image back', () => {
    const start = run(createEditorState(createEmptyDesign()), addImage);
    const deleted = run(start, { type: 'delete', id: 'i1' });
    expect(ids(deleted)).toEqual([]);
    expect(design(deleted).assets).toEqual({});
    expect(deleted.selectedId).toBeNull();

    const undone = run(deleted, { type: 'undo' });
    expect(ids(undone)).toEqual(['i1']);
    expect(Object.keys(design(undone).assets)).toEqual(['a1']);
  });

  it('changes the layer order as an undoable step', () => {
    const state = run(createEditorState(sampleDesign()), {
      type: 'reorder',
      id: 'bg',
      direction: 'front',
    });
    expect(ids(state)).toEqual(['frame', 'title', 'logo', 'bg']);
    expect(ids(run(state, { type: 'undo' }))).toEqual(['bg', 'frame', 'title', 'logo']);
  });

  it('selecting does not create undo steps', () => {
    const state = run(createEditorState(sampleDesign()), { type: 'select', id: 'title' });
    expect(state.selectedId).toBe('title');
    expect(canUndo(state)).toBe(false);
  });

  it('ignores selecting an unknown element', () => {
    expect(
      run(createEditorState(sampleDesign()), { type: 'select', id: 'nope' }).selectedId,
    ).toBeNull();
  });

  it('ignores invalid updates without creating an undo step', () => {
    const start = run(createEditorState(createEmptyDesign()), addText);
    const state = run(start, { type: 'update', id: 't1', patch: { style: { color: 'nope' } } });
    expect(state).toBe(start);
  });

  it('opening a design replaces it and starts a fresh history', () => {
    const state = run(createEditorState(createEmptyDesign()), addText, {
      type: 'load',
      design: sampleDesign(),
    });
    expect(design(state)).toEqual(sampleDesign());
    expect(canUndo(state)).toBe(false);
    expect(state.selectedId).toBeNull();
  });

  it('every state on the undo stack is a valid design', async () => {
    const { designSchema } = await import('../model/schema');
    const state = run(createEditorState(createEmptyDesign()), addText, addImage, {
      type: 'update',
      id: 'i1',
      patch: { rotation: 30, width: 10 },
    });
    for (const snapshot of [...state.history.past, state.history.present]) {
      expect(designSchema.safeParse(snapshot).success).toBe(true);
    }
  });

  it('changing the label size is one undo step; typing a size is merged', () => {
    const start = createEditorState(sampleDesign());
    const state = run(
      start,
      { type: 'resizeLabel', size: { widthMm: 100, heightMm: 120 }, merge: true },
      { type: 'resizeLabel', size: { widthMm: 100, heightMm: 140 }, merge: true },
    );
    expect(design(state).labelSize).toEqual({ widthMm: 100, heightMm: 140 });
    expect(design(run(state, { type: 'undo' }))).toEqual(sampleDesign());
  });

  it('ignores invalid label sizes', () => {
    const start = createEditorState(sampleDesign());
    expect(run(start, { type: 'resizeLabel', size: { widthMm: 5, heightMm: 120 } })).toBe(start);
  });
});

describe('templates and bottles', () => {
  const template = (): Design => ({
    ...sampleDesign(),
    templateId: 'classic',
    bottleId: 'bordeaux-750',
    labelSize: { widthMm: 100, heightMm: 100 },
  });

  it('applying a template replaces the label, keeps the chosen bottle and can be undone', () => {
    const start = run(createEditorState(createEmptyDesign()), addText, {
      type: 'setBottle',
      bottleId: 'schlegel-750',
    });
    const applied = run(start, { type: 'applyTemplate', design: template() });
    expect(design(applied)).toEqual({ ...template(), bottleId: 'schlegel-750' });
    expect(applied.selectedId).toBeNull();

    const undone = run(applied, { type: 'undo' });
    expect(design(undone)).toEqual(design(start));
  });

  it('picking a bottle changes only the bottle and can be undone', () => {
    const start = run(createEditorState(createEmptyDesign()), addText);
    const picked = run(start, { type: 'setBottle', bottleId: 'sparkling-750' });
    expect(design(picked)).toEqual({ ...design(start), bottleId: 'sparkling-750' });
    expect(picked.selectedId).toBe('t1');
    expect(design(run(picked, { type: 'undo' })).bottleId).toBe(design(start).bottleId);
  });

  it('picking the bottle that is already chosen adds no undo step', () => {
    const start = createEditorState(createEmptyDesign());
    const same = run(start, { type: 'setBottle', bottleId: design(start).bottleId });
    expect(same).toBe(start);
  });

  it('applying a template keeps the collar label too', () => {
    const start = run(createEditorState(createEmptyDesign()), addText, {
      type: 'switchCollar',
      enabled: true,
    });
    const applied = run(start, { type: 'applyTemplate', design: template() });
    expect(design(applied).collar).toEqual(design(start).collar);
  });

  it('refuses a template that is not a valid design', () => {
    const start = createEditorState(createEmptyDesign());
    const broken = { ...template(), elements: [{ id: '__proto__' }] } as unknown as Design;
    expect(run(start, { type: 'applyTemplate', design: broken })).toBe(start);
  });
});

describe('editorReducer: the collar label', () => {
  const withText = () => run(createEditorState(createEmptyDesign()), addText);

  it("switched on, starts with the label's first text and background, as one undo step", () => {
    const start = withText();
    const on = run(start, { type: 'switchCollar', enabled: true });
    expect(design(on).collar).toEqual({ enabled: true, text: 'Riesling', background: '#ffffff' });
    expect(design(run(on, { type: 'undo' })).collar).toEqual(design(start).collar);
  });

  it('switched off and on again, keeps what the shopper typed', () => {
    const typed = run(
      withText(),
      { type: 'switchCollar', enabled: true },
      { type: 'setCollar', patch: { text: 'Cuvée Anna', background: '#7b1e3a' } },
      { type: 'switchCollar', enabled: false },
    );
    expect(design(typed).collar.enabled).toBe(false);
    const again = run(typed, { type: 'switchCollar', enabled: true });
    expect(design(again).collar).toEqual({
      enabled: true,
      text: 'Cuvée Anna',
      background: '#7b1e3a',
    });
  });

  it('typing the collar text in a row is one undo step', () => {
    const on = run(withText(), { type: 'switchCollar', enabled: true });
    const typed = run(
      on,
      { type: 'setCollar', patch: { text: 'C' }, merge: true },
      { type: 'setCollar', patch: { text: 'Cu' }, merge: true },
      { type: 'setCollar', patch: { text: 'Cuv' }, merge: true },
    );
    expect(design(typed).collar.text).toBe('Cuv');
    expect(design(run(typed, { type: 'undo' })).collar.text).toBe('Riesling');
  });

  it('refuses an invalid collar (too long, or not a colour)', () => {
    const on = run(withText(), { type: 'switchCollar', enabled: true });
    expect(run(on, { type: 'setCollar', patch: { text: 'x'.repeat(500) } })).toBe(on);
    expect(run(on, { type: 'setCollar', patch: { background: 'red' } })).toBe(on);
  });
});

describe('editorReducer: moving a layer (drag-and-drop)', () => {
  it('moves the element and keeps it selected, as one undo step', () => {
    const start = run(createEditorState(createEmptyDesign()), addText, addImage, {
      type: 'select',
      id: 't1',
    });
    expect(ids(start)).toEqual(['t1', 'i1']);
    const moved = run(start, { type: 'moveLayer', id: 't1', index: 1 });
    expect(ids(moved)).toEqual(['i1', 't1']);
    expect(moved.selectedId).toBe('t1');
    expect(ids(run(moved, { type: 'undo' }))).toEqual(['t1', 'i1']);
  });

  it('adds no undo step when nothing moves', () => {
    const start = run(createEditorState(createEmptyDesign()), addText, addImage);
    expect(run(start, { type: 'moveLayer', id: 't1', index: 0 })).toBe(start);
  });
});
