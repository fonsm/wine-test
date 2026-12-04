// The coloured indicator in front of each layer: what the element looks like, at a glance.
import { graphicImageUrl } from '../graphics/load';
import type { Design, DesignElement } from '../model/schema';

/** An outline in the field border colour, for a shape without any colour (see styles.css). */
const NO_COLOR = '#8a8178';

export type LayerSwatch =
  | { kind: 'color'; color: string }
  | { kind: 'outline'; color: string }
  | { kind: 'image'; src: string };

/** Text: its colour. Shape: its fill, else its outline. Image: a small picture of it. */
export function layerSwatch(element: DesignElement, design: Design): LayerSwatch {
  switch (element.type) {
    case 'text':
      return { kind: 'color', color: element.style.color.slice(0, 7) };
    case 'shape':
      return element.style.fill
        ? { kind: 'color', color: element.style.fill.slice(0, 7) }
        : { kind: 'outline', color: element.style.stroke?.slice(0, 7) ?? NO_COLOR };
    case 'image': {
      const src = design.assets[element.assetId]?.dataUrl;
      return src ? { kind: 'image', src } : { kind: 'outline', color: NO_COLOR };
    }
    case 'graphic': {
      const src = graphicImageUrl(element);
      return src
        ? { kind: 'image', src }
        : { kind: 'outline', color: element.style.color?.slice(0, 7) ?? NO_COLOR };
    }
  }
}
