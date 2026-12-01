// What the bottle reflects: a small photo studio, built in code (no image files, nothing
// loaded). A dark room with two tall softboxes in front of the bottle, left and right, and a
// soft light from above. On glass this gives what makes a studio bottle photo look real: dark
// edges and long, bright vertical highlight stripes. The viewer turns it into the environment
// map (PMREMGenerator.fromScene renders it from the centre; distances are within its range).
import { Color, Mesh, MeshBasicMaterial, PlaneGeometry, Scene } from 'three';

/** The room: almost black, so the glass edges reflect dark. */
const ROOM_COLOR = new Color(0.012, 0.012, 0.012);

interface Softbox {
  /** Direction around the bottle in degrees: 0 is the camera's start side (+z), negative left. */
  angleDeg: number;
  /** Height of the light's centre (the bottle's middle is at 0). */
  y: number;
  width: number;
  height: number;
  /** Brightness (linear; above 1 is brighter than white). */
  intensity: number;
  distance: number;
}

const SOFTBOXES: readonly Softbox[] = [
  // The main light, front left: the brightest stripe.
  { angleDeg: -50, y: 0, width: 4, height: 28, intensity: 8, distance: 20 },
  // A weaker strip on the right, for the second, thinner stripe.
  { angleDeg: 65, y: 0, width: 2.5, height: 28, intensity: 4, distance: 20 },
  // Soft light from above and a little behind, for the shoulder and the cap.
  { angleDeg: 0, y: 18, width: 14, height: 14, intensity: 1.5, distance: 6 },
];

export class Studio extends Scene {
  constructor() {
    super();
    this.background = ROOM_COLOR.clone();
    for (const box of SOFTBOXES) {
      const angle = (box.angleDeg * Math.PI) / 180;
      const light = new Mesh(
        new PlaneGeometry(box.width, box.height),
        new MeshBasicMaterial({ color: new Color(1, 1, 1).multiplyScalar(box.intensity) }),
      );
      light.position.set(Math.sin(angle) * box.distance, box.y, Math.cos(angle) * box.distance);
      light.lookAt(0, 0, 0);
      this.add(light);
    }
  }

  override dispose(): void {
    for (const child of this.children) {
      if (child instanceof Mesh) {
        (child.geometry as PlaneGeometry).dispose();
        (child.material as MeshBasicMaterial).dispose();
      }
    }
  }
}

export function createStudio(): Studio {
  return new Studio();
}
