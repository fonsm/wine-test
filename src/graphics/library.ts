// The built-in graphics library (decided by the project owner, 2026-12-04): drawings shipped
// with the app (src/graphics/svg/<id>.svg), chosen and checked by us, each with an entry in
// LICENSES.md. There is no SVG upload (AGENTS.md). Designs store only a graphic's id and its
// colour. Ids are never renamed or removed, so saved designs keep their graphics.

export const GRAPHIC_CATEGORIES = [
  'frames',
  'ornaments',
  'emblems',
  'nature',
  'occasions',
  'backgrounds',
] as const;

/** The built-in kinds, and "shop": the shop's own graphics (AGENTS.md, "Shop graphics"). */
export type GraphicCategory = (typeof GRAPHIC_CATEGORIES)[number] | 'shop';

export interface GraphicInfo {
  id: string;
  category: GraphicCategory;
  /** "one": drawn in currentColor, any colour can be chosen. "multi": keeps its own colours. */
  colors: 'one' | 'multi';
  /**
   * Where it goes when added: "object" in the middle (or where it is dropped), "frame" inside
   * the safe margin, "background" over the whole label with bleed, behind everything.
   */
  placement: 'object' | 'frame' | 'background';
  /** The first colour of a one-colour graphic. */
  defaultColor?: string;
}

/** The drag data type of a graphic dragged from the gallery onto the label (its id). */
export const GRAPHIC_DRAG_TYPE = 'application/x-wine-label-graphic';

/** Largest file in the library (the library tests check every file). */
export const MAX_GRAPHIC_BYTES = 40_000;

const BORDEAUX = '#6b1d2f';
const GOLD = '#8a6d3b';

export const GRAPHICS: readonly GraphicInfo[] = [
  {
    id: 'frame-classic',
    category: 'frames',
    colors: 'one',
    placement: 'frame',
    defaultColor: GOLD,
  },
  { id: 'frame-oval', category: 'frames', colors: 'one', placement: 'frame', defaultColor: GOLD },
  {
    id: 'divider-diamond',
    category: 'ornaments',
    colors: 'one',
    placement: 'object',
    defaultColor: GOLD,
  },
  {
    id: 'divider-flourish',
    category: 'ornaments',
    colors: 'one',
    placement: 'object',
    defaultColor: GOLD,
  },
  {
    id: 'seal-ring',
    category: 'emblems',
    colors: 'one',
    placement: 'object',
    defaultColor: BORDEAUX,
  },
  { id: 'laurel', category: 'emblems', colors: 'one', placement: 'object', defaultColor: GOLD },
  { id: 'grapes', category: 'nature', colors: 'one', placement: 'object', defaultColor: BORDEAUX },
  {
    id: 'lucide-tree-pine',
    category: 'nature',
    colors: 'one',
    placement: 'object',
    defaultColor: '#2f5d3a',
  },
  { id: 'twemoji-monkey', category: 'nature', colors: 'multi', placement: 'object' },
  {
    id: 'lucide-wine',
    category: 'occasions',
    colors: 'one',
    placement: 'object',
    defaultColor: BORDEAUX,
  },
  {
    id: 'lucide-heart',
    category: 'occasions',
    colors: 'one',
    placement: 'object',
    defaultColor: '#b3261e',
  },
  { id: 'twemoji-party-popper', category: 'occasions', colors: 'multi', placement: 'object' },
  { id: 'twemoji-bottle-cork', category: 'occasions', colors: 'multi', placement: 'object' },
  {
    id: 'background-pinstripe',
    category: 'backgrounds',
    colors: 'one',
    placement: 'background',
    defaultColor: '#e6dccb',
  },
];

/** A shop graphic as the shop page or the admin names it ("Graphic" metaobject entries). */
export interface ShopGraphicInput {
  /** The entry's handle. */
  handle: string;
  name: string;
  /** The file in the shop's Files: on Shopify's CDN or the shop's own domain. */
  url: string;
  /** Drawn in one colour that can be chosen; otherwise its own colours. */
  oneColour: boolean;
}

export interface ShopGraphic extends GraphicInfo {
  name: string;
  /** Absolute https URL, checked when registered. */
  url: string;
}

/** Shop graphics have ids of their own, so they never clash with the built-in ones. */
export const SHOP_GRAPHIC_PREFIX = 'shop-';
const SHOP_HANDLE = /^[a-z0-9][a-z0-9-]{0,58}$/;
/** Where a shop's files are served from, besides the shop's own domain. */
const SHOPIFY_CDN_HOST = 'cdn.shopify.com';

let shop: ShopGraphic[] = [];

/**
 * Registers the shop's own graphics. Only files on Shopify's CDN or the page's own domain, over
 * https, are kept (AGENTS.md); `base` is the page's address (relative and "//" URLs).
 */
export function setShopGraphics(
  list: readonly ShopGraphicInput[],
  base: string = globalThis.location.href,
): void {
  const page = new URL(base);
  shop = list.flatMap((entry): ShopGraphic[] => {
    if (!SHOP_HANDLE.test(entry.handle)) return [];
    let url: URL;
    try {
      url = new URL(entry.url, page);
    } catch {
      return [];
    }
    if (url.protocol !== 'https:' || (url.host !== SHOPIFY_CDN_HOST && url.host !== page.host)) {
      return [];
    }
    // Only Shopify's file version may stay in the address (so a replaced file is not served
    // from a cache); nothing else is ever sent along.
    if (!/^\?v=\d+$/.test(url.search)) url.search = '';
    url.hash = '';
    return [
      {
        id: `${SHOP_GRAPHIC_PREFIX}${entry.handle}`,
        category: 'shop',
        colors: entry.oneColour ? 'one' : 'multi',
        placement: 'object',
        ...(entry.oneColour ? { defaultColor: '#000000' } : {}),
        name: entry.name,
        url: url.href,
      },
    ];
  });
}

export function shopGraphics(): readonly ShopGraphic[] {
  return shop;
}

export function graphicInfo(id: string): GraphicInfo | ShopGraphic | undefined {
  return GRAPHICS.find((graphic) => graphic.id === id) ?? shop.find((graphic) => graphic.id === id);
}

/** A shop graphic's own name (built-in graphics are named in src/graphics/messages.ts). */
export function graphicName(id: string): string | null {
  return shop.find((graphic) => graphic.id === id)?.name ?? null;
}
