// Loading and colouring the library's graphics. Each file is its own small script, loaded the
// first time a label or the gallery needs it (like the fonts in the shop). It is drawn as an
// image (data: URL): browsers show SVG images without running scripts or loading anything.
import { graphicInfo, type GraphicInfo, type ShopGraphic } from './library';

const FILES = import.meta.glob<string>('./svg/*.svg', { query: '?raw', import: 'default' });

const loaded = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

function fileFor(id: string) {
  return Object.entries(FILES).find(([path]) => path === `./svg/${id}.svg`)?.[1];
}

/** The graphic's SVG text, once loaded; null before, and for unknown ids. */
export function cachedGraphicSvg(id: string): string | null {
  return loaded.get(id) ?? null;
}

/** A shop graphic's file, fetched without credentials and checked (AGENTS.md, "Shop graphics"). */
async function fetchShopGraphic(graphic: ShopGraphic): Promise<string | null> {
  const response = await fetch(graphic.url, { credentials: 'omit', mode: 'cors' });
  if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
  // The check is only needed for shop graphics: loaded with the first one.
  const { checkSvg, toOneColour } = await import('./check');
  const checked = checkSvg(await response.text());
  if (!checked.ok) {
    console.warn(
      `Wine Label Designer: the shop graphic "${graphic.name}" is not used: ${checked.problems.join(', ')}.`,
    );
    return null;
  }
  return graphic.colors === 'one' ? toOneColour(checked.svg) : checked.svg;
}

/** Loads a graphic's SVG text once. Resolves to null for an unknown id or a failed load. */
export function loadGraphicSvg(id: string): Promise<string | null> {
  const ready = loaded.get(id);
  if (ready) return Promise.resolve(ready);
  let loading = pending.get(id);
  if (!loading) {
    const info = graphicInfo(id);
    const file = fileFor(id);
    let source: (() => Promise<string | null>) | null = null;
    if (info && file) source = file;
    else if (info && 'url' in info) source = () => fetchShopGraphic(info);
    if (!source) return Promise.resolve(null);
    loading = source().then(
      (svg) => {
        pending.delete(id);
        if (svg) loaded.set(id, svg);
        return svg;
      },
      (error: unknown) => {
        // Offline, for example: may be tried again later.
        pending.delete(id);
        if (info && 'url' in info) {
          console.warn(
            `Wine Label Designer: the shop graphic "${info.name}" could not be loaded.`,
            error,
          );
        }
        return null;
      },
    );
    pending.set(id, loading);
  }
  return loading;
}

/** The image of a graphic: one-colour graphics in the given colour, others as they are. */
export function graphicDataUrl(
  svg: string,
  colors: GraphicInfo['colors'],
  color: string | null,
): string {
  const coloured = colors === 'one' && color ? svg.replaceAll('currentColor', color) : svg;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(coloured)}`;
}

/** An element's image, or null while its graphic is not loaded (or unknown). */
export function graphicImageUrl(element: {
  graphicId: string;
  style: { color: string | null };
}): string | null {
  const info = graphicInfo(element.graphicId);
  const svg = cachedGraphicSvg(element.graphicId);
  if (!info || !svg) return null;
  return graphicDataUrl(svg, info.colors, element.style.color ?? info.defaultColor ?? '#000000');
}

/** Width divided by height, from the SVG's own size. */
export function graphicAspect(svg: string): number {
  const size = (name: string) =>
    Number(new RegExp(`<svg[^>]*\\s${name}="([\\d.]+)"`).exec(svg)?.[1]);
  const width = size('width');
  const height = size('height');
  return width > 0 && height > 0 ? width / height : 1;
}
