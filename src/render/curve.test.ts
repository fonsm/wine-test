import { describe, expect, it } from 'vitest';
import { curvedTextPath } from './curve';

/** The points of "M x y A r r 0 0 s x y A r r 0 0 s x y": start, middle, end; radius; sweep. */
function parse(data: string) {
  const n = [...data.matchAll(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)].map((m) => Number(m[0]));
  const [x0, y0, r, , , , sweep, xm, ym, , , , , , x1, y1] = n;
  return { start: { x: x0, y: y0 }, middle: { x: xm, y: ym }, end: { x: x1, y: y1 }, r, sweep };
}

const box = { width: 100, height: 60, fontSize: 10 };

describe('curvedTextPath (the circle arc a curved text runs along)', () => {
  it('a positive curve arches upward: the middle is above both ends, which meet the box sides', () => {
    const { start, middle, end, r, sweep } = parse(curvedTextPath({ ...box, curveDeg: 90 }).data);
    expect(start.x).toBeCloseTo(0);
    expect(end.x).toBeCloseTo(100);
    expect(start.y).toBeCloseTo(end.y ?? NaN);
    expect(middle.x).toBeCloseTo(50);
    expect(middle.y).toBeLessThan(start.y ?? 0);
    // Chord 100 for a quarter circle: r = 50 / sin(45°).
    expect(r).toBeCloseTo(50 / Math.sin(Math.PI / 4));
    // Clockwise on screen, so letters stand on the outside of the arch.
    expect(sweep).toBe(1);
  });

  it('a negative curve bends downward like a smile, letters standing inside', () => {
    const { start, middle, end, sweep } = parse(curvedTextPath({ ...box, curveDeg: -90 }).data);
    expect(start.x).toBeCloseTo(0);
    expect(end.x).toBeCloseTo(100);
    expect(middle.y).toBeGreaterThan(start.y ?? Infinity);
    expect(sweep).toBe(0);
  });

  it('beyond a half circle the circle is as wide as the box; 360° closes the circle', () => {
    const full = parse(curvedTextPath({ ...box, curveDeg: 360 }).data);
    expect(full.r).toBeCloseTo(50);
    expect(full.start.x).toBeCloseTo(50);
    expect(full.end.x).toBeCloseTo(50);
    expect(full.start.y).toBeCloseTo(full.end.y ?? NaN);
    // The text starts and ends at the bottom and passes the top in the middle.
    expect((full.start.y ?? 0) - (full.middle.y ?? 0)).toBeCloseTo(100);
  });

  it('a slight curve has a large radius and stays almost straight', () => {
    const { start, middle, r } = parse(curvedTextPath({ ...box, curveDeg: 10 }).data);
    expect(r).toBeGreaterThan(500);
    expect((start.y ?? 0) - (middle.y ?? 0)).toBeLessThan(5);
  });

  it('centres the curved line, with its letters, in the box', () => {
    for (const curveDeg of [60, -60, 200, -200]) {
      const { top, bottom } = curvedTextPath({ ...box, curveDeg });
      expect((top + bottom) / 2, String(curveDeg)).toBeCloseTo(box.height / 2);
    }
  });
});
