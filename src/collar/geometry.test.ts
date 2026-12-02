import { describe, expect, it } from 'vitest';
import { radiusAt } from '../templates/bottles';
import { BOTTLES, bottleShape } from '../templates/catalog';
import { COLLAR_OVERLAP_MM, collarBand, collarPattern } from './geometry';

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
