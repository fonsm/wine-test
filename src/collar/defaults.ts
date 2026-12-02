// The collar label's automatic values: switched on, it starts with the label's first text on the
// label's background colour, and its text always uses the label's font, in a readable colour.
// So a shopper who changes nothing still gets a collar that matches the label.
import { DEFAULT_FONT_FAMILY } from '../fonts/fonts';
import { MAX_COLLAR_TEXT_LENGTH, type Design, type TextElement } from '../model/schema';

const PAPER = '#ffffff';
const BLACK = '#000000';
const WHITE = '#ffffff';
/** WCAG AA for normal text. */
const MIN_CONTRAST = 4.5;

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** WCAG contrast ratio of two #rrggbb colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * The label's background: the fill of the topmost unrotated, opaque rectangle that covers the
 * whole label (how the templates colour their background); otherwise white paper.
 */
export function labelBackground(design: Design): string {
  const { widthMm, heightMm } = design.labelSize;
  const covering = design.elements.filter(
    (element) =>
      element.type === 'shape' &&
      element.shape === 'rect' &&
      element.style.fill !== null &&
      /^#[0-9a-f]{6}(ff)?$/i.test(element.style.fill) &&
      element.opacity === 1 &&
      element.rotation === 0 &&
      element.x <= 0 &&
      element.y <= 0 &&
      element.x + element.width >= widthMm &&
      element.y + element.height >= heightMm,
  );
  const top = covering.at(-1);
  return top?.type === 'shape' && top.style.fill ? top.style.fill.slice(0, 7).toLowerCase() : PAPER;
}

function firstText(design: Design): TextElement | null {
  return (
    design.elements.find(
      (element): element is TextElement => element.type === 'text' && element.text.trim() !== '',
    ) ?? null
  );
}

/** The collar when the shopper switches it on. */
export function collarDefaults(design: Design): Design['collar'] {
  const first = firstText(design);
  const line = first?.text.trim().split('\n')[0]?.trim() ?? '';
  return {
    enabled: true,
    text: line.slice(0, MAX_COLLAR_TEXT_LENGTH),
    background: labelBackground(design),
  };
}

export interface CollarTextStyle {
  fontFamily: string;
  fontWeight: TextElement['style']['fontWeight'];
  fontStyle: TextElement['style']['fontStyle'];
  color: string;
}

/** The collar text's font (the label's first text) and a colour readable on `background`. */
export function collarTextStyle(design: Design, background: string): CollarTextStyle {
  const first = firstText(design);
  const own = first?.style.color.slice(0, 7);
  const readable =
    own && contrastRatio(own, background) >= MIN_CONTRAST
      ? own.toLowerCase()
      : contrastRatio(BLACK, background) >= contrastRatio(WHITE, background)
        ? BLACK
        : WHITE;
  return {
    fontFamily: first?.style.fontFamily ?? DEFAULT_FONT_FAMILY,
    fontWeight: first?.style.fontWeight ?? 'normal',
    fontStyle: first?.style.fontStyle ?? 'normal',
    color: readable,
  };
}
