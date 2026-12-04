// The safety check for the shop's own graphics (AGENTS.md, "Shop graphics"): run in the admin
// page before uploading, and in the shop each time a file is loaded.
import { describe, expect, it } from 'vitest';
import { MAX_SHOP_GRAPHIC_BYTES, checkSvg, toOneColour } from './check';

const SVG = 'xmlns="http://www.w3.org/2000/svg"';
const plain = `<svg ${SVG} width="10" height="5" viewBox="0 0 10 5"><path d="M0 0H10" stroke="#000"/></svg>`;

describe('checkSvg', () => {
  it('accepts a plain drawing as it is', () => {
    expect(checkSvg(plain)).toEqual({ ok: true, svg: plain });
  });

  it('accepts what design programs write: XML header, comments, title, ids and classes', () => {
    const exported = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: Adobe Illustrator 28.0 -->
<svg ${SVG} xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" id="Layer_1" x="0px" y="0px" width="10" height="5" viewBox="0 0 10 5" xml:space="preserve">
<title>Divider</title><desc>A line</desc>
<g id="lines" data-name="lines" class="st0"><polygon points="0,0 10,0 10,1"/></g>
</svg>`;
    const result = checkSvg(exported);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.svg.startsWith('<svg')).toBe(true);
      expect(result.svg).not.toMatch(/<\?xml|<!--/);
    }
  });

  it('accepts a file as Shopify serves it after the upload (written out again by Shopify)', () => {
    const served =
      '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="6" viewBox="0 0 60 6">\n<path d="M0 3H25.2M34.8 3H60" stroke="currentColor" stroke-width="0.4" stroke-linecap="round"></path>\n<path d="M30 0.6L32.4 3L30 5.4L27.6 3Z" fill="currentColor"></path>\n<circle cx="26.4" cy="3" r="0.55" fill="currentColor"></circle>\n<circle cx="33.6" cy="3" r="0.55" fill="currentColor"></circle>\n</svg>';
    expect(checkSvg(served)).toEqual({ ok: true, svg: served });
  });

  it('gives a drawing without a size the size of its viewBox (so browsers draw it right)', () => {
    const result = checkSvg(`<svg ${SVG} viewBox="0 0 40 20"><circle r="5"/></svg>`);
    expect(result.ok && result.svg).toMatch(/^<svg [^>]*width="40" height="20"/);
  });

  it.each([
    ['a script', `<svg ${SVG} viewBox="0 0 1 1"><script>alert(1)</script></svg>`, 'script'],
    ['an event attribute', `<svg ${SVG} viewBox="0 0 1 1" onload="alert(1)"/>`, 'onload'],
    [
      'a link',
      `<svg ${SVG} viewBox="0 0 1 1"><a href="https://x.example"><path d="M0 0"/></a></svg>`,
      'a',
    ],
    ['an embedded image', `<svg ${SVG} viewBox="0 0 1 1"><image href="x.png"/></svg>`, 'image'],
    ['text (fonts would load)', `<svg ${SVG} viewBox="0 0 1 1"><text>Hi</text></svg>`, 'text'],
    [
      'a style sheet',
      `<svg ${SVG} viewBox="0 0 1 1"><style>path{fill:url(https://x.example/a)}</style></svg>`,
      'style',
    ],
    [
      'a style attribute',
      `<svg ${SVG} viewBox="0 0 1 1"><path style="fill:red" d="M0 0"/></svg>`,
      'style',
    ],
    ['foreign content', `<svg ${SVG} viewBox="0 0 1 1"><foreignObject/></svg>`, 'foreignObject'],
    [
      'a use of another file',
      `<svg ${SVG} viewBox="0 0 1 1"><use href="other.svg#a"/></svg>`,
      'use',
    ],
    [
      'an outside paint server',
      `<svg ${SVG} viewBox="0 0 1 1"><path fill="url(https://x.example/#p)" d="M0 0"/></svg>`,
      'url(',
    ],
    ['a data URL', `<svg ${SVG} viewBox="0 0 1 1"><path fill="data:x" d="M0 0"/></svg>`, 'data:'],
    [
      'a DOCTYPE (entities)',
      `<!DOCTYPE svg [<!ENTITY a "b">]><svg ${SVG} viewBox="0 0 1 1"/>`,
      'DOCTYPE',
    ],
    ['no size at all', `<svg ${SVG}><path d="M0 0"/></svg>`, 'viewBox'],
    ['not an SVG', '<html><body>hi</body></html>', 'svg'],
  ])('refuses %s', (_, text, named) => {
    const result = checkSvg(text);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.problems.join(' ')).toContain(named);
  });

  it('refuses files over the size limit', () => {
    const big = plain.replace('<path', `<path d="${'M0 0'.repeat(MAX_SHOP_GRAPHIC_BYTES / 4)}"`);
    expect(checkSvg(big).ok).toBe(false);
  });
});

describe('toOneColour (a graphic the shop marks as one colour)', () => {
  it('draws every filled and stroked part in currentColor, so any colour can be chosen', () => {
    const svg = `<svg ${SVG} width="1" height="1" viewBox="0 0 1 1"><path fill="#123456" stroke="rgb(1,2,3)"/><circle fill="none" stroke="black"/><rect fill="url(#g)"/><stop stop-color="#fff"/></svg>`;
    expect(toOneColour(svg)).toBe(
      `<svg ${SVG} width="1" height="1" viewBox="0 0 1 1" fill="currentColor"><path fill="currentColor" stroke="currentColor"/><circle fill="none" stroke="currentColor"/><rect fill="url(#g)"/><stop stop-color="currentColor"/></svg>`,
    );
  });

  it('keeps a fill the drawing sets on its own root', () => {
    const svg = `<svg ${SVG} fill="none" width="1" height="1" viewBox="0 0 1 1"><path stroke="#000"/></svg>`;
    expect(toOneColour(svg)).toBe(
      `<svg ${SVG} fill="none" width="1" height="1" viewBox="0 0 1 1"><path stroke="currentColor"/></svg>`,
    );
  });
});
