import { describe, expect, it } from 'vitest';
import { PNG_DATA_URL, sampleDesign } from '../model/testing/fixtures';
import type { DesignElement } from '../model/schema';
import { layerSwatch } from './layerSwatch';

const design = sampleDesign();
const byType = (type: DesignElement['type']) => {
  const element = design.elements.find((candidate) => candidate.type === type);
  if (!element) throw new Error(`no ${type}`);
  return element;
};

describe('layerSwatch (the coloured indicator of a layer)', () => {
  it("is a text's colour", () => {
    const text = byType('text');
    if (text.type !== 'text') throw new Error('not text');
    expect(layerSwatch(text, design)).toEqual({
      kind: 'color',
      color: text.style.color.slice(0, 7),
    });
  });

  it("is a shape's fill, or its outline without a fill", () => {
    const shape = byType('shape');
    if (shape.type !== 'shape') throw new Error('not a shape');
    const filled = { ...shape, style: { ...shape.style, fill: '#7b1e3a', stroke: '#000000' } };
    expect(layerSwatch(filled, design)).toEqual({ kind: 'color', color: '#7b1e3a' });
    const outlined = { ...shape, style: { ...shape.style, fill: null, stroke: '#1f3a24' } };
    expect(layerSwatch(outlined, design)).toEqual({ kind: 'outline', color: '#1f3a24' });
    const none = { ...shape, style: { ...shape.style, fill: null, stroke: null } };
    expect(layerSwatch(none, design)).toEqual({ kind: 'outline', color: '#8a8178' });
  });

  it("is a small picture of an image's photo", () => {
    const image = byType('image');
    if (image.type !== 'image') throw new Error('not an image');
    expect(layerSwatch({ ...image, assetId: 'img-1' }, design)).toEqual({
      kind: 'image',
      src: PNG_DATA_URL,
    });
  });
});
