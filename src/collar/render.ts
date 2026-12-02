// Draws the collar label as a flat picture: its background colour, and its text centred, in the
// label's font (src/collar/defaults.ts). For the 3D preview the picture is the band unrolled
// once around the neck; the PDF draws the printed shape itself (src/export).
import { cssFontFamily } from '../fonts/fonts';
import type { Design } from '../model/schema';
import { collarTextStyle } from './defaults';
import { arcApex, type CollarBand, type CollarPattern } from './geometry';

/** The text is at most this share of the band's height... */
export const COLLAR_TEXT_HEIGHT_SHARE = 0.55;
/** ...and at most this share of the width it may use (the front of the bottle). */
export const COLLAR_TEXT_WIDTH_SHARE = 0.85;

/** The part of the neck's circumference the text may use, centred on the front. */
export const COLLAR_FRONT_DEGREES = 110;

/** Width of `text` at a font size, in mm (a canvas measures it in the browser). */
export type MeasureText = (text: string, fontSizeMm: number) => number;

/** The collar text's font size in mm: as big as the band allows, smaller if it is long. */
export function collarFontSizeMm(
  text: string,
  bandHeightMm: number,
  maxWidthMm: number,
  measure: MeasureText,
): number {
  if (text.trim() === '') return 0;
  const byHeight = bandHeightMm * COLLAR_TEXT_HEIGHT_SHARE;
  const width = measure(text, byHeight);
  const fitWidth = maxWidthMm * COLLAR_TEXT_WIDTH_SHARE;
  return width > fitWidth ? (byHeight * fitWidth) / width : byHeight;
}

/** The canvas font for the collar text at a pixel size. */
export function collarCanvasFont(design: Design, sizePx: number): string {
  const style = collarTextStyle(design, design.collar.background);
  return `${style.fontStyle} ${style.fontWeight} ${String(sizePx)}px ${cssFontFamily(style.fontFamily)}`;
}

/** A canvas measure for collarFontSizeMm, for the design's collar font. */
export function canvasMeasure(context: CanvasRenderingContext2D, design: Design): MeasureText {
  return (text, fontSizeMm) => {
    // Measured at 100 px and scaled: widths are proportional to the font size.
    context.font = collarCanvasFont(design, 100);
    return (context.measureText(text).width / 100) * fontSizeMm;
  };
}

/**
 * The band unrolled once around the neck (its mean circumference) for the 3D preview: the
 * background colour, and the text in the middle, which the preview turns to the front.
 */
export function drawCollarPicture(
  canvas: HTMLCanvasElement,
  design: Design,
  band: CollarBand,
  pxPerMm: number,
): HTMLCanvasElement {
  const aroundMm = Math.PI * (band.bottomRadiusMm + band.topRadiusMm);
  const heightMm = band.topMm - band.bottomMm;
  canvas.width = Math.max(1, Math.round(aroundMm * pxPerMm));
  canvas.height = Math.max(1, Math.round(heightMm * pxPerMm));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no 2d context');
  context.fillStyle = design.collar.background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const { text } = design.collar;
  // From the front, about a third of a round neck is in view: the text stays there.
  const frontMm = (aroundMm * COLLAR_FRONT_DEGREES) / 360;
  const sizeMm = collarFontSizeMm(text, heightMm, frontMm, canvasMeasure(context, design));
  if (sizeMm > 0) {
    context.font = collarCanvasFont(design, sizeMm * pxPerMm);
    context.fillStyle = collarTextStyle(design, design.collar.background).color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, canvas.width / 2, canvas.height / 2);
  }
  return canvas;
}

/** Where the collar's print picture lies, in the pattern's own coordinates (patternOutline). */
export interface PictureFrame {
  /** The picture's top-left corner and size in mm. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The collar for print (page 2 of the label PDF): its background over the whole picture (which
 * the PDF cuts to the shape plus bleed), and the text centred on the front. On a ring segment
 * the text follows the arc, so it stands straight on the bottle's cone.
 */
export function drawCollarArtwork(
  canvas: HTMLCanvasElement,
  design: Design,
  pattern: CollarPattern,
  frame: PictureFrame,
  pixelWidth: number,
  pixelHeight: number,
): HTMLCanvasElement {
  canvas.width = pixelWidth;
  canvas.height = pixelHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no 2d context');
  const pxPerMm = pixelWidth / frame.width;
  context.fillStyle = design.collar.background;
  context.fillRect(0, 0, pixelWidth, pixelHeight);
  const { text } = design.collar;
  if (text.trim() === '') return canvas;
  // From here on in the pattern's millimetres.
  context.scale(pxPerMm, pxPerMm);
  context.translate(-frame.x, -frame.y);
  context.fillStyle = collarTextStyle(design, design.collar.background).color;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const measure = canvasMeasure(context, design);

  if (pattern.kind === 'strip') {
    const frontMm = (pattern.widthMm * COLLAR_FRONT_DEGREES) / 360;
    const sizeMm = collarFontSizeMm(text, pattern.heightMm, frontMm, measure);
    context.font = collarCanvasFont(design, sizeMm);
    context.fillText(text, pattern.widthMm / 2, pattern.heightMm / 2);
    return canvas;
  }
  const apex = arcApex(pattern);
  const radius = (pattern.outerRadiusMm + pattern.innerRadiusMm) / 2;
  const frontMm = (radius * pattern.angle * COLLAR_FRONT_DEGREES) / 360;
  const sizeMm = collarFontSizeMm(
    text,
    pattern.outerRadiusMm - pattern.innerRadiusMm,
    frontMm,
    measure,
  );
  context.font = collarCanvasFont(design, sizeMm);
  // Letter by letter along the middle of the band, centred on the front (straight down).
  // Whole characters (an accent or emoji made of several code points stays one letter).
  const letters = Array.from(
    new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text),
    (part) => part.segment,
  );
  const widths = letters.map((letter) => context.measureText(letter).width);
  const total = widths.reduce((sum, width) => sum + width, 0);
  let along = -total / 2;
  letters.forEach((letter, index) => {
    const width = widths[index] ?? 0;
    const phi = (along + width / 2) / radius;
    along += width;
    context.save();
    context.translate(apex.x + radius * Math.sin(phi), apex.y + radius * Math.cos(phi));
    // Upright towards the cone's tip, which is up on the bottle.
    context.rotate(-phi);
    context.fillText(letter, 0, 0);
    context.restore();
  });
  return canvas;
}
