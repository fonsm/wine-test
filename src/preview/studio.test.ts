import { Color, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createStudio } from './studio';

const luminance = (color: Color) => 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;

function panels() {
  const studio = createStudio();
  const lights = studio.children.filter(
    (child): child is Mesh<PlaneGeometry, MeshBasicMaterial> =>
      child instanceof Mesh && child.geometry instanceof PlaneGeometry,
  );
  return { studio, lights };
}

describe('createStudio (what the bottle reflects, like a photo studio)', () => {
  it('is a dark room, so the glass edges reflect dark like in a studio photo', () => {
    const { studio } = panels();
    expect(studio.background).toBeInstanceOf(Color);
    expect(luminance(studio.background as Color)).toBeLessThan(0.05);
  });

  it('has a tall softbox on each side in front of the bottle, for vertical highlight stripes', () => {
    const { lights } = panels();
    const strips = lights.filter((light) => {
      const { width, height } = light.geometry.parameters;
      return height >= 3 * width;
    });
    const front = strips.filter((light) => light.position.z > 0);
    expect(front.some((light) => light.position.x < 0)).toBe(true);
    expect(front.some((light) => light.position.x > 0)).toBe(true);
  });

  it('lights are much brighter than the room and face the bottle', () => {
    const { studio, lights } = panels();
    expect(lights.length).toBeGreaterThanOrEqual(3);
    for (const light of lights) {
      expect(luminance(light.material.color)).toBeGreaterThan(
        20 * luminance(studio.background as Color),
      );
      // The plane's front (its +z normal) points at the centre.
      const normal = new Vector3(0, 0, 1).applyQuaternion(light.quaternion);
      const towardsCentre = light.position.clone().negate().normalize();
      expect(normal.dot(towardsCentre)).toBeGreaterThan(0.9);
    }
  });

  it('frees its geometries and materials', () => {
    const { studio, lights } = panels();
    let disposed = 0;
    for (const light of lights) {
      light.geometry.addEventListener('dispose', () => (disposed += 1));
      light.material.addEventListener('dispose', () => (disposed += 1));
    }
    studio.dispose();
    expect(disposed).toBe(lights.length * 2);
  });
});
