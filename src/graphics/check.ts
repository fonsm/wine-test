// The safety check for the shop's own graphics (AGENTS.md, "Shop graphics"), run in the admin
// page before a file is uploaded and in the shop each time it is loaded. It refuses, it does not
// repair: a file is either a plain drawing (shapes, colours, gradients, its own patterns) or it is
// not used. Graphics are only ever drawn as images, where browsers run no scripts and load
// nothing; this check keeps the files plain anyway. Works on the text, without a DOM.

/** Largest shop graphic file. */
export const MAX_SHOP_GRAPHIC_BYTES = 200_000;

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
  'title',
  'desc',
]);

const ALLOWED_ATTRIBUTES = new Set([
  'xmlns',
  'xmlns:xlink',
  'version',
  'xml:space',
  'id',
  'class',
  'data-name',
  'enable-background',
  'width',
  'height',
  'viewBox',
  'preserveAspectRatio',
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
  'stroke-dasharray',
  'stroke-dashoffset',
  'opacity',
  'clip-path',
  'clip-rule',
  'clipPathUnits',
  'patternUnits',
  'patternContentUnits',
  'patternTransform',
  'gradientUnits',
  'gradientTransform',
  'spreadMethod',
  'offset',
  'stop-color',
  'stop-opacity',
]);

/** The only addresses a plain drawing may name: its own XML namespaces. */
const NAMESPACES = ['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink'];

export type SvgCheck = { ok: true; svg: string } | { ok: false; problems: string[] };

const ROOT_TAG = /^<svg\b[^>]*>/;

function attribute(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`).exec(tag)?.[1];
}

/** The size of a viewBox, or null if it has none or an empty one. */
function viewBoxSize(root: string): { width: number; height: number } | null {
  const values =
    attribute(root, 'viewBox')
      ?.trim()
      .split(/[\s,]+/)
      .map(Number) ?? [];
  const width = values[2] ?? 0;
  const height = values[3] ?? 0;
  return values.length === 4 && width > 0 && height > 0 ? { width, height } : null;
}

/** Checks a shop graphic; returns it ready to draw (header and comments removed, sized). */
export function checkSvg(text: string): SvgCheck {
  const problems: string[] = [];
  if (new TextEncoder().encode(text).length > MAX_SHOP_GRAPHIC_BYTES) {
    problems.push(`larger than ${String(MAX_SHOP_GRAPHIC_BYTES / 1000)} kB`);
  }
  let svg = text
    .replace(/^\s*<\?xml[^>]*\?>/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();
  if (svg.includes('<!')) problems.push('a DOCTYPE, entity or CDATA section');
  if (svg.includes('<?')) problems.push('a processing instruction');
  if (!svg.startsWith('<svg')) {
    problems.push('not an svg drawing');
    return { ok: false, problems };
  }

  const elements = new Set([...svg.matchAll(/<\/?([A-Za-z][\w:.-]*)/g)].map((m) => m[1] ?? ''));
  for (const element of elements) {
    if (!ALLOWED_ELEMENTS.has(element)) problems.push(`element <${element}>`);
  }
  const names = new Set(
    [...svg.matchAll(/<[A-Za-z][^>]*>/g)].flatMap((tag) =>
      [...tag[0].matchAll(/\s([A-Za-z_:][\w:.-]*)\s*=/g)].map((m) => m[1] ?? ''),
    ),
  );
  for (const name of names) {
    if (!ALLOWED_ATTRIBUTES.has(name)) problems.push(`attribute ${name}`);
  }
  if (/javascript:/i.test(svg)) problems.push('javascript:');
  if (/data:/i.test(svg)) problems.push('a data: address');
  if (/url\((?!\s*['"]?#[\w-]+['"]?\s*\))/i.test(svg)) {
    problems.push('url( to anything but its own parts');
  }
  for (const address of svg.match(/https?:\/\/[^"'\s)]*/gi) ?? []) {
    if (!NAMESPACES.includes(address)) problems.push(`the address ${address}`);
  }

  const root = ROOT_TAG.exec(svg)?.[0] ?? '';
  const size = viewBoxSize(root);
  if (!size) problems.push('no viewBox');
  if (problems.length > 0 || !size) return { ok: false, problems };

  if (attribute(root, 'width') === undefined || attribute(root, 'height') === undefined) {
    // An image without its own size is drawn at 300 × 150 px in some browsers.
    const sized = root
      .replace(/\s(?:width|height)\s*=\s*"[^"]*"/g, '')
      .replace(/^<svg\b/, `<svg width="${String(size.width)}" height="${String(size.height)}"`);
    svg = sized + svg.slice(root.length);
  }
  return { ok: true, svg };
}

const KEEP = /^(none|transparent|currentColor|url\(.*\))$/i;

/** For a graphic marked "one colour": every painted part in currentColor (then recoloured). */
export function toOneColour(svg: string): string {
  let coloured = svg.replace(
    /(\s(?:fill|stroke|stop-color)\s*=\s*")([^"]*)(")/g,
    (whole, start: string, value: string, end: string) =>
      KEEP.test(value.trim()) ? whole : `${start}currentColor${end}`,
  );
  const root = ROOT_TAG.exec(coloured)?.[0] ?? '';
  if (root && attribute(root, 'fill') === undefined) {
    // Parts without their own fill are drawn in the root's: black unless it says otherwise.
    const end = root.endsWith('/>') ? '/>' : '>';
    coloured = `${root.slice(0, -end.length)} fill="currentColor"${end}${coloured.slice(root.length)}`;
  }
  return coloured;
}
