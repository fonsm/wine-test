import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_BOTTLE_ID } from '../model/schema';
import bordeaux from './data/bottles/bordeaux-750.json';
import { bottleFromParams } from './bottles';
import {
  BOTTLES,
  TEMPLATES,
  activeBottles,
  activeTemplates,
  bottleShape,
  defaultBottleId,
  setBottleCatalog,
  setTemplateCatalog,
  templateDesign,
} from './catalog';

const shopBottle = (id: string, name: string) => ({
  ...bottleFromParams({ ...bordeaux, id }),
  name,
});

afterEach(() => {
  setBottleCatalog(null);
});

describe('bottle catalog', () => {
  it('offers the built-in bottles by default', () => {
    expect(activeBottles()).toEqual(BOTTLES);
    expect(defaultBottleId()).toBe(DEFAULT_BOTTLE_ID);
  });

  it("can be replaced by the shop's bottles, and reset", () => {
    const shop = [shopBottle('riesling', 'Riesling'), shopBottle('rose', 'Rosé')];
    setBottleCatalog(shop);
    expect(activeBottles().map((bottle) => bottle.id)).toEqual(['riesling', 'rose']);
    expect(bottleShape('rose').name).toBe('Rosé');
    setBottleCatalog(null);
    expect(activeBottles()).toEqual(BOTTLES);
  });

  it('falls back to the first shop bottle when the default bottle is not in the shop', () => {
    setBottleCatalog([shopBottle('riesling', 'Riesling'), shopBottle('rose', 'Rosé')]);
    expect(defaultBottleId()).toBe('riesling');
    // A design (for example opened from a file) with a bottle the shop does not have.
    expect(bottleShape(DEFAULT_BOTTLE_ID).id).toBe('riesling');
    expect(bottleShape('magnum-1500').id).toBe('riesling');
  });

  it('keeps the default bottle as fallback when the shop has it', () => {
    setBottleCatalog([shopBottle('riesling', 'Riesling'), shopBottle(DEFAULT_BOTTLE_ID, 'B')]);
    expect(defaultBottleId()).toBe(DEFAULT_BOTTLE_ID);
    expect(bottleShape('magnum-1500').id).toBe(DEFAULT_BOTTLE_ID);
  });

  it('ignores an empty list', () => {
    setBottleCatalog([]);
    expect(activeBottles()).toEqual(BOTTLES);
  });
});

describe("template catalog (the shop's own templates, embedded)", () => {
  afterEach(() => {
    setTemplateCatalog(null);
  });

  const shopTemplate = {
    id: 'gold-classic',
    name: 'Gold classic',
    design: { ...templateDesign('classic'), templateId: 'gold-classic' },
  };

  it('offers the built-in templates by default', () => {
    expect(activeTemplates()).toBe(TEMPLATES);
  });

  it("offers the empty label and the shop's templates instead, and finds them by id", () => {
    setTemplateCatalog([shopTemplate]);
    expect(activeTemplates().map((template) => template.id)).toEqual(['blank', 'gold-classic']);
    expect(templateDesign('gold-classic').elements).toEqual(shopTemplate.design.elements);
    // A copy: changing it never changes the template.
    templateDesign('gold-classic').elements.length = 0;
    expect(templateDesign('gold-classic').elements).toEqual(shopTemplate.design.elements);
    expect(() => templateDesign('classic')).toThrow();
  });

  it('offers only the empty label for a bottle without templates', () => {
    setTemplateCatalog([]);
    expect(activeTemplates().map((template) => template.id)).toEqual(['blank']);
  });

  it("fits the empty label to the shop's label size", () => {
    setTemplateCatalog([], { widthMm: 100, heightMm: 80 });
    expect(templateDesign('blank').labelSize).toEqual({ widthMm: 100, heightMm: 80 });
  });

  it('restores the built-in templates with null', () => {
    setTemplateCatalog([shopTemplate]);
    setTemplateCatalog(null);
    expect(activeTemplates()).toBe(TEMPLATES);
  });
});
