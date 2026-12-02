// The collar label (neck band): where it sits on the bottle and the flat shape that is printed
// and cut. On a cylindrical neck that is a straight strip; on a cone (a Champagne neck) a
// straight strip would crease, so it is a ring segment: the cone's surface rolled out flat.
// Lengths in millimetres. The band is treated as a cone between its two edges.
import { radiusAt, type BottleShape } from '../templates/bottles';

/** The collar covers the capsule's lower edge by this much. */
export const COLLAR_OVER_CAPSULE_MM = 1.5;
/** How far the paper stands off the glass (over the capsule's 0.4 mm). */
export const COLLAR_GAP_MM = 0.7;
/** The ends overlap at the back by this much, so no glass shows between them. */
export const COLLAR_OVERLAP_MM = 5;
/** Edges whose radii differ less than this make a straight strip (a cylinder). */
const CYLINDER_TOLERANCE_MM = 0.3;

export interface CollarBand {
  bottomMm: number;
  topMm: number;
  /** Radius of the paper at its bottom and top edge. */
  bottomRadiusMm: number;
  topRadiusMm: number;
}

export function collarBand(bottle: BottleShape): CollarBand | null {
  if (!bottle.collar) return null;
  const topMm = bottle.capsuleBottomMm + COLLAR_OVER_CAPSULE_MM;
  const bottomMm = bottle.capsuleBottomMm - bottle.collar.heightMm;
  return {
    bottomMm,
    topMm,
    bottomRadiusMm: radiusAt(bottle, bottomMm) + COLLAR_GAP_MM,
    topRadiusMm: radiusAt(bottle, topMm) + COLLAR_GAP_MM,
  };
}

export type CollarPattern =
  | { kind: 'strip'; widthMm: number; heightMm: number }
  | {
      kind: 'arc';
      /** Radius of the long (bottom) and short (top) edge around the cone's tip. */
      outerRadiusMm: number;
      innerRadiusMm: number;
      /** The segment's angle in radians, centred on the vertical. */
      angle: number;
      /** Size of the shape's bounding box. */
      widthMm: number;
      heightMm: number;
    };

export function collarPattern(band: CollarBand): CollarPattern {
  const height = band.topMm - band.bottomMm;
  const wider = Math.max(band.bottomRadiusMm, band.topRadiusMm);
  const narrower = Math.min(band.bottomRadiusMm, band.topRadiusMm);
  if (wider - narrower < CYLINDER_TOLERANCE_MM) {
    return { kind: 'strip', widthMm: 2 * Math.PI * wider + COLLAR_OVERLAP_MM, heightMm: height };
  }
  const slant = Math.hypot(wider - narrower, height);
  const outerRadiusMm = (wider * slant) / (wider - narrower);
  const innerRadiusMm = outerRadiusMm - slant;
  const angle =
    (2 * Math.PI * wider) / outerRadiusMm +
    COLLAR_OVERLAP_MM / ((outerRadiusMm + innerRadiusMm) / 2);
  // The bounding box: the ring segment hangs from the cone's tip, centred on the vertical.
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i <= 64; i++) {
    const phi = -angle / 2 + (angle * i) / 64;
    for (const radius of [outerRadiusMm, innerRadiusMm]) {
      points.push({ x: radius * Math.sin(phi), y: radius * Math.cos(phi) });
    }
  }
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    kind: 'arc',
    outerRadiusMm,
    innerRadiusMm,
    angle,
    widthMm: Math.max(...xs) - Math.min(...xs),
    heightMm: Math.max(...ys) - Math.min(...ys),
  };
}

export interface Point {
  x: number;
  y: number;
}

/** Points on each arc of a ring segment's outline: smooth at print sizes. */
const ARC_STEPS = 96;

/** Where the cone's tip lies, in the coordinates of patternOutline (shape's box from 0, 0). */
export function arcApex(pattern: Extract<CollarPattern, { kind: 'arc' }>): Point {
  const half = pattern.angle / 2;
  // The topmost point of the shape: the inner arc's ends (or its middle past a half circle).
  const top = Math.min(pattern.innerRadiusMm * Math.cos(half), pattern.innerRadiusMm);
  return { x: pattern.widthMm / 2, y: -top };
}

/**
 * The pattern's outline, closed, in mm with y downwards: the cut line (grow 0) with its box at
 * 0, 0, or grown by `growMm` on every side (the bleed). A ring segment hangs from the cone's tip:
 * its long (outer) edge is the collar's bottom, its short (inner) edge the top.
 */
export function patternOutline(pattern: CollarPattern, growMm: number): Point[] {
  if (pattern.kind === 'strip') {
    const [left, top] = [0 - growMm, 0 - growMm];
    const [right, bottom] = [pattern.widthMm + growMm, pattern.heightMm + growMm];
    return [
      { x: left, y: top },
      { x: right, y: top },
      { x: right, y: bottom },
      { x: left, y: bottom },
    ];
  }
  const apex = arcApex(pattern);
  const outer = pattern.outerRadiusMm + growMm;
  const inner = Math.max(pattern.innerRadiusMm - growMm, 0);
  // The straight ends move out by growMm too (measured along the inner edge, the tighter one).
  const half = pattern.angle / 2 + growMm / Math.max(pattern.innerRadiusMm, 1);
  const at = (radius: number, phi: number): Point => ({
    x: apex.x + radius * Math.sin(phi),
    y: apex.y + radius * Math.cos(phi),
  });
  const points: Point[] = [];
  for (let i = 0; i <= ARC_STEPS; i++) points.push(at(outer, -half + (2 * half * i) / ARC_STEPS));
  for (let i = ARC_STEPS; i >= 0; i--) points.push(at(inner, -half + (2 * half * i) / ARC_STEPS));
  return points;
}

/** A collar label narrower than this has no room for text. */
export const MIN_COLLAR_HEIGHT_MM = 8;
/** Higher than this, a band is no longer a collar label (it would cover the shoulder). */
export const MAX_COLLAR_HEIGHT_MM = 50;
/** The most the neck may bulge or bend away from a straight line within the band. */
const FLAT_TOLERANCE_MM = 0.8;
/** The band stays this far above the label area. */
const LABEL_CLEARANCE_MM = 15;
/** Heights are tried in these steps (the shop types whole or half millimetres). */
const HEIGHT_STEP_MM = 0.1;

/** The band lies flat: straight (a strip) or evenly conical (a ring segment) within tolerance. */
function liesFlat(bottle: BottleShape, heightMm: number): boolean {
  const band = collarBand({ ...bottle, collar: { heightMm } });
  if (!band) return false;
  if (bottle.capsuleBottomMm - heightMm <= bottle.labelZone.topMm + LABEL_CLEARANCE_MM)
    return false;
  const samples = 40;
  for (let step = 0; step <= samples; step++) {
    const t = step / samples;
    const y = band.bottomMm + (band.topMm - band.bottomMm) * t;
    const line = band.bottomRadiusMm + (band.topRadiusMm - band.bottomRadiusMm) * t;
    if (Math.abs(radiusAt(bottle, y) + COLLAR_GAP_MM - line) > FLAT_TOLERANCE_MM) return false;
  }
  return true;
}

/**
 * The highest collar label this bottle can take below its capsule and still have it lie flat
 * (the printed shape is a strip or a ring segment) above the label area, in 0.1 mm steps.
 */
export function maxCollarHeightMm(bottle: BottleShape): number {
  // In whole steps, so that the heights are exact (0.1 added up drifts).
  const steps = (mm: number) => Math.round(mm / HEIGHT_STEP_MM);
  let step = steps(MIN_COLLAR_HEIGHT_MM);
  if (!liesFlat(bottle, step * HEIGHT_STEP_MM)) return 0;
  while (step < steps(MAX_COLLAR_HEIGHT_MM) && liesFlat(bottle, (step + 1) * HEIGHT_STEP_MM)) {
    step += 1;
  }
  return Math.round(step * HEIGHT_STEP_MM * 10) / 10;
}
