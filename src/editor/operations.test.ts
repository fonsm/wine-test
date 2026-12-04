import { describe, expect, it } from 'vitest';
import { createEmptyDesign, designSchema, type Design, type DesignElement } from '../model/schema';
import { JPEG_DATA_URL, PNG_DATA_URL, sampleDesign } from '../model/testing/fixtures';
import {
  MIN_ELEMENT_SIZE_MM,
  NEW_IMAGE_MAX_FRACTION,
  addGraphicElement,
  addImageElement,
  makeBackground,
  addTextElement,
  deleteElement,
  normalizeRotation,
  moveElementTo,
  reorderElement,
  resizeLabel,
  updateElement,
} from './operations';

const ids = (design: Design) => design.elements.map((element) => element.id);
const byId = (design: Design, id: string): DesignElement => {
  const element = design.elements.find((candidate) => candidate.id === id);
  if (!element) throw new Error(`no element ${id}`);
  return element;
};
const valid = (design: Design) => {
  expect(designSchema.safeParse(design).success).toBe(true);
};

describe('addTextElement', () => {
  it('adds a centred text element on top', () => {
    const design = addTextElement(createEmptyDesign(), {
      id: 't1',
      text: 'Riesling',
      fontFamily: 'Inter',
    });
    valid(design);
    const text = byId(design, 't1');
    expect(text).toMatchObject({ type: 'text', text: 'Riesling', rotation: 0, opacity: 1 });
    expect(text.type === 'text' && text.style.fontFamily).toBe('Inter');
    expect(text.x + text.width / 2).toBeCloseTo(design.labelSize.widthMm / 2);
  });

  it('places further text elements so they do not cover each other exactly', () => {
    let design = addTextElement(createEmptyDesign(), { id: 'a', text: 'A', fontFamily: 'Inter' });
    design = addTextElement(design, { id: 'b', text: 'B', fontFamily: 'Inter' });
    expect(byId(design, 'b').y).not.toBe(byId(design, 'a').y);
    expect(ids(design)).toEqual(['a', 'b']);
  });
});

describe('addImageElement', () => {
  it('adds the image as an asset and fits it into the label, keeping its aspect ratio', () => {
    const design = addImageElement(createEmptyDesign(), {
      elementId: 'i1',
      assetId: 'a1',
      dataUrl: PNG_DATA_URL,
      widthPx: 2000,
      heightPx: 1000,
    });
    valid(design);
    const image = byId(design, 'i1');
    expect(design.assets).toEqual({ a1: { dataUrl: PNG_DATA_URL } });
    expect(image).toMatchObject({ type: 'image', assetId: 'a1' });
    expect(image.width / image.height).toBeCloseTo(2);
    expect(image.width).toBeCloseTo(design.labelSize.widthMm * NEW_IMAGE_MAX_FRACTION);
    expect(image.x + image.width / 2).toBeCloseTo(design.labelSize.widthMm / 2);
    expect(image.y + image.height / 2).toBeCloseTo(design.labelSize.heightMm / 2);
  });

  it('stores an image used twice only once', () => {
    const add = (design: Design, elementId: string, assetId: string) =>
      addImageElement(design, {
        elementId,
        assetId,
        dataUrl: PNG_DATA_URL,
        widthPx: 10,
        heightPx: 10,
      });
    const design = add(add(createEmptyDesign(), 'i1', 'a1'), 'i2', 'a2');
    expect(Object.keys(design.assets)).toEqual(['a1']);
    expect(byId(design, 'i2')).toMatchObject({ assetId: 'a1' });
  });
});

describe('updateElement', () => {
  it('changes position, size, rotation and text style', () => {
    const design = updateElement(sampleDesign(), 'title', {
      x: 1,
      y: 2,
      width: 30,
      height: 10,
      rotation: 45,
      text: 'Spätburgunder',
      style: { fontSizePt: 24, color: '#336699', align: 'left' },
    });
    valid(design);
    expect(byId(design, 'title')).toMatchObject({
      x: 1,
      y: 2,
      width: 30,
      height: 10,
      rotation: 45,
      text: 'Spätburgunder',
      style: { fontSizePt: 24, color: '#336699', align: 'left', fontFamily: 'serif' },
    });
  });

  it('does not change other elements and keeps the original design untouched', () => {
    const original = sampleDesign();
    const design = updateElement(original, 'title', { x: 5 });
    expect(byId(design, 'frame')).toBe(byId(original, 'frame'));
    expect(byId(original, 'title').x).toBe(10.25);
  });

  it('normalises rotation and rounds lengths to 0.01 mm', () => {
    const design = updateElement(sampleDesign(), 'title', { rotation: -90, x: 1.23456 });
    expect(byId(design, 'title')).toMatchObject({ rotation: 270, x: 1.23 });
  });

  it('keeps elements at least the minimum size', () => {
    const design = updateElement(sampleDesign(), 'title', { width: 0, height: -5 });
    expect(byId(design, 'title')).toMatchObject({
      width: MIN_ELEMENT_SIZE_MM,
      height: MIN_ELEMENT_SIZE_MM,
    });
  });

  it('returns the same design for unknown ids and invalid values', () => {
    const design = sampleDesign();
    expect(updateElement(design, 'nope', { x: 1 })).toBe(design);
    expect(updateElement(design, 'title', { style: { color: 'red' } })).toBe(design);
    expect(updateElement(design, 'title', { style: { fontSizePt: 0 } })).toBe(design);
    expect(updateElement(design, 'title', { x: Number.NaN })).toBe(design);
  });

  it('ignores text fields on non-text elements', () => {
    const design = updateElement(sampleDesign(), 'bg', { text: 'x', style: { fontSizePt: 99 } });
    expect(byId(design, 'bg')).toEqual(byId(sampleDesign(), 'bg'));
  });
});

describe('deleteElement', () => {
  it('removes the element', () => {
    expect(ids(deleteElement(sampleDesign(), 'frame'))).toEqual(['bg', 'title', 'logo']);
  });

  it('removes an image asset only when no element uses it any more', () => {
    const once = deleteElement(sampleDesign(), 'bg');
    expect(Object.keys(once.assets)).toContain('img-1');
    const twice = deleteElement(once, 'logo');
    expect(Object.keys(twice.assets)).not.toContain('img-1');
    valid(twice);
  });

  it('keeps unrelated assets', () => {
    const design = {
      ...sampleDesign(),
      assets: { ...sampleDesign().assets, extra: { dataUrl: JPEG_DATA_URL } },
    };
    expect(Object.keys(deleteElement(design, 'frame').assets)).toContain('extra');
  });
});

describe('moveElementTo (drag-and-drop in the layers panel; index 0 = back)', () => {
  it('moves an element to any position, the others keep their order', () => {
    const start = ids(sampleDesign());
    const last = start.length - 1;
    const first = start[0] ?? '';
    const moved = ids(moveElementTo(sampleDesign(), first, last));
    expect(moved).toEqual([...start.slice(1), first]);
    const back = ids(moveElementTo(sampleDesign(), start[last] ?? '', 0));
    expect(back).toEqual([start[last], ...start.slice(0, last)]);
  });

  it('keeps the design unchanged for the same place, an unknown id or a place outside', () => {
    const design = sampleDesign();
    const first = design.elements[0]?.id ?? '';
    expect(moveElementTo(design, first, 0)).toBe(design);
    expect(moveElementTo(design, 'nope', 1)).toBe(design);
    expect(moveElementTo(design, first, -1)).toBe(design);
    expect(moveElementTo(design, first, design.elements.length)).toBe(design);
  });
});

describe('reorderElement (layer order, first = back)', () => {
  it('moves forward and backward by one', () => {
    expect(ids(reorderElement(sampleDesign(), 'frame', 'forward'))).toEqual([
      'bg',
      'title',
      'frame',
      'logo',
    ]);
    expect(ids(reorderElement(sampleDesign(), 'frame', 'backward'))).toEqual([
      'frame',
      'bg',
      'title',
      'logo',
    ]);
  });

  it('moves to the front and to the back', () => {
    expect(ids(reorderElement(sampleDesign(), 'bg', 'front'))).toEqual([
      'frame',
      'title',
      'logo',
      'bg',
    ]);
    expect(ids(reorderElement(sampleDesign(), 'logo', 'back'))).toEqual([
      'logo',
      'bg',
      'frame',
      'title',
    ]);
  });

  it('returns the same design when nothing moves', () => {
    const design = sampleDesign();
    expect(reorderElement(design, 'logo', 'forward')).toBe(design);
    expect(reorderElement(design, 'bg', 'back')).toBe(design);
    expect(reorderElement(design, 'nope', 'front')).toBe(design);
  });
});

describe('normalizeRotation', () => {
  it('maps any angle into 0 to under 360', () => {
    expect(normalizeRotation(0)).toBe(0);
    expect(normalizeRotation(360)).toBe(0);
    expect(normalizeRotation(-45)).toBe(315);
    expect(normalizeRotation(725)).toBe(5);
    expect(normalizeRotation(359.999)).toBe(0);
  });
});

describe('resizeLabel', () => {
  it('changes the label size and keeps elements centred', () => {
    const original = sampleDesign(); // 90 × 120 mm
    const design = resizeLabel(original, { widthMm: 100, heightMm: 140 });
    valid(design);
    expect(design.labelSize).toEqual({ widthMm: 100, heightMm: 140 });
    for (const element of design.elements) {
      const before = byId(original, element.id);
      expect(element.x).toBeCloseTo(before.x + 5);
      expect(element.y).toBeCloseTo(before.y + 10);
      expect(element.width).toBe(before.width);
      expect(element.rotation).toBe(before.rotation);
    }
  });

  it('keeps elements when the label gets smaller, even if they stick out', () => {
    const design = resizeLabel(sampleDesign(), { widthMm: 30, heightMm: 30 });
    valid(design);
    expect(ids(design)).toEqual(ids(sampleDesign()));
    expect(byId(design, 'bg')).toMatchObject({ x: -33, y: -48, width: 96 });
  });

  it('rounds to 0.01 mm', () => {
    const design = resizeLabel(sampleDesign(), { widthMm: 90.333, heightMm: 120 });
    expect(design.labelSize.widthMm).toBe(90.33);
  });

  it('returns the same design for the same or an invalid size', () => {
    const design = sampleDesign();
    expect(resizeLabel(design, { widthMm: 90, heightMm: 120 })).toBe(design);
    expect(resizeLabel(design, { widthMm: 10, heightMm: 120 })).toBe(design);
    expect(resizeLabel(design, { widthMm: 90, heightMm: Number.NaN })).toBe(design);
  });
});

describe('addGraphicElement (from the graphics library)', () => {
  const object = {
    id: 'grapes',
    category: 'nature',
    colors: 'one',
    placement: 'object',
    defaultColor: '#6b1d2f',
  } as const;
  const frame = {
    id: 'frame-classic',
    category: 'frames',
    colors: 'one',
    placement: 'frame',
    defaultColor: '#8a6d3b',
  } as const;
  const background = {
    id: 'background-pinstripe',
    category: 'backgrounds',
    colors: 'one',
    placement: 'background',
    defaultColor: '#e6dccb',
  } as const;
  const emoji = {
    id: 'twemoji-monkey',
    category: 'nature',
    colors: 'multi',
    placement: 'object',
  } as const;
  // An empty label with one shape on it.
  const label = () => ({
    ...createEmptyDesign(),
    elements: sampleDesign()
      .elements.filter((element) => element.type === 'shape')
      .slice(0, 1),
  });

  it('puts an object in the middle, 40 % of the label wide, keeping its proportions', () => {
    const design = addGraphicElement(label(), { elementId: 'g', graphic: object, aspect: 0.8 });
    valid(design);
    expect(byId(design, 'g')).toMatchObject({
      type: 'graphic',
      graphicId: 'grapes',
      width: 36,
      height: 45,
      x: 27,
      y: 37.5,
      style: { color: '#6b1d2f', fit: 'contain' },
    });
    expect(ids(design).at(-1)).toBe('g');
  });

  it('puts it where it was dropped, inside the label', () => {
    const design = addGraphicElement(label(), {
      elementId: 'g',
      graphic: object,
      aspect: 1,
      at: { x: 20, y: 30 },
    });
    expect(byId(design, 'g')).toMatchObject({ x: 2, y: 12, width: 36, height: 36 });
    const corner = addGraphicElement(label(), {
      elementId: 'g',
      graphic: object,
      aspect: 1,
      at: { x: 0, y: 200 },
    });
    expect(byId(corner, 'g')).toMatchObject({ x: 0, y: 84 });
  });

  it('keeps a tall object inside the label', () => {
    const design = addGraphicElement(label(), { elementId: 'g', graphic: object, aspect: 0.2 });
    expect(byId(design, 'g').height).toBeCloseTo(96);
    expect(byId(design, 'g').width).toBeCloseTo(19.2);
  });

  it('fits a frame inside the safe margin, stretched to the label', () => {
    const design = addGraphicElement(label(), { elementId: 'g', graphic: frame, aspect: 0.7 });
    expect(byId(design, 'g')).toMatchObject({
      x: 3,
      y: 3,
      width: 84,
      height: 114,
      style: { fit: 'stretch' },
    });
  });

  it('lays a background over the whole label with bleed, behind everything', () => {
    const design = addGraphicElement(label(), {
      elementId: 'g',
      graphic: background,
      aspect: 0.76,
    });
    expect(byId(design, 'g')).toMatchObject({
      x: -3,
      y: -3,
      width: 96,
      height: 126,
      style: { fit: 'stretch' },
    });
    expect(ids(design)[0]).toBe('g');
  });

  it('keeps the own colours of a multi-colour graphic', () => {
    const design = addGraphicElement(label(), { elementId: 'g', graphic: emoji, aspect: 1 });
    expect(byId(design, 'g')).toMatchObject({ style: { color: null, fit: 'contain' } });
  });
});

describe('makeBackground ("Use as background")', () => {
  it('stretches an element over the label with bleed, straight, and sends it to the back', () => {
    const design = makeBackground(sampleDesign(), 'logo');
    valid(design);
    expect(ids(design)[0]).toBe('logo');
    expect(byId(design, 'logo')).toMatchObject({
      x: -3,
      y: -3,
      width: 96,
      height: 126,
      rotation: 0,
    });
  });
});
