// Pure design operations. Every function returns a new design (or the same object when nothing
// changed) and never mutates its input. Results always pass the design schema.
import type { GraphicInfo } from '../graphics/library';
import {
  elementSchema,
  type Design,
  type DesignElement,
  type GraphicElement,
  type TextElement,
} from '../model/schema';
import { BLEED_MM, SAFE_MARGIN_MM, isValidLabelSize, type LabelSize } from '../print/geometry';
import { clamp, round2 } from '../util/numbers';

/** New images are fitted into this fraction of the label (trim box), keeping their aspect ratio. */
export const NEW_IMAGE_MAX_FRACTION = 0.8;
export const MIN_ELEMENT_SIZE_MM = 1;
const MAX_COORDINATE_MM = 1000;

/** Defaults for new text elements. */
const NEW_TEXT_WIDTH_FRACTION = 0.8;
const NEW_TEXT_HEIGHT_MM = 14;
const NEW_TEXT_STEP_MM = 8; // further text elements are placed lower, so they do not cover each other
const NEW_TEXT_STEPS = 6;
const NEW_TEXT_STYLE: Omit<TextElement['style'], 'fontFamily'> = {
  fontSizePt: 18,
  fontWeight: 'normal',
  fontStyle: 'normal',
  color: '#1a1a1a',
  align: 'center',
  lineHeight: 1.2,
  letterSpacingEm: 0,
  curveDeg: 0,
};

export type LayerDirection = 'forward' | 'backward' | 'front' | 'back';

export interface ElementPatch {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  opacity?: number;
  /** Text elements only. */
  text?: string;
  /** Text elements only. */
  style?: Partial<TextElement['style']>;
  /** Graphic elements only. */
  graphicStyle?: Partial<GraphicElement['style']>;
}

export function normalizeRotation(degrees: number): number {
  const normalized = round2(((degrees % 360) + 360) % 360);
  return normalized >= 360 ? 0 : normalized;
}

export function addTextElement(
  design: Design,
  options: { id: string; text: string; fontFamily: string },
): Design {
  const { widthMm, heightMm } = design.labelSize;
  const width = round2(widthMm * NEW_TEXT_WIDTH_FRACTION);
  const textCount = design.elements.filter((element) => element.type === 'text').length;
  const element: TextElement = {
    id: options.id,
    type: 'text',
    x: round2((widthMm - width) / 2),
    y: round2(
      heightMm / 3 - NEW_TEXT_HEIGHT_MM / 2 + (textCount % NEW_TEXT_STEPS) * NEW_TEXT_STEP_MM,
    ),
    width,
    height: NEW_TEXT_HEIGHT_MM,
    rotation: 0,
    opacity: 1,
    text: options.text,
    style: { ...NEW_TEXT_STYLE, fontFamily: options.fontFamily },
  };
  return { ...design, elements: [...design.elements, element] };
}

export function addImageElement(
  design: Design,
  options: {
    elementId: string;
    assetId: string;
    dataUrl: string;
    widthPx: number;
    heightPx: number;
  },
): Design {
  // Reuse an asset with the same content, so an image used twice is stored once.
  const existing = Object.entries(design.assets).find(
    ([, asset]) => asset.dataUrl === options.dataUrl,
  );
  const assetId = existing ? existing[0] : options.assetId;
  const assets = existing
    ? design.assets
    : { ...design.assets, [assetId]: { dataUrl: options.dataUrl } };

  const { widthMm, heightMm } = design.labelSize;
  const scale = Math.min(
    (widthMm * NEW_IMAGE_MAX_FRACTION) / options.widthPx,
    (heightMm * NEW_IMAGE_MAX_FRACTION) / options.heightPx,
  );
  const width = Math.max(MIN_ELEMENT_SIZE_MM, round2(options.widthPx * scale));
  const height = Math.max(MIN_ELEMENT_SIZE_MM, round2(options.heightPx * scale));
  const element: DesignElement = {
    id: options.elementId,
    type: 'image',
    x: round2((widthMm - width) / 2),
    y: round2((heightMm - height) / 2),
    width,
    height,
    rotation: 0,
    opacity: 1,
    assetId,
    style: { fit: 'contain' },
  };
  return { ...design, assets, elements: [...design.elements, element] };
}

export function updateElement(design: Design, id: string, patch: ElementPatch): Design {
  const index = design.elements.findIndex((element) => element.id === id);
  const current = design.elements[index];
  if (!current) return design;

  const values = [patch.x, patch.y, patch.width, patch.height, patch.rotation, patch.opacity];
  if (values.some((value) => value !== undefined && !Number.isFinite(value))) return design;

  let next: DesignElement = { ...current };
  if (patch.x !== undefined) next.x = round2(clamp(patch.x, -MAX_COORDINATE_MM, MAX_COORDINATE_MM));
  if (patch.y !== undefined) next.y = round2(clamp(patch.y, -MAX_COORDINATE_MM, MAX_COORDINATE_MM));
  if (patch.width !== undefined) {
    next.width = round2(clamp(patch.width, MIN_ELEMENT_SIZE_MM, MAX_COORDINATE_MM));
  }
  if (patch.height !== undefined) {
    next.height = round2(clamp(patch.height, MIN_ELEMENT_SIZE_MM, MAX_COORDINATE_MM));
  }
  if (patch.rotation !== undefined) next.rotation = normalizeRotation(patch.rotation);
  if (patch.opacity !== undefined) next.opacity = clamp(patch.opacity, 0, 1);
  if (next.type === 'text') {
    next = {
      ...next,
      ...(patch.text !== undefined ? { text: patch.text } : {}),
      style: { ...next.style, ...patch.style },
    };
  }
  if (next.type === 'graphic' && patch.graphicStyle) {
    next = { ...next, style: { ...next.style, ...patch.graphicStyle } };
  }

  if (!elementSchema.safeParse(next).success) return design;
  const elements = design.elements.slice();
  elements[index] = next;
  return { ...design, elements };
}

/** Share of the label width a new graphic object takes. */
export const NEW_GRAPHIC_WIDTH_FRACTION = 0.4;

/** The label with bleed, as an element box. */
function bleedBox(design: Design) {
  const { widthMm, heightMm } = design.labelSize;
  return {
    x: -BLEED_MM,
    y: -BLEED_MM,
    width: widthMm + 2 * BLEED_MM,
    height: heightMm + 2 * BLEED_MM,
  };
}

/**
 * Adds a graphic from the library: an object in the middle of the label (or centred on `at`,
 * where it was dropped), a frame inside the safe margin, or a background over the whole label
 * with bleed, behind everything. `aspect` is the graphic's width / height.
 */
export function addGraphicElement(
  design: Design,
  options: {
    elementId: string;
    graphic: GraphicInfo;
    aspect: number;
    at?: { x: number; y: number };
  },
): Design {
  const { widthMm, heightMm } = design.labelSize;
  const { graphic } = options;
  let box: { x: number; y: number; width: number; height: number };
  if (graphic.placement === 'background') {
    box = bleedBox(design);
  } else if (graphic.placement === 'frame') {
    box = {
      x: SAFE_MARGIN_MM,
      y: SAFE_MARGIN_MM,
      width: widthMm - 2 * SAFE_MARGIN_MM,
      height: heightMm - 2 * SAFE_MARGIN_MM,
    };
  } else {
    const aspect = options.aspect > 0 ? options.aspect : 1;
    let width = widthMm * NEW_GRAPHIC_WIDTH_FRACTION;
    let height = width / aspect;
    if (height > heightMm * NEW_IMAGE_MAX_FRACTION) {
      height = heightMm * NEW_IMAGE_MAX_FRACTION;
      width = height * aspect;
    }
    const centre = options.at ?? { x: widthMm / 2, y: heightMm / 2 };
    box = {
      x: clamp(centre.x - width / 2, 0, Math.max(0, widthMm - width)),
      y: clamp(centre.y - height / 2, 0, Math.max(0, heightMm - height)),
      width,
      height,
    };
  }
  const element: DesignElement = {
    id: options.elementId,
    type: 'graphic',
    x: round2(box.x),
    y: round2(box.y),
    width: Math.max(MIN_ELEMENT_SIZE_MM, round2(box.width)),
    height: Math.max(MIN_ELEMENT_SIZE_MM, round2(box.height)),
    rotation: 0,
    opacity: 1,
    graphicId: graphic.id,
    style: {
      color: graphic.colors === 'one' ? (graphic.defaultColor ?? '#000000') : null,
      fit: graphic.placement === 'object' ? 'contain' : 'stretch',
    },
  };
  const elements =
    graphic.placement === 'background'
      ? [element, ...design.elements]
      : [...design.elements, element];
  return { ...design, elements };
}

/** "Use as background": over the whole label with bleed, straight, behind everything. */
export function makeBackground(design: Design, id: string): Design {
  const current = design.elements.find((element) => element.id === id);
  if (!current) return design;
  let element: DesignElement = { ...current, ...bleedBox(design), rotation: 0 };
  if (element.type === 'graphic')
    element = { ...element, style: { ...element.style, fit: 'stretch' } };
  if (element.type === 'image') element = { ...element, style: { ...element.style, fit: 'cover' } };
  return { ...design, elements: [element, ...design.elements.filter((each) => each.id !== id)] };
}

export function deleteElement(design: Design, id: string): Design {
  const removed = design.elements.find((element) => element.id === id);
  if (!removed) return design;
  const elements = design.elements.filter((element) => element.id !== id);
  if (removed.type !== 'image') return { ...design, elements };

  const stillUsed = elements.some(
    (element) => element.type === 'image' && element.assetId === removed.assetId,
  );
  if (stillUsed) return { ...design, elements };
  const assets = Object.fromEntries(
    Object.entries(design.assets).filter(([assetId]) => assetId !== removed.assetId),
  );
  return { ...design, assets, elements };
}

/** Changes the layer order. Elements are stored back to front. */
export function reorderElement(design: Design, id: string, direction: LayerDirection): Design {
  const from = design.elements.findIndex((element) => element.id === id);
  if (from < 0) return design;
  const last = design.elements.length - 1;
  const to = {
    forward: Math.min(last, from + 1),
    backward: Math.max(0, from - 1),
    front: last,
    back: 0,
  }[direction];
  if (to === from) return design;

  const elements = design.elements.slice();
  const [element] = elements.splice(from, 1);
  if (!element) return design;
  elements.splice(to, 0, element);
  return { ...design, elements };
}

/** Moves an element to a place in the layer order (0 = back), for drag-and-drop. */
export function moveElementTo(design: Design, id: string, index: number): Design {
  const from = design.elements.findIndex((element) => element.id === id);
  if (from < 0 || index < 0 || index >= design.elements.length || index === from) return design;
  const elements = design.elements.slice();
  const [element] = elements.splice(from, 1);
  if (!element) return design;
  elements.splice(index, 0, element);
  return { ...design, elements };
}

/**
 * Changes the label size. Elements keep their size and their position relative to the label
 * centre (decided by the project owner); elements may stick out of a smaller label.
 */
export function resizeLabel(design: Design, size: LabelSize): Design {
  const next = { widthMm: round2(size.widthMm), heightMm: round2(size.heightMm) };
  if (!isValidLabelSize(next)) return design;
  const { widthMm, heightMm } = design.labelSize;
  if (next.widthMm === widthMm && next.heightMm === heightMm) return design;

  const dx = (next.widthMm - widthMm) / 2;
  const dy = (next.heightMm - heightMm) / 2;
  const elements = design.elements.map((element) => ({
    ...element,
    x: round2(clamp(element.x + dx, -MAX_COORDINATE_MM, MAX_COORDINATE_MM)),
    y: round2(clamp(element.y + dy, -MAX_COORDINATE_MM, MAX_COORDINATE_MM)),
  }));
  return { ...design, labelSize: next, elements };
}
