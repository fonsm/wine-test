import { describe, expect, it } from 'vitest';
import { COLLAR_TEXT_HEIGHT_SHARE, COLLAR_TEXT_WIDTH_SHARE, collarFontSizeMm } from './render';

// A fake font: every character is 0.6 em wide.
const measure = (text: string, fontSizeMm: number) => text.length * 0.6 * fontSizeMm;

describe('collarFontSizeMm (how big the collar text is)', () => {
  it("fills the band's height for a short text", () => {
    expect(collarFontSizeMm('Anna', 20, 120, measure)).toBeCloseTo(
      20 * COLLAR_TEXT_HEIGHT_SHARE,
      6,
    );
  });

  it('gets smaller for a long text, so it stays on the front of the bottle', () => {
    const text = 'Weingut Sonnenhang · Grauburgunder';
    const size = collarFontSizeMm(text, 20, 120, measure);
    expect(size).toBeLessThan(20 * COLLAR_TEXT_HEIGHT_SHARE);
    expect(measure(text, size)).toBeCloseTo(120 * COLLAR_TEXT_WIDTH_SHARE, 6);
  });

  it('is 0 for an empty text', () => {
    expect(collarFontSizeMm('  ', 20, 120, measure)).toBe(0);
  });
});
