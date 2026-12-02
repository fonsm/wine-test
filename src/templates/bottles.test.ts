import { describe, expect, it } from 'vitest';
import { DEFAULT_BOTTLE_ID } from '../model/schema';
import { bottleFromParams, bottleParamsSchema, radiusAt } from './bottles';
import bordeaux from './data/bottles/bordeaux-750.json';
import schlegelParams from './data/bottles/schlegel-750.json';
import champagneParams from './data/bottles/champagne-750.json';
import sparklingParams from './data/bottles/sparkling-750.json';
import { loadBottles } from './catalog';
import { ORIGINAL_BORDEAUX_PROFILE } from './testing/bordeauxProfile';
import { BOTTLES, bottleShape } from './catalog';

describe('bottles', () => {
  it('has a shape for the default bottle of new designs', () => {
    expect(bottleShape(DEFAULT_BOTTLE_ID).id).toBe(DEFAULT_BOTTLE_ID);
  });

  it('falls back to the default bottle for unknown ids from files', () => {
    expect(bottleShape('magnum-1500').id).toBe(DEFAULT_BOTTLE_ID);
  });

  for (const bottle of BOTTLES) {
    describe(bottle.id, () => {
      it('has a profile from the bottom centre to the closed top, going upwards', () => {
        const { profile } = bottle;
        expect(profile[0]).toEqual({ r: 0, y: 0 });
        expect(profile.at(-1)).toEqual({ r: 0, y: bottle.heightMm });
        for (let i = 1; i < profile.length; i++) {
          const previous = profile[i - 1];
          const point = profile[i];
          if (!previous || !point) throw new Error('missing point');
          expect(point.y, `point ${String(i)}`).toBeGreaterThanOrEqual(previous.y);
          expect(point.r).toBeGreaterThanOrEqual(0);
        }
      });

      it('is a straight cylinder where labels go', () => {
        const { bottomMm, topMm } = bottle.labelZone;
        expect(topMm).toBeGreaterThan(bottomMm);
        for (let y = bottomMm; y <= topMm; y += 1) {
          expect(radiusAt(bottle, y), `y = ${String(y)}`).toBeCloseTo(bottle.bodyRadiusMm, 6);
        }
      });
    });
  }

  it('Bordeaux 750 ml: about 300 mm high and 76 mm wide', () => {
    const bordeaux = bottleShape('bordeaux-750');
    expect(bordeaux.heightMm).toBe(300);
    expect(bordeaux.bodyRadiusMm * 2).toBe(76);
  });
});

describe('collar positions (every bottle can carry a collar label)', () => {
  for (const bottle of BOTTLES) {
    it(`${bottle.id}: below the capsule, on the neck or shoulder, above the label area`, () => {
      const height = bottle.collar?.heightMm ?? 0;
      expect(height).toBeGreaterThanOrEqual(8);
      expect(height).toBeLessThanOrEqual(25);
      expect(bottle.capsuleBottomMm - height).toBeGreaterThan(bottle.labelZone.topMm + 15);
    });
  }
});

describe('bottle data files', () => {
  it('offers five 750 ml bottles, the default first', () => {
    expect(BOTTLES.map((bottle) => bottle.id)).toEqual([
      'bordeaux-750',
      'burgundy-750',
      'champagne-750',
      'schlegel-750',
      'sparkling-750',
    ]);
  });

  it('keeps the Bordeaux shape exactly as before', () => {
    const { profile } = bottleShape('bordeaux-750');
    expect(profile).toHaveLength(ORIGINAL_BORDEAUX_PROFILE.length);
    profile.forEach((point, index) => {
      const original = ORIGINAL_BORDEAUX_PROFILE[index];
      expect(point.r, `r ${String(index)}`).toBeCloseTo(original?.r ?? NaN, 6);
      expect(point.y, `y ${String(index)}`).toBeCloseTo(original?.y ?? NaN, 6);
    });
  });

  it('has realistic proportions', () => {
    const [bordeaux, burgundy, schlegel, sparkling] = [
      'bordeaux-750',
      'burgundy-750',
      'schlegel-750',
      'sparkling-750',
    ].map(bottleShape);
    if (!bordeaux || !burgundy || !schlegel || !sparkling) throw new Error('bottle missing');
    for (const bottle of BOTTLES) {
      expect(bottle.heightMm).toBeGreaterThanOrEqual(280);
      expect(bottle.heightMm).toBeLessThanOrEqual(360);
      expect(bottle.bodyRadiusMm * 2).toBeGreaterThanOrEqual(70);
      expect(bottle.bodyRadiusMm * 2).toBeLessThanOrEqual(95);
    }
    expect(schlegel.heightMm).toBeGreaterThan(bordeaux.heightMm);
    expect(schlegel.bodyRadiusMm).toBeLessThan(bordeaux.bodyRadiusMm);
    expect(burgundy.bodyRadiusMm).toBeGreaterThan(bordeaux.bodyRadiusMm);
    expect(sparkling.bodyRadiusMm).toBeGreaterThan(burgundy.bodyRadiusMm);
  });
});

describe('bottleParamsSchema', () => {
  const valid = {
    id: 'test-bottle',
    heightMm: 300,
    bodyDiameterMm: 76,
    bodyTopMm: 200,
    neckDiameterMm: 29,
    neckBottomMm: 252,
    shoulderCurve: 0.5,
    labelZone: { bottomMm: 12, topMm: 196 },
    capsuleBottomMm: 262,
    glassColor: '#1f3a24',
    capsuleColor: '#7b1e3a',
  };

  it('accepts a complete bottle', () => {
    expect(bottleParamsSchema.safeParse(valid).success).toBe(true);
  });

  it('accepts an optional collar position (its height) below the capsule', () => {
    const collar = { heightMm: 20 };
    const result = bottleParamsSchema.safeParse({ ...valid, collar });
    expect(result.success).toBe(true);
    if (result.success) expect(bottleFromParams(result.data).collar).toEqual(collar);
    expect(bottleFromParams({ ...valid, id: 'plain' }).collar).toBeNull();
  });

  it.each([
    ['an unknown field', { ...valid, volumeMl: 750 }],
    ['a neck wider than the body', { ...valid, neckDiameterMm: 80 }],
    ['a label zone reaching the shoulder', { ...valid, labelZone: { bottomMm: 12, topMm: 210 } }],
    ['a label zone on the rounded base', { ...valid, labelZone: { bottomMm: 1, topMm: 196 } }],
    ['a shoulder above the neck', { ...valid, bodyTopMm: 260 }],
    ['a neck reaching into the lip', { ...valid, neckBottomMm: 295 }],
    ['a capsule below the shoulder', { ...valid, capsuleBottomMm: 150 }],
    ['a colour that is not #rrggbb', { ...valid, glassColor: 'green' }],
    ['an unknown capsule finish', { ...valid, capsuleFinish: 'glitter' }],
    // The collar's colour is the shopper's (the design), not the bottle's.
    ['a collar with a fixed colour', { ...valid, collar: { heightMm: 20, color: '#f2b632' } }],
    ['a collar of no height', { ...valid, collar: { heightMm: 0 } }],
    ['a shoulder curve above 1', { ...valid, shoulderCurve: 2 }],
  ])('rejects %s', (_, params) => {
    expect(bottleParamsSchema.safeParse(params).success).toBe(false);
  });
});

describe('loadBottles', () => {
  const params = (id: string) => ({
    id,
    heightMm: 300,
    bodyDiameterMm: 76,
    bodyTopMm: 200,
    neckDiameterMm: 29,
    neckBottomMm: 252,
    shoulderCurve: 0.5,
    labelZone: { bottomMm: 12, topMm: 196 },
    capsuleBottomMm: 262,
    glassColor: '#1f3a24',
    capsuleColor: '#7b1e3a',
  });

  it('turns valid files into shapes, sorted by id', () => {
    const bottles = loadBottles({
      './data/bottles/b.json': params('b'),
      './data/bottles/a.json': params('a'),
    });
    expect(bottles.map((bottle) => bottle.id)).toEqual(['a', 'b']);
  });

  it('refuses a file whose id does not match its file name', () => {
    expect(() => loadBottles({ './data/bottles/a.json': params('b') })).toThrow(/a\.json/);
  });

  it('refuses an invalid file and names it', () => {
    expect(() =>
      loadBottles({ './data/bottles/a.json': { ...params('a'), heightMm: 'tall' } }),
    ).toThrow(/a\.json.*heightMm/);
  });
});

describe('narrow bottles (for example typed in a shop admin)', () => {
  const narrow = (bodyDiameterMm: number) => ({
    ...bordeaux,
    bodyDiameterMm,
    neckDiameterMm: bodyDiameterMm / 2,
  });

  it('rejects a body too narrow for the rounded base edge (it would get a negative radius)', () => {
    for (const diameter of [2, 6, 8]) {
      const result = bottleParamsSchema.safeParse(narrow(diameter));
      expect(result.success, `${String(diameter)} mm`).toBe(false);
      expect(result.error?.issues.map((issue) => issue.path.join('.'))).toContain('bodyDiameterMm');
    }
  });

  it('accepts the narrowest valid body, and its outline never has a negative radius', () => {
    const result = bottleParamsSchema.safeParse(narrow(8.2));
    expect(result.success).toBe(true);
    if (!result.success) return;
    for (const point of bottleFromParams(result.data).profile) {
      expect(point.r).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('a measured outline (from a technical drawing)', () => {
  const params = {
    id: 'measured',
    heightMm: 300,
    bodyDiameterMm: 76,
    bodyTopMm: 200,
    neckDiameterMm: 29,
    neckBottomMm: 252,
    shoulderCurve: 0.5,
    labelZone: { bottomMm: 12, topMm: 196 },
    capsuleBottomMm: 262,
    glassColor: '#1f3a24',
    capsuleColor: '#7b1e3a',
  };
  const outline = [
    { r: 33, y: 0 },
    { r: 38, y: 6 },
    { r: 38, y: 200 },
    { r: 15, y: 250 },
    { r: 15, y: 299 },
    { r: 14, y: 300 },
  ];

  it('is used as the bottle outline, closed at the bottom and top centre', () => {
    const result = bottleParamsSchema.safeParse({ ...params, outline });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(bottleFromParams(result.data).profile).toEqual([
      { r: 0, y: 0 },
      ...outline,
      { r: 0, y: 300 },
    ]);
  });

  it.each([
    ['not starting at the base', [{ r: 33, y: 2 }, ...outline.slice(1)]],
    ['not reaching the top', outline.slice(0, -1)],
    ['going down', [outline[0], { r: 38, y: 210 }, ...outline.slice(2)]],
    ['too few points', outline.slice(0, 1)],
    [
      'not straight where labels go',
      [outline[0], { r: 38, y: 6 }, { r: 36, y: 100 }, ...outline.slice(2)],
    ],
    ['a negative radius', [{ r: -1, y: 0 }, ...outline.slice(1)]],
  ])('is refused when %s', (_, points) => {
    expect(bottleParamsSchema.safeParse({ ...params, outline: points }).success).toBe(false);
  });
});

describe("Schlegel 750 ml, as in the glass maker's technical drawing", () => {
  const schlegel = bottleShape('schlegel-750');
  const diameterAt = (y: number) => 2 * radiusAt(schlegel, y);

  it('has a measured outline', () => {
    expect('outline' in schlegelParams).toBe(true);
  });

  it('is 327.5 mm high and 75.5 mm wide', () => {
    expect(schlegel.heightMm).toBe(327.5);
    expect(schlegel.bodyRadiusMm * 2).toBe(75.5);
  });

  it('has the label area of the drawing: 14.5 mm to 129.2 mm above the base', () => {
    expect(schlegel.labelZone).toEqual({ bottomMm: 14.5, topMm: 129.2 });
  });

  it('narrows evenly from the body to the neck ring (29.6 mm) below the cap', () => {
    // Read from the drawing: about 70 mm wide at 170 mm, 45 mm at 210 mm, 31 mm at 265 mm.
    expect(diameterAt(170)).toBeCloseTo(66.5, -0.5);
    expect(diameterAt(210)).toBeCloseTo(46, -0.5);
    expect(diameterAt(268)).toBeCloseTo(30, -0.3);
    for (let y = 130; y < 272; y += 2) {
      expect(diameterAt(y + 2), `y = ${String(y)}`).toBeLessThanOrEqual(diameterAt(y) + 0.05);
    }
  });

  it('has a rounded base that stands on about 62 mm', () => {
    expect(diameterAt(0)).toBeGreaterThan(60);
    expect(diameterAt(0)).toBeLessThan(68);
  });

  it('has a screw cap shaped like the photo: a narrower rounded top above a wider band', () => {
    const top = schlegel.heightMm;
    const skirt = diameterAt(top - 30);
    const band = diameterAt(top - 12);
    const topPart = diameterAt(top - 3);
    expect(band).toBeGreaterThan(skirt + 0.4);
    expect(topPart).toBeLessThan(skirt - 1);
    // The top edge is rounded, not a sharp corner.
    expect(diameterAt(top - 0.5)).toBeLessThan(topPart - 0.5);
    expect(diameterAt(top - 0.5)).toBeGreaterThan(topPart - 4);
  });

  it('has its capsule (screw cap) from the neck ring up', () => {
    expect(schlegel.capsuleBottomMm).toBeCloseTo(273, 0);
  });
});

describe("Sparkling 750 ml, as in the glass maker's technical drawing (Sangina S-2)", () => {
  const sparkling = bottleShape('sparkling-750');
  const diameterAt = (y: number) => 2 * radiusAt(sparkling, y);
  /** The glass is 297.6 mm high; the cork and its foil stand above it. */
  const GLASS_TOP = 297.6;

  it('has a measured outline', () => {
    expect('outline' in sparklingParams).toBe(true);
  });

  it('is 83.05 mm wide, with the cork and foil about 18 mm above the 297.6 mm glass', () => {
    expect(sparkling.bodyRadiusMm * 2).toBe(83.05);
    expect(sparkling.heightMm - GLASS_TOP).toBeGreaterThan(12);
    expect(sparkling.heightMm - GLASS_TOP).toBeLessThan(25);
  });

  it('has the straight body of the drawing as its label area: 18.6 mm to 127.2 mm', () => {
    expect(sparkling.labelZone).toEqual({ bottomMm: 18.6, topMm: 127.2 });
  });

  it('stands on 77.6 mm, rounded up into the body', () => {
    expect(diameterAt(0)).toBeCloseTo(77.6, 0);
    expect(diameterAt(3)).toBeGreaterThan(80);
  });

  it('narrows from the body to the 29.8 mm neck, without getting wider on the way', () => {
    // The drawing: a straight neck from 250.9 mm up to the rim.
    for (const y of [252, 265, 278]) expect(diameterAt(y)).toBeCloseTo(29.8, -0.3);
    for (let y = 128; y < 270; y += 2) {
      expect(diameterAt(y + 2), `y = ${String(y)}`).toBeLessThanOrEqual(diameterAt(y) + 0.05);
    }
  });

  it('has a shiny metal foil, unlike the satin capsules of the other bottles', () => {
    expect(sparkling.capsuleFinish).toBe('foil');
    expect(bottleShape('schlegel-750').capsuleFinish).toBe('satin');
  });

  it('has a foil like the photo: from the shoulder up, a wider ring over the rim, a rounded top', () => {
    expect(sparkling.capsuleBottomMm).toBeGreaterThan(205);
    expect(sparkling.capsuleBottomMm).toBeLessThan(235);
    const neck = diameterAt(275);
    const ring = diameterAt(GLASS_TOP - 8);
    const cork = diameterAt(GLASS_TOP + 8);
    expect(ring).toBeGreaterThan(neck + 2);
    expect(cork).toBeLessThan(ring);
    expect(diameterAt(sparkling.heightMm - 0.3)).toBeLessThan(cork - 3);
  });
});

describe("Champagne 750 ml, as in the glass maker's technical drawing (Saverglass Champenoise Standard)", () => {
  const champagne = bottleShape('champagne-750');
  const diameterAt = (y: number) => 2 * radiusAt(champagne, y);

  it('has a measured outline: 88.4 mm wide, 300 mm of glass and the cork about 25 mm above', () => {
    expect('outline' in champagneParams).toBe(true);
    expect(champagne.bodyRadiusMm * 2).toBe(88.4);
    expect(champagne.heightMm - 300).toBeGreaterThan(18);
    expect(champagne.heightMm - 300).toBeLessThan(30);
  });

  it('stands on 73 mm, and has the 29 mm neck under the rim', () => {
    expect(diameterAt(0)).toBeCloseTo(73, -0.3);
    expect(diameterAt(270)).toBeCloseTo(29.5, -0.3);
  });

  it('narrows in one long cone from the body up to the cork, unlike the Sekt bottle', () => {
    for (let y = champagne.labelZone.topMm; y < champagne.capsuleBottomMm + 40; y += 2) {
      expect(diameterAt(y + 2), `y = ${String(y)}`).toBeLessThanOrEqual(diameterAt(y) + 0.05);
    }
    // No straight neck as on the Sekt bottle: it keeps narrowing under the foil.
    const foilBottom = champagne.capsuleBottomMm;
    expect(diameterAt(foilBottom) - diameterAt(foilBottom + 40)).toBeGreaterThan(6);
  });

  it('has a long foil over the whole neck, down to where the bottle widens', () => {
    const foilLength = champagne.heightMm - champagne.capsuleBottomMm;
    expect(foilLength).toBeGreaterThan(80);
    expect(foilLength).toBeLessThan(100);
    // It ends where the bottle is clearly wider than the neck (36.8 mm in the photo).
    expect(diameterAt(champagne.capsuleBottomMm)).toBeGreaterThan(34);
  });

  it('has a shiny metal foil and dark green glass', () => {
    expect(champagne.capsuleFinish).toBe('foil');
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) =>
      parseInt(champagne.glassColor.slice(at, at + 2), 16),
    );
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(b);
    expect(Math.max(r, g, b)).toBeLessThan(80);
  });

  it('has a collar position about 22 mm high below the foil, as in the photo', () => {
    expect(champagne.collar?.heightMm).toBeGreaterThan(18);
    expect(champagne.collar?.heightMm).toBeLessThan(26);
    // Above the label area, so it never covers the shopper's label.
    const collarBottom = champagne.capsuleBottomMm - (champagne.collar?.heightMm ?? 0);
    expect(collarBottom).toBeGreaterThan(champagne.labelZone.topMm + 20);
  });

  it('has its straight body as the label area', () => {
    for (let y = champagne.labelZone.bottomMm; y <= champagne.labelZone.topMm; y += 1) {
      expect(radiusAt(champagne, y)).toBeCloseTo(champagne.bodyRadiusMm, 6);
    }
    expect(champagne.labelZone.topMm - champagne.labelZone.bottomMm).toBeGreaterThan(90);
  });
});
