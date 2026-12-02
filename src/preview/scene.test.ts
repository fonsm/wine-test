import {
  CylinderGeometry,
  LatheGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  ShaderLib,
  Texture,
} from 'three';
import { describe, expect, it } from 'vitest';
import { bottleShape } from '../templates/catalog';
import { createBottleScene, type LabelImage } from './scene';
import { labelWrap } from './wrap';

const bottle = bottleShape('bordeaux-750');
const fakeCanvas = (width: number, height: number) => ({ width, height }) as unknown as LabelImage;

function disposeSpy(target: { addEventListener(type: 'dispose', listener: () => void): void }) {
  const spy = { disposed: false };
  target.addEventListener('dispose', () => {
    spy.disposed = true;
  });
  return spy;
}

describe('createBottleScene', () => {
  it('turns the bottle outline into a lathe geometry, label hidden until there is one', () => {
    const view = createBottleScene(bottle);
    expect(view.glass.geometry).toBeInstanceOf(LatheGeometry);
    expect(view.label.visible).toBe(false);
  });

  it('wraps the label image around the bottle as a cylinder segment', () => {
    const view = createBottleScene(bottle);
    const canvas = fakeCanvas(768, 1024);
    const size = { widthMm: 90, heightMm: 120 };
    view.setLabel(canvas, size);

    const wrap = labelWrap(size, bottle);
    const geometry = view.label.geometry;
    if (!(geometry instanceof CylinderGeometry)) throw new Error('expected a cylinder segment');
    expect(geometry.parameters).toMatchObject({
      radiusTop: wrap.radiusMm,
      radiusBottom: wrap.radiusMm,
      height: wrap.heightMm,
      openEnded: true,
      thetaStart: wrap.thetaStart,
      thetaLength: wrap.thetaLength,
    });
    expect(view.label.position.y).toBe(wrap.centerYMm);
    expect(view.label.visible).toBe(true);

    const texture = view.labelTexture();
    expect(texture?.image).toBe(canvas);
    expect(texture?.colorSpace).toBe(SRGBColorSpace);
  });

  it('uses the anisotropy the renderer allows, for a sharp label near the sides', () => {
    const view = createBottleScene(bottle, { anisotropy: 8 });
    view.setLabel(fakeCanvas(768, 1024), { widthMm: 90, heightMm: 120 });
    expect(view.labelTexture()?.anisotropy).toBe(8);
  });

  it('reflects the surroundings in the glass more than in the paper label', () => {
    const view = createBottleScene(bottle);
    const environment = new Texture();
    view.setEnvironment(environment);
    const materials = view.meshes.map((mesh) => mesh.material);
    expect(materials.every((material) => material.envMap === environment)).toBe(true);
    const label = view.label.material;
    const glass = view.glass.material;
    expect(label.envMapIntensity).toBeLessThan(glass.envMapIntensity);
    // scene.environment would ignore the per-material intensity.
    expect(view.scene.environment).toBeNull();
  });

  it('shows only the middle of a label that is too wide to wrap once', () => {
    const view = createBottleScene(bottle);
    const size = { widthMm: 300, heightMm: 100 };
    view.setLabel(fakeCanvas(1024, 341), size);
    const { uv } = labelWrap(size, bottle);
    const texture = view.labelTexture();
    expect(texture?.repeat.x).toBeCloseTo(uv.repeatX, 12);
    expect(texture?.offset.x).toBeCloseTo(uv.offsetX, 12);
  });

  it('glass glows from the light shining through it, most in the middle', () => {
    const glass = createBottleScene(bottle).glass.material;
    expect(glass.emissive.getHex()).not.toBe(0);
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.physical.vertexShader,
      fragmentShader: ShaderLib.physical.fragmentShader,
    };
    glass.onBeforeCompile(shader as never, {} as never);
    // The glow follows the viewing angle: full where the glass faces the viewer.
    const glow = shader.fragmentShader.indexOf('throughGlass');
    expect(glow).toBeGreaterThan(shader.fragmentShader.indexOf('#include <emissivemap_fragment>'));
  });

  it('a metal foil capsule is shiny metal', () => {
    const foil = createBottleScene(bottleShape('sparkling-750'), {
      loadTexture: () => new Texture(),
    }).meshes[1]?.material;
    expect(foil?.metalness).toBeGreaterThan(0.7);
    expect(foil?.roughness).toBeLessThan(0.4);
  });

  describe('a metal foil (sparkling wine): smooth sleeve, crumpled over the cork', () => {
    const sparkling = bottleShape('sparkling-750');
    const textures: { url: string; texture: Texture }[] = [];
    const loadTexture = (url: string) => {
      const texture = new Texture();
      textures.push({ url, texture });
      return texture;
    };
    const view = createBottleScene(sparkling, { loadTexture });
    const foilParts = view.meshes.filter((mesh) => mesh.material.metalness > 0.5);
    const heights = (mesh: (typeof foilParts)[number]) => {
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox;
      return [box?.min.y ?? NaN, box?.max.y ?? NaN];
    };

    it('has two foil parts: the smooth sleeve below the crumpled top', () => {
      expect(foilParts).toHaveLength(2);
      const [sleeve, top] = foilParts;
      if (!sleeve || !top) throw new Error('foil parts missing');
      expect(sleeve.material.normalMap).toBeNull();
      expect(top.material.normalMap).toBe(textures[0]?.texture);
      const [sleeveBottom = 0, sleeveTop = 0] = heights(sleeve);
      const [topBottom = 0, topTop = 0] = heights(top);
      expect(sleeveBottom).toBeCloseTo(sparkling.capsuleBottomMm, 0);
      expect(topBottom).toBeCloseTo(sleeveTop, 3);
      expect(topTop).toBeGreaterThanOrEqual(sparkling.heightMm);
      // The crumpled part covers the cork and the rim: the top 30 to 40 mm.
      expect(topTop - topBottom).toBeGreaterThan(30);
      expect(topTop - topBottom).toBeLessThan(40);
    });

    it("uses the photo-based foil texture, one of the app's own files, repeated all around", () => {
      expect(textures).toHaveLength(1);
      expect(textures[0]?.url).toMatch(/foil-normal.*\.jpg$/);
      expect(textures[0]?.texture.wrapS).toBe(RepeatWrapping);
      expect(textures[0]?.texture.wrapT).toBe(RepeatWrapping);
    });

    it('frees the texture', () => {
      const texture = textures[0]?.texture;
      if (!texture) throw new Error('no texture');
      const spy = disposeSpy(texture);
      view.dispose();
      expect(spy.disposed).toBe(true);
    });
  });

  it('a satin capsule (a screw cap) is one smooth part and loads no texture', () => {
    let loaded = 0;
    const view = createBottleScene(bottleShape('schlegel-750'), {
      loadTexture: () => {
        loaded += 1;
        return new Texture();
      },
    });
    expect(loaded).toBe(0);
    expect(view.meshes.every((mesh) => mesh.material.normalMap === null)).toBe(true);
  });

  it('deep glass glows in its own colour, not paled towards grey', () => {
    const saturation = (bottleId: string) => {
      const glow = createBottleScene(bottleShape(bottleId), {
        loadTexture: () => new Texture(),
      }).glass.material.emissive;
      const hsl = { h: 0, s: 0, l: 0 };
      glow.getHSL(hsl);
      return hsl.s;
    };
    expect(bottleShape('champagne-750').glassGlow).toBe('deep');
    expect(bottleShape('schlegel-750').glassGlow).toBe('pale');
    expect(saturation('champagne-750')).toBeGreaterThan(0.5);
    expect(saturation('champagne-750')).toBeGreaterThan(saturation('schlegel-750') + 0.15);
  });

  it("shows the shopper's collar picture on the band, its middle on the front", () => {
    const view = createBottleScene(bottleShape('champagne-750'), {
      loadTexture: () => new Texture(),
    });
    const picture = fakeCanvas(1024, 128);
    view.setCollar(picture);
    const collar = view.collar;
    if (!collar) throw new Error('no collar');
    expect(collar.visible).toBe(true);
    const map = collar.material.map;
    expect(map?.image).toBe(picture);
    expect(map?.colorSpace).toBe(SRGBColorSpace);
    // The picture's middle (u = 0.5) on the front of the bottle (u = 0 of the band).
    expect(map?.offset.x).toBe(0.5);
    expect(map?.wrapS).toBe(RepeatWrapping);
    // Texture rows by height, bottom to top of the band.
    const uv = collar.geometry.getAttribute('uv');
    const vs = Array.from({ length: uv.count }, (_, i) => uv.getY(i));
    expect(Math.min(...vs)).toBeCloseTo(0, 6);
    expect(Math.max(...vs)).toBeCloseTo(1, 6);

    const spy = disposeSpy(map as Texture);
    view.setCollar(null);
    expect(collar.visible).toBe(false);
    expect(spy.disposed).toBe(true);
  });

  it('has a matt paper collar band below the capsule, hidden until the shopper switches it on', () => {
    const champagne = bottleShape('champagne-750');
    const view = createBottleScene(champagne, { loadTexture: () => new Texture() });
    const collar = view.collar;
    if (!collar || !champagne.collar) throw new Error('no collar');
    expect(collar.visible).toBe(false);
    expect(collar.material.metalness).toBe(0);
    collar.geometry.computeBoundingBox();
    const box = collar.geometry.boundingBox;
    expect(box?.max.y).toBeGreaterThan(champagne.capsuleBottomMm);
    expect(box?.min.y).toBeCloseTo(champagne.capsuleBottomMm - champagne.collar.heightMm, 1);
    expect(view.meshes).toContain(collar);
  });

  it('the capsule shows its own colour in the dark studio, not mostly reflections', () => {
    const capsule = createBottleScene(bottle).meshes[1]?.material;
    expect(capsule?.metalness).toBeLessThan(0.5);
  });

  it('re-uploads the same texture and keeps the geometry after an edit', () => {
    const view = createBottleScene(bottle);
    const canvas = fakeCanvas(768, 1024);
    const size = { widthMm: 90, heightMm: 120 };
    view.setLabel(canvas, size);
    const texture = view.labelTexture();
    const geometry = view.label.geometry;
    const version = texture?.version ?? 0;

    view.setLabel(canvas, { ...size });
    expect(view.labelTexture()).toBe(texture);
    expect(texture?.version).toBeGreaterThan(version);
    expect(view.label.geometry).toBe(geometry);
  });

  it('disposes the old geometry and texture when the label size changes', () => {
    const view = createBottleScene(bottle);
    view.setLabel(fakeCanvas(768, 1024), { widthMm: 90, heightMm: 120 });
    const oldGeometry = disposeSpy(view.label.geometry);
    const oldTexture = view.labelTexture();
    if (!oldTexture) throw new Error('no texture');
    const oldTextureSpy = disposeSpy(oldTexture);

    // The renderer reuses its canvas, but at a new size.
    view.setLabel(fakeCanvas(1024, 1024), { widthMm: 100, heightMm: 100 });
    expect(oldGeometry.disposed).toBe(true);
    expect(oldTextureSpy.disposed).toBe(true);
    expect(view.labelTexture()).not.toBe(oldTexture);
  });

  it('disposes every geometry, material and texture', () => {
    const view = createBottleScene(bottle);
    view.setLabel(fakeCanvas(768, 1024), { widthMm: 90, heightMm: 120 });
    const spies: { disposed: boolean }[] = [];
    expect(view.meshes.every((mesh) => mesh.parent === view.scene)).toBe(true);
    for (const mesh of view.meshes) {
      spies.push(disposeSpy(mesh.geometry), disposeSpy(mesh.material));
    }
    const texture = view.labelTexture();
    if (!texture) throw new Error('no texture');
    spies.push(disposeSpy(texture));
    // Glass, capsule, label and collar band: a geometry and a material each, plus the label
    // texture.
    expect(spies.length).toBe(9);

    view.dispose();
    expect(spies.every((spy) => spy.disposed)).toBe(true);
    expect(view.labelTexture()).toBeNull();
  });
});
