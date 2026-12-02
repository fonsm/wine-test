// The 3D bottle: a lathe geometry from the bottle outline, a capsule over the cork and the
// label as a cylinder segment just outside the glass. No renderer here (see viewer.ts), so this
// also runs in unit tests. Units are millimetres.
import {
  BufferGeometry,
  Color,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  HemisphereLight,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
  Scene,
  Vector2,
} from 'three';
import type { LabelSize } from '../print/geometry';
import { radiusAt, type BottleShape } from '../templates/bottles';
import foilNormalUrl from '../assets/textures/foil-normal.jpg?url';
import { COLLAR_GAP_MM, collarBand } from '../collar/geometry';
import { labelWrap } from './wrap';

/** The rendered label: a canvas the label renderer draws into. */
export type LabelImage = HTMLCanvasElement;

/** Segments around the bottle: smooth outline at preview sizes, cheap on phones. */
const RADIAL_SEGMENTS = 96;
/** How far the capsule (foil) stands out from the glass. */
const CAPSULE_THICKNESS_MM = 0.4;
/**
 * Light shining through the glass (and the wine) from behind, as in a studio photo: a glow in
 * the glass's own colour, strongest where the glass faces the viewer and fading to the edges,
 * where the light crosses more glass.
 */
const GLASS_GLOW = 1.6;
/** The glow is paler than the glass: light through thin glass and a white wine. */
const GLOW_PALE = new Color('#a8a68c');
const GLOW_PALENESS = 0.3;
const DEEP_GLOW_SATURATION = 0.12;
const DEEP_GLOW_LIGHTNESS = 0;
/** Dark glass lets less light through than pale glass. */
const DEEP_GLOW_STRENGTH = 0.6;
/** How fast the glow fades towards the edges (higher: a narrower bright middle). */
const GLASS_GLOW_FALLOFF = 3;

/**
 * The glow's colour. Pale: light through thin glass and a white wine (a Riesling bottle). Deep:
 * dark coloured glass, as on Champagne, glows clearly in its own colour.
 */
function glowColor(color: string, glow: BottleShape['glassGlow']): Color {
  if (glow === 'pale') return new Color(color).lerp(GLOW_PALE, GLOW_PALENESS);
  return new Color(color)
    .offsetHSL(0, DEEP_GLOW_SATURATION, DEEP_GLOW_LIGHTNESS)
    .multiplyScalar(DEEP_GLOW_STRENGTH);
}

function glassMaterial(color: string, glow: BottleShape['glassGlow']): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({
    color,
    emissive: glowColor(color, glow),
    emissiveIntensity: GLASS_GLOW,
    roughness: 0.05,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float throughGlass = pow(abs(dot(normalize(normal), normalize(vViewPosition))), ${GLASS_GLOW_FALLOFF.toFixed(3)});
      totalEmissiveRadiance *= throughGlass;`,
    );
  };
  return material;
}

/** Satin: a painted screw cap or matte capsule. Foil: shiny metal, as on sparkling wine. */
const CAPSULE_FINISH = {
  satin: { roughness: 0.5, metalness: 0.15 },
  foil: { roughness: 0.3, metalness: 0.85 },
} as const;

/** How much of the room reflection the paper label shows (glass and capsule show all). */
const LABEL_REFLECTION = 0.5;

type BottleMesh = Mesh<BufferGeometry, MeshStandardMaterial>;

export interface BottleScene {
  scene: Scene;
  glass: BottleMesh;
  label: BottleMesh;
  /** The collar label (neck band), if the bottle has one. */
  collar: BottleMesh | null;
  /** All meshes (glass, capsule, label). Each owns its geometry and material. */
  meshes: readonly BottleMesh[];
  /** Shows a newly drawn label. Cheap when only the content changed. */
  setLabel(image: LabelImage, size: LabelSize): void;
  /** Shows the collar label's picture on its band (src/collar/render.ts), or hides it (null). */
  setCollar(image: LabelImage | null): void;
  /**
   * Sets the reflected surroundings. Per material, not scene.environment: Three.js ignores a
   * material's envMapIntensity for scene.environment, and the paper must reflect less.
   */
  setEnvironment(texture: Texture | null): void;
  labelTexture(): CanvasTexture | null;
  dispose(): void;
}

function lathe(points: readonly { r: number; y: number }[]): LatheGeometry {
  return new LatheGeometry(
    points.map((point) => new Vector2(point.r, point.y)),
    RADIAL_SEGMENTS,
  );
}

export interface SceneOptions {
  /** Sharper label at a slant (texture anisotropy); the renderer knows the maximum. */
  anisotropy?: number;
  /** Loads one of the app's own texture files (tests pass their own). */
  loadTexture?: (url: string) => Texture;
}

/**
 * The foil over a sparkling wine's cork is crumpled: the top FOIL_CRUMPLED_TOP_MM (the cork
 * and the rim) gets the normal map of real crumpled foil (ambientCG Foil002, CC0; see
 * LICENSES.md); the sleeve below stays smooth, as in a photo.
 */
const FOIL_CRUMPLED_TOP_MM = 34;
/** Size of one texture tile on the foil, in millimetres (the folds' scale in the photo). */
const FOIL_TILE_MM = 48;
/** How strongly the crumples tilt the surface. */
const FOIL_BUMP = 1.4;

function defaultLoadTexture(url: string): Texture {
  return new TextureLoader().load(url);
}

/** Splits an outline at height y: the part below and the part above, both ending at y. */
function splitAt(points: readonly { r: number; y: number }[], y: number) {
  const radius = radiusAt({ profile: points }, y);
  return {
    below: [...points.filter((point) => point.y < y), { r: radius, y }],
    above: [{ r: radius, y }, ...points.filter((point) => point.y > y)],
  };
}

/** Texture coordinates by height in millimetres, so the tiles are evenly sized. */
function textureByHeight(geometry: LatheGeometry, circumferenceMm: number): void {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * circumferenceMm) / FOIL_TILE_MM, position.getY(i) / FOIL_TILE_MM);
  }
  uv.needsUpdate = true;
}

export function createBottleScene(bottle: BottleShape, options: SceneOptions = {}): BottleScene {
  const scene = new Scene();

  const glass = new Mesh(lathe(bottle.profile), glassMaterial(bottle.glassColor, bottle.glassGlow));

  const capsuleProfile = [
    { r: radiusAt(bottle, bottle.capsuleBottomMm), y: bottle.capsuleBottomMm },
    ...bottle.profile.filter((point) => point.y > bottle.capsuleBottomMm),
  ].map((point) => ({ r: point.r === 0 ? 0 : point.r + CAPSULE_THICKNESS_MM, y: point.y }));
  const lastCapsulePoint = capsuleProfile.at(-1);
  if (lastCapsulePoint) lastCapsulePoint.y += CAPSULE_THICKNESS_MM;
  const capsuleMaterial = () =>
    new MeshStandardMaterial({
      color: bottle.capsuleColor,
      ...CAPSULE_FINISH[bottle.capsuleFinish],
    });
  const capsules: BottleMesh[] = [];
  if (bottle.capsuleFinish === 'foil') {
    const { below, above } = splitAt(capsuleProfile, bottle.heightMm - FOIL_CRUMPLED_TOP_MM);
    capsules.push(new Mesh(lathe(below), capsuleMaterial()));
    const crumpled = lathe(above);
    const widest = Math.max(...above.map((point) => point.r));
    textureByHeight(crumpled, 2 * Math.PI * widest);
    const foil = (options.loadTexture ?? defaultLoadTexture)(foilNormalUrl);
    foil.wrapS = RepeatWrapping;
    foil.wrapT = RepeatWrapping;
    const material = capsuleMaterial();
    material.normalMap = foil;
    material.normalScale.set(FOIL_BUMP, FOIL_BUMP);
    capsules.push(new Mesh(crumpled, material));
  } else {
    capsules.push(new Mesh(lathe(capsuleProfile), capsuleMaterial()));
  }

  // Less room reflection than the glass, so the paper shows light and shade across the curve.
  const labelMaterial = new MeshStandardMaterial({
    roughness: 0.8,
    metalness: 0,
    envMapIntensity: LABEL_REFLECTION,
  });
  const label = new Mesh(new BufferGeometry(), labelMaterial);
  label.visible = false;

  const sky = new HemisphereLight('#ffffff', '#6b5f55', 1.4);
  const sun = new DirectionalLight('#ffffff', 1.7);
  // From the front left, so the label darkens towards the right side like on a real bottle.
  sun.position.set(-600, 450, 350);
  // The collar label: matt paper over the capsule's lower edge, following the bottle's cone.
  // Hidden until the shopper switches it on (the design's collar).
  let collar: BottleMesh | null = null;
  const band = collarBand(bottle);
  if (band) {
    const outline = splitAt(splitAt(bottle.profile, band.topMm).below, band.bottomMm).above.map(
      (point) => ({ r: point.r + COLLAR_GAP_MM, y: point.y }),
    );
    const paper = new MeshStandardMaterial({
      roughness: 0.6,
      metalness: 0,
      envMapIntensity: LABEL_REFLECTION,
    });
    const bandGeometry = lathe(outline);
    // Texture rows by height, bottom (v = 0) to top (v = 1) of the band.
    const position = bandGeometry.getAttribute('position');
    const uv = bandGeometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setY(i, (position.getY(i) - band.bottomMm) / (band.topMm - band.bottomMm));
    }
    uv.needsUpdate = true;
    collar = new Mesh(bandGeometry, paper);
    collar.visible = false;
  }

  scene.add(glass, ...capsules, label, sky, sun);
  if (collar) scene.add(collar);

  let texture: CanvasTexture | null = null;
  let shownSize: LabelSize | null = null;

  function setTexture(image: LabelImage) {
    // A texture keeps its pixel size once uploaded: a resized canvas needs a new texture.
    if (texture && texture.image === image && sameImageSize(texture, image)) {
      texture.needsUpdate = true;
      return;
    }
    texture?.dispose();
    texture = new CanvasTexture(image);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = options.anisotropy ?? 1;
    texture.userData = { width: image.width, height: image.height };
    labelMaterial.map = texture;
    labelMaterial.needsUpdate = true;
  }

  const meshes = [glass, ...capsules, label, ...(collar ? [collar] : [])];
  return {
    scene,
    glass,
    label,
    collar,
    meshes,
    labelTexture: () => texture,
    setCollar(image) {
      if (!collar) return;
      const material = collar.material;
      if (!image) {
        material.map?.dispose();
        material.map = null;
        material.needsUpdate = true;
        collar.visible = false;
        return;
      }
      const current = material.map;
      if (current?.image === image && current instanceof CanvasTexture) {
        current.needsUpdate = true;
      } else {
        current?.dispose();
        const picture = new CanvasTexture(image);
        picture.colorSpace = SRGBColorSpace;
        picture.anisotropy = options.anisotropy ?? 1;
        // The picture's middle (its text) on the front of the bottle, where the band starts.
        picture.wrapS = RepeatWrapping;
        picture.offset.x = 0.5;
        material.map = picture;
        material.needsUpdate = true;
      }
      collar.visible = true;
    },
    setEnvironment(environment) {
      for (const mesh of meshes) {
        mesh.material.envMap = environment;
        mesh.material.needsUpdate = true;
      }
    },
    setLabel(image, size) {
      setTexture(image);
      const wrap = labelWrap(size, bottle);
      if (texture) {
        texture.repeat.set(wrap.uv.repeatX, wrap.uv.repeatY);
        texture.offset.set(wrap.uv.offsetX, wrap.uv.offsetY);
      }
      if (shownSize?.widthMm !== size.widthMm || shownSize.heightMm !== size.heightMm) {
        label.geometry.dispose();
        label.geometry = new CylinderGeometry(
          wrap.radiusMm,
          wrap.radiusMm,
          wrap.heightMm,
          RADIAL_SEGMENTS,
          1,
          true,
          wrap.thetaStart,
          wrap.thetaLength,
        );
        label.position.y = wrap.centerYMm;
        shownSize = { ...size };
      }
      label.visible = true;
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.normalMap?.dispose();
        if (mesh !== label) mesh.material.map?.dispose();
        mesh.material.dispose();
      }
      texture?.dispose();
      texture = null;
      sun.dispose();
      sky.dispose();
      scene.clear();
    },
  };
}

function sameImageSize(texture: CanvasTexture, image: LabelImage): boolean {
  const size = texture.userData as { width?: number; height?: number };
  return size.width === image.width && size.height === image.height;
}
