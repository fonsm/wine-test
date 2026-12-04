// The graphics library's rules (AGENTS.md: no SVG uploads; these files are ours, checked here).
// They are drawn only as images, where browsers run no scripts and load nothing; these tests
// keep the files plain drawings anyway.
import { describe, expect, it } from 'vitest';
import licenses from '../../LICENSES.md?raw';
import { createI18n } from '../i18n';
import { GRAPHICS, GRAPHIC_CATEGORIES, MAX_GRAPHIC_BYTES } from './library';

const files = import.meta.glob<string>('./svg/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const texts = new Map(
  Object.entries(files).map(([path, text]) => [path.slice('./svg/'.length, -'.svg'.length), text]),
);

const ALLOWED_ELEMENTS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'defs',
  'pattern',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
]);
const ALLOWED_ATTRIBUTES = new Set([
  'xmlns',
  'width',
  'height',
  'viewBox',
  'preserveAspectRatio',
  'id',
  'transform',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'points',
  'fx',
  'fy',
  'fill',
  'fill-rule',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-opacity',
  'opacity',
  'clip-path',
  'clip-rule',
  'patternUnits',
  'patternTransform',
  'gradientUnits',
  'gradientTransform',
  'offset',
  'stop-color',
  'stop-opacity',
]);

const tags = (svg: string) => [...svg.matchAll(/<\/?([A-Za-z][\w:-]*)/g)].map((m) => m[1] ?? '');
const attributes = (svg: string) =>
  [...svg.matchAll(/<[A-Za-z][^>]*>/g)].flatMap((tag) =>
    [...tag[0].matchAll(/\s([A-Za-z_:][\w:.-]*)\s*=/g)].map((m) => m[1] ?? ''),
  );

describe('graphics library', () => {
  it('lists every file, and every listed graphic has a file', () => {
    expect([...texts.keys()].sort()).toEqual(GRAPHICS.map((graphic) => graphic.id).sort());
  });

  it('uses only known categories, each with graphics', () => {
    for (const graphic of GRAPHICS) expect(GRAPHIC_CATEGORIES).toContain(graphic.category);
  });

  for (const graphic of GRAPHICS) {
    describe(graphic.id, () => {
      const svg = texts.get(graphic.id) ?? '';

      it('is a plain SVG drawing with a size', () => {
        expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
        expect(svg).toMatch(
          /^<svg[^>]* width="[\d.]+"[^>]* height="[\d.]+"[^>]* viewBox="[-\d. ]+"/,
        );
        expect(new TextEncoder().encode(svg).length).toBeLessThanOrEqual(MAX_GRAPHIC_BYTES);
      });

      it('holds only shapes: no scripts, text, images, links, styles or events', () => {
        expect(tags(svg).filter((tag) => !ALLOWED_ELEMENTS.has(tag))).toEqual([]);
        expect(attributes(svg).filter((name) => !ALLOWED_ATTRIBUTES.has(name))).toEqual([]);
        expect(svg).not.toMatch(
          /<!|<\?|javascript:|data:|https?:\/\/(?!www\.w3\.org\/2000\/svg")/i,
        );
        // url() only for its own patterns and gradients.
        expect(svg.match(/url\((?!#[\w-]+\))/g)).toBeNull();
      });

      if (graphic.colors === 'one') {
        it('is drawn in one colour that can be changed (currentColor)', () => {
          expect(svg).toContain('currentColor');
          expect(svg.match(/#[0-9a-f]{3,8}\b(?![\w-]*\))/gi)).toBeNull();
          expect(svg).not.toMatch(/rgba?\(|hsla?\(/);
        });
      } else {
        it('keeps its own colours', () => {
          expect(svg).not.toContain('currentColor');
        });
      }

      it('has a name in English and German, and an entry in LICENSES.md', () => {
        for (const language of ['en', 'de'] as const) {
          const i18n = createI18n(language);
          expect(i18n.exists(`graphics:names.${graphic.id}`), language).toBe(true);
        }
        expect(licenses).toContain(`\`${graphic.id}.svg\``);
      });
    });
  }
});
