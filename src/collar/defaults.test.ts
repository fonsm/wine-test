import { describe, expect, it } from 'vitest';
import { DEFAULT_FONT_FAMILY } from '../fonts/fonts';
import { createEmptyDesign, type Design, type TextElement } from '../model/schema';
import { templateDesign } from '../templates/catalog';
import { collarDefaults, collarTextStyle, contrastRatio, labelBackground } from './defaults';

function text(overrides: Partial<TextElement['style']> & { text?: string } = {}): TextElement {
  const { text: content = 'Weingut Sonnenhang', ...style } = overrides;
  return {
    id: `t-${content}`,
    type: 'text',
    x: 10,
    y: 10,
    width: 70,
    height: 12,
    rotation: 0,
    opacity: 1,
    text: content,
    style: {
      fontFamily: 'Playfair Display',
      fontSizePt: 14,
      fontWeight: 'bold',
      fontStyle: 'italic',
      color: '#1d1a2b',
      align: 'center',
      lineHeight: 1.2,
      letterSpacingEm: 0,
      curveDeg: 0,
      ...style,
    },
  };
}

const withElements = (elements: Design['elements']): Design => ({
  ...createEmptyDesign(),
  elements,
});

describe('labelBackground (the colour the collar starts with)', () => {
  it("is the fill of the rectangle at the back that covers the whole label (the templates')", () => {
    expect(labelBackground(templateDesign('elegant'))).toBe('#1d1a2b');
    expect(labelBackground(templateDesign('modern'))).toBe('#f4efe6');
  });

  it('is white paper without such a rectangle', () => {
    expect(labelBackground(templateDesign('classic'))).toBe('#ffffff');
    expect(labelBackground(createEmptyDesign())).toBe('#ffffff');
  });
});

describe('collarDefaults (filled in when the shopper switches the collar on)', () => {
  it("takes the label's first text (its first line) and the label's background", () => {
    const design = {
      ...templateDesign('elegant'),
      elements: [...templateDesign('elegant').elements, text({ text: 'later text' })],
    };
    expect(collarDefaults(design)).toEqual({
      enabled: true,
      text: 'Grauburgunder',
      background: '#1d1a2b',
    });
    expect(collarDefaults(withElements([text({ text: '  Erste Zeile \nZweite' })])).text).toBe(
      'Erste Zeile',
    );
  });

  it('is empty without any text on the label', () => {
    expect(collarDefaults(createEmptyDesign())).toEqual({
      enabled: true,
      text: '',
      background: '#ffffff',
    });
  });

  it('shortens a very long first text to fit the collar field', () => {
    expect(collarDefaults(withElements([text({ text: 'x'.repeat(300) })])).text).toHaveLength(120);
  });
});

describe('collarTextStyle (font and colour of the collar text)', () => {
  it("uses the font of the label's first text", () => {
    const style = collarTextStyle(withElements([text()]), '#ffffff');
    expect(style).toMatchObject({
      fontFamily: 'Playfair Display',
      fontWeight: 'bold',
      fontStyle: 'italic',
    });
  });

  it("keeps the label's text colour when it is readable on the collar's background", () => {
    expect(collarTextStyle(withElements([text()]), '#f4efe6').color).toBe('#1d1a2b');
  });

  it('switches to black or white when it would not be readable', () => {
    const dark = collarTextStyle(withElements([text()]), '#101010').color;
    expect(dark).toBe('#ffffff');
    const light = collarTextStyle(withElements([text({ color: '#fafafa' })]), '#f7f7f7').color;
    expect(light).toBe('#000000');
    for (const background of ['#101010', '#f7f7f7', '#7b1e3a', '#f7c850']) {
      const { color } = collarTextStyle(withElements([text()]), background);
      expect(contrastRatio(color, background), background).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('uses the default font, readable, without any text on the label', () => {
    expect(collarTextStyle(createEmptyDesign(), '#ffffff')).toMatchObject({
      fontFamily: DEFAULT_FONT_FAMILY,
      color: '#000000',
    });
  });
});
