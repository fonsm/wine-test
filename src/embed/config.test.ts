import { describe, expect, it } from 'vitest';
import { maxCollarHeightMm } from '../collar/geometry';
import { LABEL_HEIGHT_MM, LABEL_WIDTH_MM } from '../print/geometry';
import { BOTTLES, bottleShape, templateDesign } from '../templates/catalog';
import { parseEmbedConfig } from './config';

const parse = (input: Partial<Parameters<typeof parseEmbedConfig>[0]>, preferred = ['en-US']) =>
  parseEmbedConfig(
    {
      language: undefined,
      bottleId: undefined,
      collar: undefined,
      collarHeight: undefined,
      // The shop sends the bottle's label size (its own tests below).
      labelWidth: '90',
      labelHeight: '120',
      templatesJson: null,
      glassColor: undefined,
      capsuleColor: undefined,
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

describe("parseEmbedConfig: the product's bottle (a built-in bottle chosen in the shop)", () => {
  it('uses the built-in bottle the product names, the same as in the standalone app', () => {
    const config = parse({ bottleId: 'schlegel-750' });
    expect(config.bottle).toEqual(bottleShape('schlegel-750'));
    expect(config.warnings).toEqual([]);
  });

  it('ignores spaces around the name', () => {
    expect(parse({ bottleId: '  burgundy-750 ' }).bottle?.id).toBe('burgundy-750');
  });

  it('uses the standard bottle, with a warning, when the product has none', () => {
    for (const bottleId of [undefined, '', '  ']) {
      const config = parse({ bottleId });
      expect(config.bottle, String(bottleId)).toBeNull();
      expect(config.warnings.join('\n'), String(bottleId)).toContain('no bottle');
    }
  });

  it('uses the standard bottle when the name is unknown, and lists the valid names', () => {
    const config = parse({ bottleId: 'Schlegel' });
    expect(config.bottle).toBeNull();
    const warning = config.warnings.join('\n');
    expect(warning).toContain('"Schlegel"');
    for (const bottle of BOTTLES) expect(warning).toContain(bottle.id);
  });
});

describe("parseEmbedConfig: the bottle's colours (set in the shop's Bottle entry)", () => {
  const schlegel = bottleShape('schlegel-750');

  it("uses the shop's glass and capsule colours on the built-in shape", () => {
    const config = parse({
      bottleId: 'schlegel-750',
      glassColor: '#1F3A24',
      capsuleColor: '#c8a13a',
    });
    expect(config.bottle?.glassColor).toBe('#1f3a24');
    expect(config.bottle?.capsuleColor).toBe('#c8a13a');
    expect(config.bottle?.profile).toEqual(schlegel.profile);
    expect(config.warnings).toEqual([]);
  });

  it('keeps the built-in colour for a colour that is not set, without a warning', () => {
    for (const glassColor of [undefined, '', '  ']) {
      const config = parse({ bottleId: 'schlegel-750', glassColor, capsuleColor: '#c8a13a' });
      expect(config.bottle?.glassColor).toBe(schlegel.glassColor);
      expect(config.bottle?.capsuleColor).toBe('#c8a13a');
      expect(config.warnings).toEqual([]);
    }
  });

  it('keeps the built-in colour for an invalid one, and says which', () => {
    const config = parse({
      bottleId: 'schlegel-750',
      glassColor: 'green',
      capsuleColor: 'url(x)',
    });
    expect(config.bottle?.glassColor).toBe(schlegel.glassColor);
    expect(config.bottle?.capsuleColor).toBe(schlegel.capsuleColor);
    const warning = config.warnings.join('\n');
    expect(warning).toContain('glass colour');
    expect(warning).toContain('capsule colour');
  });

  it('does not change the built-in bottle itself', () => {
    parse({ bottleId: 'schlegel-750', glassColor: '#000000' });
    expect(bottleShape('schlegel-750').glassColor).toBe(schlegel.glassColor);
  });
});

describe("parseEmbedConfig: the collar label (switched on in the shop's Bottle entry)", () => {
  it('is offered only when the Bottle entry says so', () => {
    expect(parse({ bottleId: 'champagne-750', collar: 'true' }).collarAllowed).toBe(true);
    for (const collar of [undefined, '', 'false', 'yes', 'TRUE ']) {
      expect(parse({ bottleId: 'champagne-750', collar }).collarAllowed, String(collar)).toBe(
        false,
      );
    }
  });

  it('is not offered without a valid bottle (the standard bottle is a fallback)', () => {
    expect(parse({ bottleId: 'unknown', collar: 'true' }).collarAllowed).toBe(false);
  });
});

describe("parseEmbedConfig: the collar's height (the shop's Bottle entry)", () => {
  const champagne = bottleShape('champagne-750');

  it("uses the shop's height on the built-in position", () => {
    const config = parse({ bottleId: 'champagne-750', collarHeight: '30' });
    expect(config.bottle?.collar).toEqual({ heightMm: 30 });
    expect(config.bottle?.profile).toEqual(champagne.profile);
    expect(config.warnings).toEqual([]);
    expect(parse({ bottleId: 'champagne-750', collarHeight: '17.5' }).bottle?.collar).toEqual({
      heightMm: 17.5,
    });
  });

  it('keeps the built-in height without a value, without a warning', () => {
    for (const collarHeight of [undefined, '', '  ']) {
      const config = parse({ bottleId: 'champagne-750', collarHeight });
      expect(config.bottle?.collar).toEqual(champagne.collar);
      expect(config.warnings).toEqual([]);
    }
  });

  it('keeps the built-in height for a value that is not a height, and says so', () => {
    for (const collarHeight of ['abc', '0', '-5', '5']) {
      const config = parse({ bottleId: 'champagne-750', collarHeight });
      expect(config.bottle?.collar, collarHeight).toEqual(champagne.collar);
      expect(config.warnings.join('\n'), collarHeight).toContain('collar height');
    }
  });

  it('keeps the built-in height when the collar would not lie flat, and names the most that fits', () => {
    const bordeaux = bottleShape('bordeaux-750');
    const config = parse({ bottleId: 'bordeaux-750', collarHeight: '30' });
    expect(config.bottle?.collar).toEqual(bordeaux.collar);
    const warning = config.warnings.join('\n');
    expect(warning).toContain('collar height');
    expect(warning).toContain(String(Math.floor(maxCollarHeightMm(bordeaux) * 10) / 10));
  });
});

describe("parseEmbedConfig: the label size (the shop's Bottle entry)", () => {
  it("uses the bottle's label size", () => {
    const config = parse({ bottleId: 'champagne-750', labelWidth: '100', labelHeight: '95.5' });
    expect(config.labelSize).toEqual({ widthMm: 100, heightMm: 95.5 });
    expect(config.warnings).toEqual([]);
  });

  it('uses the standard size, with a warning, when it is missing', () => {
    const config = parse({
      bottleId: 'champagne-750',
      labelWidth: undefined,
      labelHeight: undefined,
    });
    expect(config.labelSize).toEqual({ widthMm: LABEL_WIDTH_MM, heightMm: LABEL_HEIGHT_MM });
    expect(config.warnings.join('\n')).toContain('label size');
  });

  it('uses the standard size, and says why, when it is incomplete or out of range', () => {
    for (const [labelWidth, labelHeight] of [
      ['100', ''],
      ['abc', '100'],
      ['10', '100'],
      ['100', '500'],
    ]) {
      const config = parse({ bottleId: 'champagne-750', labelWidth, labelHeight });
      expect(config.labelSize, `${String(labelWidth)} × ${String(labelHeight)}`).toEqual({
        widthMm: LABEL_WIDTH_MM,
        heightMm: LABEL_HEIGHT_MM,
      });
      expect(config.warnings.join('\n')).toContain('label size');
    }
  });
});

describe("parseEmbedConfig: the shop's label templates (the Bottle entry's list)", () => {
  const classic = templateDesign('classic');
  const shopTemplate = (id: string, name: string, design: unknown = classic) => ({
    id,
    name,
    design,
  });
  const parseTemplates = (templates: unknown, size = { labelWidth: '90', labelHeight: '120' }) =>
    parse({ bottleId: 'champagne-750', ...size, templatesJson: JSON.stringify(templates) });

  it('reads each template with its name, as its own template id', () => {
    const config = parseTemplates([shopTemplate('gold-classic', 'Gold classic')]);
    expect(config.templates).toHaveLength(1);
    const [template] = config.templates;
    expect(template?.id).toBe('gold-classic');
    expect(template?.name).toBe('Gold classic');
    expect(template?.design.templateId).toBe('gold-classic');
    expect(template?.design.elements).toEqual(classic.elements);
    expect(config.warnings).toEqual([]);
  });

  it("fits a template to the bottle's label size", () => {
    const config = parseTemplates([shopTemplate('wide', 'Wide')], {
      labelWidth: '100',
      labelHeight: '80',
    });
    expect(config.templates[0]?.design.labelSize).toEqual({ widthMm: 100, heightMm: 80 });
  });

  it('opens a template saved in the older design format (version 1)', () => {
    const older: Partial<typeof classic> = structuredClone(classic);
    delete older.collar;
    const config = parseTemplates([shopTemplate('old', 'Old', { ...older, schemaVersion: 1 })]);
    expect(config.templates.map((template) => template.id)).toEqual(['old']);
  });

  it('skips a broken template and says which, keeping the others', () => {
    const config = parseTemplates([
      shopTemplate('good', 'Good'),
      shopTemplate('broken', 'Broken', { ...classic, elements: 'nope' }),
      { id: 'no name', design: classic },
    ]);
    expect(config.templates.map((template) => template.id)).toEqual(['good']);
    const warning = config.warnings.join('\n');
    expect(warning).toContain('broken');
    expect(config.warnings).toHaveLength(2);
  });

  it('has none without the list, or with data that is not a list', () => {
    for (const templatesJson of [null, '', 'null', '[]']) {
      const config = parse({ bottleId: 'champagne-750', templatesJson });
      expect(config.templates, String(templatesJson)).toEqual([]);
      expect(config.warnings, String(templatesJson)).toEqual([]);
    }
    const wrong = parse({ bottleId: 'champagne-750', templatesJson: '{' });
    expect(wrong.templates).toEqual([]);
    expect(wrong.warnings.join('\n')).toContain('templates');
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

describe("parseEmbedConfig: the shop's own graphics", () => {
  it('reads them from the JSON script, with their handle, name, file and colour mode', () => {
    const config = parse({
      graphicsJson: JSON.stringify([
        {
          handle: 'logo',
          name: 'Our logo',
          url: 'https://cdn.shopify.com/s/files/1/logo.svg',
          one_colour: true,
        },
        {
          handle: 'flag',
          name: 'Flag',
          url: '//shop.example/cdn/shop/files/flag.svg',
          one_colour: false,
        },
      ]),
    });
    expect(config.graphics).toEqual([
      {
        handle: 'logo',
        name: 'Our logo',
        url: 'https://cdn.shopify.com/s/files/1/logo.svg',
        oneColour: true,
      },
      {
        handle: 'flag',
        name: 'Flag',
        url: '//shop.example/cdn/shop/files/flag.svg',
        oneColour: false,
      },
    ]);
    expect(config.warnings.filter((warning) => warning.includes('graphic'))).toEqual([]);
  });

  it('leaves out broken entries with a warning, and has none without the script', () => {
    const config = parse({
      graphicsJson: JSON.stringify([
        { handle: 'x', name: '', url: 'https://cdn.shopify.com/x.svg' },
        7,
      ]),
    });
    expect(config.graphics).toEqual([]);
    expect(config.warnings.filter((warning) => warning.includes('graphic'))).toHaveLength(2);
    expect(parse({}).graphics).toEqual([]);
    expect(parse({ graphicsJson: '{' }).warnings.join(' ')).toContain('graphics');
  });
});
