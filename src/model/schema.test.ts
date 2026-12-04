import { describe, expect, it } from 'vitest';
import { LABEL_HEIGHT_MM, LABEL_WIDTH_MM } from '../print/geometry';
import {
  CURRENT_SCHEMA_VERSION,
  DESIGN_FILE_FORMAT,
  createEmptyDesign,
  designSchema,
  type Design,
} from './schema';
import { JPEG_DATA_URL, PNG_DATA_URL, SVG_DATA_URL, sampleDesign } from './testing/fixtures';

function issuesOf(value: unknown): string[] {
  const result = designSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
}

const withElement = (patch: Record<string, unknown>, index = 2): unknown => {
  const design = sampleDesign();
  return {
    ...design,
    elements: design.elements.map((element, i) =>
      i === index ? { ...element, ...patch } : element,
    ),
  };
};

describe('createEmptyDesign', () => {
  it('creates a valid design with the label size from the print geometry', () => {
    const design = createEmptyDesign();
    expect(designSchema.parse(design)).toEqual(design);
    expect(design).toMatchObject({
      format: DESIGN_FILE_FORMAT,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      labelSize: { widthMm: LABEL_WIDTH_MM, heightMm: LABEL_HEIGHT_MM },
      elements: [],
      assets: {},
      collar: { enabled: false, text: '', background: '#ffffff' },
    });
  });
});

describe('designSchema: the collar label', () => {
  const withCollar = (collar: unknown) => ({ ...createEmptyDesign(), collar });

  it('accepts a collar switched on, with a text and a background colour', () => {
    const design = withCollar({ enabled: true, text: 'Weingut Sonnenhang', background: '#1d1a2b' });
    expect(designSchema.safeParse(design).success).toBe(true);
  });

  it.each([
    ['a missing collar', { ...createEmptyDesign(), collar: undefined }],
    [
      'a text over 120 characters',
      withCollar({ enabled: true, text: 'x'.repeat(121), background: '#ffffff' }),
    ],
    [
      'a background that is not #rrggbb',
      withCollar({ enabled: true, text: '', background: 'red' }),
    ],
    ['a see-through background', withCollar({ enabled: true, text: '', background: '#ffffff80' })],
    ['an unknown field', withCollar({ enabled: true, text: '', background: '#ffffff', font: 'x' })],
  ])('rejects %s', (_, design) => {
    expect(designSchema.safeParse(design).success).toBe(false);
  });
});

describe('designSchema', () => {
  it('accepts a design with text, image and shape elements', () => {
    expect(issuesOf(sampleDesign())).toEqual([]);
  });

  it('keeps the element order', () => {
    const parsed = designSchema.parse(sampleDesign());
    expect(parsed.elements.map((element) => element.id)).toEqual(['bg', 'frame', 'title', 'logo']);
  });

  it.each([
    [-0.2, true],
    [0, true],
    [0.35, true],
    [1, true],
    [-0.21, false],
    [1.01, false],
  ])('letter spacing %s em: accepted %s', (letterSpacingEm, ok) => {
    const design = sampleDesign();
    const elements = design.elements.map((element) =>
      element.type === 'text'
        ? { ...element, style: { ...element.style, letterSpacingEm } }
        : element,
    );
    expect(designSchema.safeParse({ ...design, elements }).success).toBe(ok);
  });

  it.each([
    [-360, true],
    [0, true],
    [135, true],
    [360, true],
    [-361, false],
    [360.5, false],
  ])('curve %s°: accepted %s', (curveDeg, ok) => {
    const design = sampleDesign();
    const elements = design.elements.map((element) =>
      element.type === 'text' ? { ...element, style: { ...element.style, curveDeg } } : element,
    );
    expect(designSchema.safeParse({ ...design, elements }).success).toBe(ok);
  });

  it('keeps HTML-like text unchanged as plain data', () => {
    const parsed = designSchema.parse(sampleDesign());
    const title = parsed.elements.find((element) => element.id === 'title');
    expect(title?.type === 'text' && title.text).toContain('<script>alert(1)</script>');
  });

  it('missing fields: reports the path of each missing field', () => {
    const noTemplate: Partial<Design> = sampleDesign();
    delete noTemplate.templateId;
    expect(issuesOf(noTemplate)).toEqual(['templateId']);

    const design = sampleDesign();
    const noWidth: Record<string, unknown> = { ...design.elements[0] };
    delete noWidth.width;
    expect(issuesOf({ ...design, elements: [noWidth, ...design.elements.slice(1)] })).toEqual([
      'elements.0.width',
    ]);
  });

  it('rejects unknown element types and unknown fields', () => {
    expect(issuesOf(withElement({ type: 'video' }))).toContain('elements.2.type');
    expect(issuesOf({ ...sampleDesign(), extra: true })).toEqual(['']);
    expect(issuesOf(withElement({ onclick: 'x' }))).toEqual(['elements.2']);
  });

  it('rejects invalid numbers', () => {
    expect(issuesOf(withElement({ width: 0 }))).toEqual(['elements.2.width']);
    expect(issuesOf(withElement({ height: -1 }))).toEqual(['elements.2.height']);
    expect(issuesOf(withElement({ x: Number.NaN }))).toEqual(['elements.2.x']);
    expect(issuesOf(withElement({ y: 1e9 }))).toEqual(['elements.2.y']);
    expect(issuesOf(withElement({ rotation: 360 }))).toEqual(['elements.2.rotation']);
    expect(issuesOf(withElement({ opacity: 1.5 }))).toEqual(['elements.2.opacity']);
  });

  it('rejects invalid colours', () => {
    const design = sampleDesign();
    const title = design.elements[2];
    if (title?.type !== 'text') throw new Error('fixture changed');
    expect(issuesOf(withElement({ style: { ...title.style, color: 'red' } }))).toEqual([
      'elements.2.style.color',
    ]);
  });

  it('rejects duplicate element ids', () => {
    expect(issuesOf(withElement({ id: 'bg' }))).toEqual(['elements.2.id']);
  });

  it('rejects image elements that reference a missing asset', () => {
    expect(issuesOf(withElement({ assetId: 'nope' }, 0))).toEqual(['elements.0.assetId']);
  });

  it('accepts PNG and JPEG data URLs whose content matches the declared type', () => {
    expect(
      issuesOf({ ...sampleDesign(), assets: { 'img-1': { dataUrl: JPEG_DATA_URL } } }),
    ).toEqual([]);
  });

  it('rejects SVG, other URLs and data URLs whose content does not match', () => {
    const asset = (dataUrl: string) =>
      issuesOf({ ...sampleDesign(), assets: { 'img-1': { dataUrl } } });
    expect(asset(SVG_DATA_URL)).toEqual(['assets.img-1.dataUrl']);
    expect(asset('https://example.com/a.png')).toEqual(['assets.img-1.dataUrl']);
    expect(asset(PNG_DATA_URL.replace('image/png', 'image/jpeg'))).toEqual([
      'assets.img-1.dataUrl',
    ]);
    expect(asset('data:image/png;base64,not base64!')).toEqual(['assets.img-1.dataUrl']);
  });

  it('rejects asset ids that could pollute object prototypes', () => {
    const json = `{"__proto__": {"dataUrl": "${PNG_DATA_URL}"}}`;
    const assets: unknown = JSON.parse(json);
    expect(issuesOf({ ...sampleDesign(), assets })).not.toEqual([]);
  });

  it('rejects template and bottle ids that are not simple slugs', () => {
    expect(issuesOf({ ...sampleDesign(), templateId: '<b>x</b>' })).toEqual(['templateId']);
    expect(issuesOf({ ...sampleDesign(), bottleId: '' })).toEqual(['bottleId']);
  });

  it('accepts label sizes from 30 to 300 mm only', () => {
    const size = (widthMm: number, heightMm: number) =>
      issuesOf({ ...sampleDesign(), labelSize: { widthMm, heightMm } });
    expect(size(100, 140)).toEqual([]);
    expect(size(29, 140)).toEqual(['labelSize.widthMm']);
    expect(size(100, 301)).toEqual(['labelSize.heightMm']);
  });
});

describe('graphic elements (from the built-in library)', () => {
  const graphic = (patch: Record<string, unknown> = {}) => ({
    id: 'g1',
    type: 'graphic',
    x: 10,
    y: 10,
    width: 30,
    height: 20,
    rotation: 0,
    opacity: 1,
    graphicId: 'grapes',
    style: { color: '#6b1d2f', fit: 'contain' },
    ...patch,
  });
  const withGraphic = (element: unknown) => ({ ...sampleDesign(), elements: [element] });

  it('accepts a graphic by its library id, with a colour or its own colours', () => {
    expect(designSchema.safeParse(withGraphic(graphic())).success).toBe(true);
    const own = graphic({ style: { color: null, fit: 'stretch' } });
    expect(designSchema.safeParse(withGraphic(own)).success).toBe(true);
  });

  it.each([
    ['an id that is not a simple name', graphic({ graphicId: '../x.svg' })],
    ['SVG content instead of an id', graphic({ svg: '<svg/>' })],
    ['an unknown fit', graphic({ style: { color: null, fit: 'cover' } })],
    ['a colour that is not #rrggbb', graphic({ style: { color: 'red', fit: 'contain' } })],
  ])('rejects %s', (_, element) => {
    expect(designSchema.safeParse(withGraphic(element)).success).toBe(false);
  });
});
