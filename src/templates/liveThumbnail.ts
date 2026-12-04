// A template's preview, drawn from its design: for the shop's templates in the gallery and in
// the template editor (they have no pre-rendered picture).
import { useEffect, useState } from 'react';
import type { Design } from '../model/schema';
import { LabelRenderer, prepareDesign } from '../render/renderLabel';

/** Longer side of a live-drawn preview in pixels (as the pre-rendered thumbnails). */
const LIVE_THUMBNAIL_PX = 160;

/** A preview drawn from the design, for a shop's template (it has no pre-rendered picture). */
export function useLiveThumbnail(design: Design, needed: boolean): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!needed) return;
    let active = true;
    const renderer = new LabelRenderer();
    void prepareDesign(design).then(() => {
      if (!active) return;
      setSrc(renderer.draw(design, LIVE_THUMBNAIL_PX).toDataURL('image/png'));
      renderer.dispose();
    });
    return () => {
      active = false;
    };
  }, [design, needed]);
  return src;
}
