import { describe, expect, it } from 'vitest';
import { radiusAt } from '../templates/bottles';
import { BOTTLES, bottleShape } from '../templates/catalog';
import {
  COLLAR_OVERLAP_MM,
  MAX_COLLAR_HEIGHT_MM,
  MIN_COLLAR_HEIGHT_MM,
  collarBand,
  collarPattern,
  maxCollarHeightMm,
  patternOutline,
} from './geometry';

describe('collarBand (where the collar label sits on the bottle)', () => {
  it('lies just below the capsule and covers its lower edge', () => {
    for (const bottle of BOTTLES) {
      const band = collarBand(bottle);
      if (!band || !bottle.collar) throw new Error(`${bottle.id}: no collar`);
      expect(band.topMm).toBeGreaterThan(bottle.capsuleBottomMm);
      expect(band.topMm - band.bottomMm).toBeCloseTo(
        bottle.collar.heightMm + (band.topMm - bottle.capsuleBottomMm),
        6,
      );
      // Just outside the glass, at both edges.
      expect(band.bottomRadiusMm).toBeGreaterThan(radiusAt(bottle, band.bottomMm));
      expect(band.bottomRadiusMm - radiusAt(bottle, band.bottomMm)).toBeLessThan(1.5);
    }
  });

  it('is null for a bottle without a collar position', () => {
    expect(collarBand({ ...bottleShape('bordeaux-750'), collar: null })).toBeNull();
  });
});

describe('collarPattern (the flat shape that is printed and cut)', () => {
  it('is a straight strip on a cylindrical neck (Bordeaux)', () => {
    const band = collarBand(bottleShape('bordeaux-750'));
    if (!band) throw new Error('no band');
    const pattern = collarPattern(band);
    expect(pattern.kind).toBe('strip');
    if (pattern.kind !== 'strip') return;
    // Once around the neck, plus an overlap at the back.
    expect(pattern.widthMm).toBeCloseTo(2 * Math.PI * band.bottomRadiusMm + COLLAR_OVERLAP_MM, 6);
    expect(pattern.heightMm).toBeCloseTo(band.topMm - band.bottomMm, 6);
  });

  it('is a curved band (a ring segment) on a cone (Champagne), so it lies flat', () => {
    const band = collarBand(bottleShape('champagne-750'));
    if (!band) throw new Error('no band');
    const pattern = collarPattern(band);
    expect(pattern.kind).toBe('arc');
    if (pattern.kind !== 'arc') return;
    const { outerRadiusMm, innerRadiusMm, angle } = pattern;
    // Its bottom edge wraps the wider bottom of the band, its top edge the narrower top.
    const overlapAngle = COLLAR_OVERLAP_MM / ((outerRadiusMm + innerRadiusMm) / 2);
    expect(outerRadiusMm * (angle - overlapAngle)).toBeCloseTo(
      2 * Math.PI * band.bottomRadiusMm,
      3,
    );
    expect(innerRadiusMm * (angle - overlapAngle)).toBeCloseTo(2 * Math.PI * band.topRadiusMm, 3);
    // As wide as the band is long on the cone's surface.
    const slant = Math.hypot(band.bottomRadiusMm - band.topRadiusMm, band.topMm - band.bottomMm);
    expect(outerRadiusMm - innerRadiusMm).toBeCloseTo(slant, 6);
    expect(angle).toBeGreaterThan(0);
    expect(angle).toBeLessThan(2 * Math.PI);
  });

  it('gives the size of the shape, for the PDF page', () => {
    for (const bottle of BOTTLES) {
      const band = collarBand(bottle);
      if (!band) continue;
      const { widthMm, heightMm } = collarPattern(band);
      expect(widthMm).toBeGreaterThan(2 * Math.PI * band.topRadiusMm * 0.6);
      expect(heightMm).toBeGreaterThanOrEqual(band.topMm - band.bottomMm - 0.01);
      // Fits on A4 landscape with crop marks.
      expect(widthMm).toBeLessThan(270);
    }
  });
});

describe('patternOutline (the cut line, or with bleed the printed area)', () => {
  const bounds = (points: { x: number; y: number }[]) => ({
    width: Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x)),
    height: Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y)),
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
  });

  it("is the strip's rectangle, its top-left at 0, 0; grown by the bleed on all sides", () => {
    const band = collarBand(bottleShape('bordeaux-750'));
    if (!band) throw new Error('no band');
    const pattern = collarPattern(band);
    const cut = bounds(patternOutline(pattern, 0));
    expect(cut).toEqual({ width: pattern.widthMm, height: pattern.heightMm, minX: 0, minY: 0 });
    const bleed = bounds(patternOutline(pattern, 3));
    expect(bleed.width).toBeCloseTo(pattern.widthMm + 6, 6);
    expect(bleed.height).toBeCloseTo(pattern.heightMm + 6, 6);
    expect(bleed.minX).toBeCloseTo(-3, 6);
  });

  it("is the ring segment's outline, in its bounding box from 0, 0; grown by the bleed", () => {
    const band = collarBand(bottleShape('champagne-750'));
    if (!band) throw new Error('no band');
    const pattern = collarPattern(band);
    if (pattern.kind !== 'arc') throw new Error('not an arc');
    const cut = bounds(patternOutline(pattern, 0));
    expect(cut.width).toBeCloseTo(pattern.widthMm, 3);
    expect(cut.height).toBeCloseTo(pattern.heightMm, 3);
    expect(cut.minX).toBeCloseTo(0, 6);
    expect(cut.minY).toBeCloseTo(0, 6);
    // Every point lies on the shape's edge: on one of the two arcs or the two straight ends.
    const apex = {
      x: pattern.widthMm / 2,
      y: -pattern.innerRadiusMm * Math.cos(pattern.angle / 2),
    };
    for (const point of patternOutline(pattern, 0)) {
      const distance = Math.hypot(point.x - apex.x, point.y - apex.y);
      expect(distance).toBeGreaterThanOrEqual(pattern.innerRadiusMm - 1e-6);
      expect(distance).toBeLessThanOrEqual(pattern.outerRadiusMm + 1e-6);
    }
    const bleed = bounds(patternOutline(pattern, 3));
    expect(bleed.width).toBeGreaterThan(cut.width + 5.9);
    expect(bleed.height).toBeGreaterThan(cut.height + 5.9);
  });
});

describe('maxCollarHeightMm (how high a collar can be on this bottle and still lie flat)', () => {
  it('allows every built-in height', () => {
    for (const bottle of BOTTLES) {
      expect(maxCollarHeightMm(bottle), bottle.id).toBeGreaterThanOrEqual(
        bottle.collar?.heightMm ?? 0,
      );
    }
  });

  it('allows more on a long, even cone (Champagne) than on a short straight neck (Bordeaux)', () => {
    expect(maxCollarHeightMm(bottleShape('champagne-750'))).toBeGreaterThan(30);
    expect(maxCollarHeightMm(bottleShape('bordeaux-750'))).toBeLessThan(20);
  });

  it('keeps the band where it is a straight strip or a cone: within 0.8 mm of a straight line', () => {
    for (const bottle of BOTTLES) {
      const height = maxCollarHeightMm(bottle);
      const band = collarBand({ ...bottle, collar: { heightMm: height } });
      if (!band) throw new Error('no band');
      for (let step = 0; step <= 20; step++) {
        const y = band.bottomMm + ((band.topMm - band.bottomMm) * step) / 20;
        const line = band.bottomRadiusMm + ((band.topRadiusMm - band.bottomRadiusMm) * step) / 20;
        expect(
          Math.abs(radiusAt(bottle, y) + 0.7 - line),
          `${bottle.id} y ${String(y)}`,
        ).toBeLessThanOrEqual(0.8 + 1e-6);
      }
      // And above the label area.
      expect(bottle.capsuleBottomMm - height).toBeGreaterThan(bottle.labelZone.topMm + 15);
    }
  });

  it('is between 8 mm and 50 mm (higher, a band would cover the shoulder)', () => {
    expect(MIN_COLLAR_HEIGHT_MM).toBe(8);
    expect(MAX_COLLAR_HEIGHT_MM).toBe(50);
    expect(maxCollarHeightMm(bottleShape('sparkling-750'))).toBe(50);
  });
});
