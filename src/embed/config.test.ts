import { describe, expect, it } from 'vitest';
import bordeaux from '../templates/data/bottles/bordeaux-750.json';
import { parseEmbedConfig } from './config';

/** A bottle as the shop's Liquid template writes it: the app's bottle fields plus a name. */
const shopBottle = (id: string, name = `Bottle ${id}`) => ({ ...bordeaux, id, name });

const parse = (input: Partial<Parameters<typeof parseEmbedConfig>[0]>, preferred = ['en-US']) =>
  parseEmbedConfig(
    {
      language: undefined,
      bottleJson: null,
      productJson: null,
      labelOption: undefined,
      labelValue: undefined,
      originalValue: undefined,
      ...input,
    },
    preferred,
  );

describe('parseEmbedConfig: language', () => {
  it("uses the shop's language, also with a region (de-DE)", () => {
    expect(parse({ language: 'de' }).language).toBe('de');
    expect(parse({ language: 'de-DE' }).language).toBe('de');
    expect(parse({ language: 'en' }, ['de']).language).toBe('en');
  });

  it("falls back to the browser language when the shop's language is not supported", () => {
    expect(parse({ language: 'fr' }, ['de-AT']).language).toBe('de');
    expect(parse({}, ['de']).language).toBe('de');
    expect(parse({ language: 'fr' }, ['it']).language).toBe('en');
  });
});

describe("parseEmbedConfig: the product's bottle", () => {
  it("reads the product's bottle, with its name", () => {
    const config = parse({
      bottleJson: JSON.stringify(shopBottle('riesling', 'Riesling-Flasche')),
    });
    expect(config.bottle?.id).toBe('riesling');
    expect(config.bottle?.name).toBe('Riesling-Flasche');
    expect(config.bottle?.profile.length).toBeGreaterThan(5);
    expect(config.warnings).toEqual([]);
  });

  it('uses the standard bottle, with a warning, when the product has none', () => {
    for (const bottleJson of [null, '', '  ', 'null']) {
      const config = parse({ bottleJson });
      expect(config.bottle, String(bottleJson)).toBeNull();
      expect(config.warnings.join('\n'), String(bottleJson)).toContain('no bottle');
    }
  });

  it('uses the standard bottle, and says why, when the bottle is invalid', () => {
    const wrong = [
      '{',
      '[]',
      JSON.stringify([shopBottle('in-a-list')]),
      JSON.stringify({ ...shopBottle('wide-neck'), neckDiameterMm: 90 }),
      JSON.stringify({ ...shopBottle('pencil'), bodyDiameterMm: 6, neckDiameterMm: 3 }),
      JSON.stringify({ ...shopBottle('no-name'), name: '  ' }),
      JSON.stringify({ ...shopBottle('typo'), heightMm: 'tall' }),
    ];
    for (const bottleJson of wrong) {
      const config = parse({ bottleJson });
      expect(config.bottle, bottleJson).toBeNull();
      expect(config.warnings.length, bottleJson).toBeGreaterThan(0);
    }
  });

  it('shortens a very long name', () => {
    const config = parse({ bottleJson: JSON.stringify(shopBottle('b', 'x'.repeat(200))) });
    expect(config.bottle?.name?.length).toBeLessThanOrEqual(80);
  });
});

describe('parseEmbedConfig: the label variant (personalised label in the popup)', () => {
  // What the shop's block writes: the product's options and variants, and the block settings.
  const product = {
    options: ['Size', 'Label'],
    variants: [
      { id: 101, options: ['0.75 l', 'Original label'] },
      { id: 102, options: ['0.75 l', 'Personalised label'] },
      { id: 201, options: ['1.5 l', 'Original label'] },
      { id: 202, options: ['1.5 l', 'Personalised label'] },
    ],
  };
  const shop = {
    productJson: JSON.stringify(product),
    labelOption: 'Label',
    labelValue: 'Personalised label',
    originalValue: 'Original label',
  };

  it("reads the option, its two values and the product's variants", () => {
    const config = parse(shop);
    expect(config.labelOrder).toEqual({
      optionIndex: 1,
      personalisedValue: 'Personalised label',
      originalValue: 'Original label',
      variants: [
        { id: '101', options: ['0.75 l', 'Original label'] },
        { id: '102', options: ['0.75 l', 'Personalised label'] },
        { id: '201', options: ['1.5 l', 'Original label'] },
        { id: '202', options: ['1.5 l', 'Personalised label'] },
      ],
    });
    expect(config.warnings.filter((warning) => warning.includes('label'))).toEqual([]);
  });

  it('has no label variant without the settings, as in the standalone app', () => {
    const config = parse({});
    expect(config.labelOrder).toBeNull();
    expect(config.warnings.filter((warning) => warning.includes('label'))).toEqual([]);
  });

  it('has none, with a warning, when the data or a setting does not fit the product', () => {
    const wrong = [
      { productJson: null },
      { productJson: '{' },
      { productJson: JSON.stringify({ options: ['Label'], variants: 'many' }) },
      { productJson: JSON.stringify({ ...product, variants: [{ id: 'x', options: [] }] }) },
      { labelOption: undefined },
      { labelOption: 'Etikett' },
      { labelValue: 'Custom label' },
      { originalValue: '' },
      { originalValue: 'Personalised label' },
    ];
    for (const change of wrong) {
      const config = parse({ ...shop, ...change });
      expect(config.labelOrder, JSON.stringify(change)).toBeNull();
      expect(config.warnings.join('\n'), JSON.stringify(change)).toContain('label');
    }
  });
});
