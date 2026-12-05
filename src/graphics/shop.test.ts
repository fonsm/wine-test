// The shop's own graphics (AGENTS.md, "Shop graphics"): registered from the shop page or the
// admin, loaded from the shop's files only, and checked each time they are loaded.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { graphicInfo, graphicName, setShopGraphics, shopGraphics } from './library';
import { cachedGraphicSvg, loadGraphicSvg } from './load';

const SHOP = 'https://shop.example/products/riesling';
const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10">${body}</svg>`;

function answer(text: string) {
  const fetchFn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(new Response(text, { headers: { 'content-type': 'image/svg+xml' } })),
  );
  vi.stubGlobal('fetch', fetchFn);
  return fetchFn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setShopGraphics([], SHOP);
});

describe('setShopGraphics', () => {
  it("keeps graphics from Shopify's CDN or the shop's own domain, over https only", () => {
    setShopGraphics(
      [
        {
          handle: 'cdn',
          name: 'CDN',
          url: 'https://cdn.shopify.com/s/files/1/a.svg?v=1',
          oneColour: true,
        },
        {
          handle: 'own',
          name: 'Own',
          url: '//shop.example/cdn/shop/files/b.svg?v=2',
          oneColour: false,
        },
        { handle: 'path', name: 'Path', url: '/cdn/shop/files/c.svg', oneColour: false },
        { handle: 'other', name: 'Other', url: 'https://evil.example/d.svg', oneColour: false },
        { handle: 'plain', name: 'Plain', url: 'http://cdn.shopify.com/e.svg', oneColour: false },
        {
          handle: 'query',
          name: 'Query',
          url: 'https://cdn.shopify.com/g.svg?v=3&x=1#y',
          oneColour: false,
        },
        {
          handle: 'Bad Handle',
          name: 'Bad',
          url: 'https://cdn.shopify.com/f.svg',
          oneColour: false,
        },
      ],
      SHOP,
    );
    expect(shopGraphics().map((graphic) => [graphic.id, graphic.url])).toEqual([
      ['shop-cdn', 'https://cdn.shopify.com/s/files/1/a.svg?v=1'],
      ['shop-own', 'https://shop.example/cdn/shop/files/b.svg?v=2'],
      ['shop-path', 'https://shop.example/cdn/shop/files/c.svg'],
      // Only Shopify's file version (?v=<number>) stays in an address.
      ['shop-query', 'https://cdn.shopify.com/g.svg'],
    ]);
  });

  it('makes them graphics of the kind "shop", with their own names', () => {
    setShopGraphics(
      [
        {
          handle: 'logo',
          name: 'Our logo',
          url: 'https://cdn.shopify.com/logo.svg',
          oneColour: true,
        },
      ],
      SHOP,
    );
    expect(graphicInfo('shop-logo')).toMatchObject({
      category: 'shop',
      colors: 'one',
      placement: 'object',
    });
    expect(graphicName('shop-logo')).toBe('Our logo');
    expect(graphicName('grapes')).toBeNull();
  });
});

describe('loading a shop graphic', () => {
  it('fetches it without credentials, checks it and, for one colour, makes it recolourable', async () => {
    setShopGraphics(
      [{ handle: 'leaf', name: 'Leaf', url: 'https://cdn.shopify.com/leaf.svg', oneColour: true }],
      SHOP,
    );
    const fetchFn = answer(svg('<path fill="#123456" d="M0 0"/>'));
    const loaded = await loadGraphicSvg('shop-leaf');
    expect(loaded).toContain('fill="currentColor" d="M0 0"');
    expect(cachedGraphicSvg('shop-leaf')).toBe(loaded);
    await loadGraphicSvg('shop-leaf');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]?.[1]).toMatchObject({ credentials: 'omit' });
  });

  it('keeps the own colours of a multi-colour one', async () => {
    setShopGraphics(
      [{ handle: 'flag', name: 'Flag', url: 'https://cdn.shopify.com/flag.svg', oneColour: false }],
      SHOP,
    );
    answer(svg('<path fill="#123456" d="M0 0"/>'));
    expect(await loadGraphicSvg('shop-flag')).toContain('fill="#123456"');
  });

  it('refuses a file that is not a plain drawing (it may have been replaced in the admin)', async () => {
    setShopGraphics(
      [{ handle: 'bad', name: 'Bad', url: 'https://cdn.shopify.com/bad.svg', oneColour: false }],
      SHOP,
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    answer(svg('<script>alert(1)</script>'));
    expect(await loadGraphicSvg('shop-bad')).toBeNull();
    expect(warn.mock.calls.join(' ')).toContain('<script>');
  });

  it('gives nothing when the file cannot be loaded (offline, removed)', async () => {
    setShopGraphics(
      [{ handle: 'gone', name: 'Gone', url: 'https://cdn.shopify.com/gone.svg', oneColour: false }],
      SHOP,
    );
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 404 })));
    expect(await loadGraphicSvg('shop-gone')).toBeNull();
  });
});
