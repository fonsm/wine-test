// Curved text: the circle arc a text runs along (an SVG path for Konva.TextPath), in the
// element's own box. A positive curve arches upward (letters on the outside, like a seal), a
// negative one bends downward like a smile (letters on the inside). The curve is the angle the
// arc spans: up to a half circle the arc runs from one side of the box to the other; beyond
// that the circle is as wide as the box, and 360° closes it. The line is centred vertically.

/** Approximate share of the font size above and below the baseline. */
const ASCENT = 0.8;
const DESCENT = 0.2;

export interface CurvedTextPath {
  /** SVG path data: two arcs, start → middle → end, drawn left to right. */
  data: string;
  /** Top and bottom of the curved line with its letters (approximate), in the box. */
  top: number;
  bottom: number;
}

const num = (value: number) => String(Number(value.toFixed(3)));

export function curvedTextPath({
  width,
  height,
  curveDeg,
  fontSize,
}: {
  width: number;
  height: number;
  curveDeg: number;
  fontSize: number;
}): CurvedTextPath {
  const angle = (Math.min(Math.abs(curveDeg), 360) * Math.PI) / 180;
  const arch = curveDeg > 0;
  const radius = angle <= Math.PI ? width / 2 / Math.sin(angle / 2) : width / 2;
  // How far the ends are from the middle of the line, vertically.
  const sagitta = radius * (1 - Math.cos(angle / 2));
  const ascent = ASCENT * fontSize;
  const descent = DESCENT * fontSize;
  // Beyond a half circle, the letters at the ends point the other way (down for an arch).
  const beyondHalf = angle > Math.PI;

  // The middle of the line: its highest point for an arch, its lowest for a smile.
  let middleY: number;
  let centreY: number;
  let extent: number;
  if (arch) {
    extent = ascent + sagitta + (beyondHalf ? ascent : descent);
    middleY = (height - extent) / 2 + ascent;
    centreY = middleY + radius;
  } else {
    const aboveEnds = beyondHalf ? descent : ascent;
    extent = aboveEnds + sagitta + descent;
    middleY = (height - extent) / 2 + aboveEnds + sagitta;
    centreY = middleY - radius;
  }
  const centreX = width / 2;
  const direction = arch ? -1 : 1;
  const point = (phi: number) =>
    `${num(centreX + radius * Math.sin(phi))} ${num(centreY + direction * radius * Math.cos(phi))}`;
  // Clockwise on screen for an arch (letters outside), anticlockwise for a smile (inside).
  const arc = `A ${num(radius)} ${num(radius)} 0 0 ${arch ? '1' : '0'}`;
  const top = (height - extent) / 2;
  return {
    data: `M ${point(-angle / 2)} ${arc} ${point(0)} ${arc} ${point(angle / 2)}`,
    top,
    bottom: top + extent,
  };
}
