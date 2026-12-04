import { afterEach, describe, expect, it } from 'vitest';
import licenses from '../../LICENSES.md?raw';
import { DEFAULT_FONT_FAMILY, FONTS, cssFontFamily, setFontNamePrefix } from './fonts';
import fontsCss from './fonts.css?raw';

/** Every file in the fonts folder (only the names are used). */
const fontFiles = import.meta.glob('../assets/fonts/*', { query: '?url', import: 'default' });

describe('fonts', () => {
  it('offers the bundled fonts, grouped as serif, sans-serif and script', () => {
    const names = (fallback: string) =>
      FONTS.filter((font) => font.fallback === fallback).map((font) => font.family);
    expect(names('serif')).toEqual([
      'Playfair Display',
      'EB Garamond',
      'Cormorant Garamond',
      'Cinzel',
      'Bodoni Moda',
      'Fraunces',
    ]);
    expect(names('sans-serif')).toEqual(['Inter', 'Montserrat', 'Jost', 'Bebas Neue']);
    expect(names('cursive')).toEqual(['Great Vibes', 'Pinyon Script', 'Pacifico', 'Caveat']);
    expect(FONTS).toHaveLength(14);
    expect(FONTS.map((font) => font.family)).toContain(DEFAULT_FONT_FAMILY);
  });

  it('has a licence entry and licence text for every font file (AGENTS.md)', () => {
    const files = Object.keys(fontFiles).map((path) => path.slice(path.lastIndexOf('/') + 1));
    for (const file of files.filter((name) => /\.(ttf|woff2)$/.test(name))) {
      expect(licenses, file).toContain(`\`${file}\``);
    }
    for (const font of FONTS) {
      expect(files, font.family).toContain(`OFL-${font.family.replaceAll(' ', '')}.txt`);
      expect(licenses, font.family).toMatch(new RegExp(`^\\| ${font.family} +\\|`, 'm'));
    }
  });

  it('ships every font as small WOFF2, except Playfair Display (Reserved Font Name: unchanged)', () => {
    const files = [...fontsCss.matchAll(/url\('[^']*\/([^'/]+)'\)/g)].map((match) => match[1]);
    expect(files.filter((file) => file?.endsWith('.ttf'))).toEqual([
      'PlayfairDisplay-Variable.ttf',
      'PlayfairDisplay-Italic-Variable.ttf',
    ]);
  });

  it('every font has a regular face in fonts.css, served from the app', () => {
    for (const font of FONTS) {
      expect(fontsCss, font.family).toContain(`font-family: '${font.family}';`);
    }
    expect(fontsCss).not.toMatch(/url\(['"]?(https?:)?\/\//);
  });

  it('builds a quoted CSS font family with a generic fallback', () => {
    expect(cssFontFamily('Playfair Display')).toBe('"Playfair Display", serif');
    expect(cssFontFamily('Inter')).toBe('"Inter", sans-serif');
    expect(cssFontFamily('Great Vibes')).toBe('"Great Vibes", cursive');
  });

  it('passes generic families through and quotes unknown ones safely', () => {
    expect(cssFontFamily('serif')).toBe('serif');
    expect(cssFontFamily('My "Font"; x')).toBe('"My Font x", sans-serif');
  });

  describe('embedded in a shop page: own font names', () => {
    afterEach(() => {
      setFontNamePrefix(null);
    });

    it('uses the names the app registered, so a theme font with the same name is never used', () => {
      setFontNamePrefix('WLD ');
      expect(cssFontFamily('Playfair Display')).toBe('"WLD Playfair Display", serif');
      expect(cssFontFamily('Great Vibes')).toBe('"WLD Great Vibes", cursive');
    });

    it("never names an unknown font (it could be one of the theme's, loaded from elsewhere)", () => {
      setFontNamePrefix('WLD ');
      expect(cssFontFamily('Theme Sans')).toBe('sans-serif');
      expect(cssFontFamily('serif')).toBe('serif');
    });
  });
});
