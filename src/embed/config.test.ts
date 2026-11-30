import { describe, expect, it } from 'vitest';
import bordeaux from '../templates/data/bottles/bordeaux-750.json';
import { MAX_SHOP_BOTTLES, parseEmbedConfig } from './config';

/** A bottle as the shop's Liquid template writes it: the app's bottle fields plus a name. */
const shopBottle = (id: string, name = `Bottle ${id}`) => ({ ...bordeaux, id, name });

const parse = (input: Partial<Parameters<typeof parseEmbedConfig>[0]>, preferred = ['en-US']) =>
  parseEmbedConfig(
    {
      language: undefined,
      bottle: undefined,
      bottlesJson: null,
      variantId: undefined,
      cartAddUrl: undefined,
      cartUrl: undefined,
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

describe('parseEmbedConfig: bottles from the shop', () => {
  it('keeps the built-in bottles when the page has none', () => {
    expect(parse({}).bottles).toBeNull();
    expect(parse({ bottlesJson: '  ' }).bottles).toBeNull();
    expect(parse({}).warnings).toEqual([]);
  });

  it('builds the shop bottles in the given order, with their names', () => {
    const config = parse({
      bottlesJson: JSON.stringify([shopBottle('riesling', 'Riesling-Flasche'), shopBottle('rose')]),
    });
    expect(config.bottles?.map((bottle) => [bottle.id, bottle.name])).toEqual([
      ['riesling', 'Riesling-Flasche'],
      ['rose', 'Bottle rose'],
    ]);
    expect(config.bottles?.[0]?.profile.length).toBeGreaterThan(5);
    expect(config.warnings).toEqual([]);
  });

  it('skips bottles that are invalid or duplicated, and says why', () => {
    const config = parse({
      bottlesJson: JSON.stringify([
        shopBottle('good'),
        { ...shopBottle('wide-neck'), neckDiameterMm: 90 },
        { ...shopBottle('pencil'), bodyDiameterMm: 6, neckDiameterMm: 3 },
        { ...shopBottle('no-name'), name: '  ' },
        shopBottle('good', 'Second good'),
        'not a bottle',
      ]),
    });
    expect(config.bottles?.map((bottle) => bottle.id)).toEqual(['good']);
    expect(config.warnings).toHaveLength(5);
    expect(config.warnings.join('\n')).toContain('wide-neck');
    expect(config.warnings.join('\n')).toContain('narrower than the body');
    expect(config.warnings.join('\n')).toContain('no-name');
    expect(config.warnings.join('\n')).toMatch(/pencil.*bodyDiameterMm/);
    expect(config.warnings.join('\n')).toContain('"good" appears twice');
  });

  it('never fails on odd ids, and only quotes ids that are text', () => {
    const odd = [null, 7, { nested: true }, ['a'], 'x'.repeat(500)].map((id) => ({
      ...shopBottle('ok'),
      id,
    }));
    let config: ReturnType<typeof parse> | undefined;
    expect(() => {
      config = parse({ bottlesJson: JSON.stringify([shopBottle('good'), ...odd]) });
    }).not.toThrow();
    expect(config?.bottles?.map((bottle) => bottle.id)).toEqual(['good']);
    expect(config?.warnings).toHaveLength(odd.length);
    const text = config?.warnings.join('\n') ?? '';
    expect(text).not.toContain('[object Object]');
    expect(text).not.toContain('x'.repeat(100));
  });

  it('keeps the built-in bottles when the data is broken or has no valid bottle', () => {
    for (const bottlesJson of ['[{', '{"id":"x"}', '[]', JSON.stringify([{ id: 'x' }])]) {
      const config = parse({ bottlesJson });
      expect(config.bottles, bottlesJson).toBeNull();
      expect(config.warnings.length, bottlesJson).toBeGreaterThan(0);
    }
  });

  it(`takes at most ${String(MAX_SHOP_BOTTLES)} bottles`, () => {
    const many = Array.from({ length: MAX_SHOP_BOTTLES + 3 }, (_, index) =>
      shopBottle(`b${String(index)}`),
    );
    const config = parse({ bottlesJson: JSON.stringify(many) });
    expect(config.bottles).toHaveLength(MAX_SHOP_BOTTLES);
    expect(config.warnings.join('\n')).toContain(String(MAX_SHOP_BOTTLES));
  });

  it('trims long names', () => {
    const config = parse({ bottlesJson: JSON.stringify([shopBottle('b', 'x'.repeat(200))]) });
    expect(config.bottles?.[0]?.name?.length).toBeLessThanOrEqual(80);
  });
});

describe('parseEmbedConfig: the product bottle', () => {
  const bottlesJson = JSON.stringify([shopBottle('riesling'), shopBottle('rose')]);

  it('pre-selects the bottle the product names', () => {
    expect(parse({ bottlesJson, bottle: 'rose' }).bottleId).toBe('rose');
    expect(parse({ bottle: 'schlegel-750' }).bottleId).toBe('schlegel-750');
  });

  it('ignores an unknown bottle with a warning, and is empty without one', () => {
    const config = parse({ bottlesJson, bottle: 'magnum' });
    expect(config.bottleId).toBeNull();
    expect(config.warnings.join('\n')).toContain('magnum');
    expect(parse({ bottlesJson, bottle: '' }).bottleId).toBeNull();
    expect(parse({ bottlesJson }).bottleId).toBeNull();
  });
});

describe('parseEmbedConfig: the cart (order upload)', () => {
  // What Shopify's Liquid writes: the variant id and the shop's routes (with a locale prefix in
  // translated shops).
  const shop = { variantId: '45123456789012', cartAddUrl: '/cart/add', cartUrl: '/cart' };

  it('reads the variant and the cart addresses of the shop', () => {
    expect(parse(shop).cart).toEqual({
      variantId: '45123456789012',
      addUrl: '/cart/add.js',
      cartUrl: '/cart',
    });
    expect(parse({ ...shop, cartAddUrl: '/en/cart/add', cartUrl: '/en/cart' }).cart).toEqual({
      variantId: '45123456789012',
      addUrl: '/en/cart/add.js',
      cartUrl: '/en/cart',
    });
    expect(parse(shop).warnings).toEqual([]);
  });

  it('has no cart without the settings, as in the standalone app', () => {
    const config = parse({});
    expect(config.cart).toBeNull();
    expect(config.warnings).toEqual([]);
  });

  it('has no cart when a setting is missing or wrong, so nothing goes to another address', () => {
    const wrong = [
      { variantId: '' },
      { variantId: 'abc' },
      { variantId: '12; drop' },
      { cartAddUrl: undefined },
      { cartAddUrl: 'https://evil.example/cart/add' },
      { cartAddUrl: '//evil.example/cart/add' },
      { cartAddUrl: '/cart/add?x=1' },
      { cartAddUrl: '/apps/upload' },
      { cartAddUrl: '/../cart/add' },
      { cartUrl: 'javascript:alert(1)' },
      { cartUrl: '//evil.example/cart' },
      { cartUrl: undefined },
    ];
    for (const change of wrong) {
      const config = parse({ ...shop, ...change });
      expect(config.cart, JSON.stringify(change)).toBeNull();
      expect(config.warnings.join('\n'), JSON.stringify(change)).toContain('cart');
    }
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
    expect(config.warnings).toEqual([]);
  });

  it('has no label variant without the settings, as in the standalone app', () => {
    const config = parse({});
    expect(config.labelOrder).toBeNull();
    expect(config.warnings).toEqual([]);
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
