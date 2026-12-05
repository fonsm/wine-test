import { describe, expect, it } from 'vitest';
import {
  ADMIN_GRAPHQL_URL,
  AdminApiError,
  MAX_TEMPLATE_BYTES,
  SvgRefusedError,
  TemplateTooLargeError,
  adminQuery,
  createTemplate,
  listAllTemplates,
  listBottles,
  listShopGraphics,
  publishEntry,
  shopSeesGraphics,
  loadTemplates,
  saveTemplate,
  setBottleTemplates,
  templateBytes,
  uploadShopGraphic,
} from './api';

type Call = { url: string; init: RequestInit | undefined };

/** The JSON a call sent. */
const sent = (call: Call | undefined) =>
  JSON.parse(typeof call?.init?.body === 'string' ? call.init.body : 'null') as {
    query: string;
    variables: Record<string, unknown>;
  };

/** A fetch that answers each call with the next response, and records the calls. */
function fakeFetch(...responses: unknown[]) {
  const calls: Call[] = [];
  const fetch = (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve(new Response(JSON.stringify(next), { status: 200 }));
  };
  return { fetch, calls };
}

describe('adminQuery (direct API access to the shop, through App Bridge)', () => {
  it("posts the query to the shop's Admin GraphQL API and returns its data", async () => {
    const { fetch, calls } = fakeFetch({ data: { shop: { name: 'Testshop' } } });
    const data = await adminQuery<{ shop: { name: string } }>('{ shop { name } }', {}, fetch);
    expect(data.shop.name).toBe('Testshop');
    expect(calls[0]?.url).toBe(ADMIN_GRAPHQL_URL);
    expect(ADMIN_GRAPHQL_URL).toBe('shopify:admin/api/graphql.json');
    expect(calls[0]?.init?.method).toBe('POST');
    expect(sent(calls[0])).toEqual({
      query: '{ shop { name } }',
      variables: {},
    });
  });

  it('reports GraphQL errors, for example a missing access scope', async () => {
    const { fetch } = fakeFetch({ errors: [{ message: 'Access denied for metaobjects field.' }] });
    await expect(adminQuery('{ x }', {}, fetch)).rejects.toThrow(AdminApiError);
    const again = fakeFetch({ errors: [{ message: 'Access denied for metaobjects field.' }] });
    await expect(adminQuery('{ x }', {}, again.fetch)).rejects.toThrow(/Access denied/);
  });

  it('reports a failed request (outside the Shopify admin, App Bridge cannot send it)', async () => {
    const { fetch } = fakeFetch(new TypeError('URL scheme "shopify" is not supported.'));
    await expect(adminQuery('{ x }', {}, fetch)).rejects.toThrow(/shopify/);
  });
});

describe("listBottles (the shop's Bottle entries, for the template editor)", () => {
  const definitions = {
    data: {
      metaobjectDefinitions: {
        nodes: [
          { type: 'label_template', name: 'Label template' },
          { type: 'bottle', name: 'Bottle' },
        ],
      },
    },
  };
  const entries = {
    data: {
      metaobjects: {
        nodes: [
          {
            id: 'gid://shopify/Metaobject/1',
            handle: 'schlegel-olive',
            displayName: 'Schlegel olive',
            fields: [
              { key: 'shape', value: 'schlegel-750' },
              { key: 'label_width_mm', value: '90.0' },
              { key: 'label_height_mm', value: '120.0' },
            ],
          },
          {
            id: 'gid://shopify/Metaobject/2',
            handle: 'champagne',
            displayName: 'Champagne',
            fields: [{ key: 'shape', value: 'champagne-750' }],
          },
        ],
      },
    },
  };

  it('finds the Bottle definition by name and lists its entries with shape and label size', async () => {
    const { fetch, calls } = fakeFetch(definitions, entries);
    const bottles = await listBottles(fetch);
    expect(bottles).toEqual([
      {
        id: 'gid://shopify/Metaobject/1',
        handle: 'schlegel-olive',
        name: 'Schlegel olive',
        shape: 'schlegel-750',
        labelSize: { widthMm: 90, heightMm: 120 },
        templateIds: [],
      },
      {
        id: 'gid://shopify/Metaobject/2',
        handle: 'champagne',
        name: 'Champagne',
        shape: 'champagne-750',
        labelSize: null,
        templateIds: [],
      },
    ]);
    expect(sent(calls[1]).variables).toEqual({ type: 'bottle' });
  });

  it('says so when the shop has no Bottle definition', async () => {
    const { fetch } = fakeFetch({ data: { metaobjectDefinitions: { nodes: [] } } });
    await expect(listBottles(fetch)).rejects.toThrow(/Bottle/);
  });
});

describe('the template editor: reading and writing label templates', () => {
  const definitions = {
    data: {
      metaobjectDefinitions: {
        nodes: [
          { type: 'bottle', name: 'Bottle' },
          { type: 'label_template', name: 'Label template' },
        ],
      },
    },
  };
  const design = { format: 'dl-school-wine-label', schemaVersion: 2, elements: [] };

  it("reads a bottle's linked templates, with their name and design", async () => {
    const { fetch, calls } = fakeFetch({
      data: {
        nodes: [
          {
            id: 'gid://shopify/Metaobject/10',
            handle: 'gold-classic',
            fields: [
              { key: 'name', value: 'Gold classic' },
              { key: 'design', value: JSON.stringify(design) },
            ],
          },
          null,
        ],
      },
    });
    const templates = await loadTemplates(
      ['gid://shopify/Metaobject/10', 'gid://shopify/Metaobject/99'],
      fetch,
    );
    expect(templates).toEqual([
      { id: 'gid://shopify/Metaobject/10', handle: 'gold-classic', name: 'Gold classic', design },
    ]);
    expect(sent(calls[0]).variables).toEqual({
      ids: ['gid://shopify/Metaobject/10', 'gid://shopify/Metaobject/99'],
    });
  });

  it('reads no templates without any ids, without asking Shopify', async () => {
    const { fetch, calls } = fakeFetch();
    expect(await loadTemplates([], fetch)).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("lists a bottle's linked template ids from its `templates` field", async () => {
    const { fetch } = fakeFetch(definitions, {
      data: {
        metaobjects: {
          nodes: [
            {
              id: 'gid://shopify/Metaobject/1',
              handle: 'schlegel',
              displayName: 'Schlegel',
              fields: [
                { key: 'shape', value: 'schlegel-750' },
                { key: 'templates', value: '["gid://shopify/Metaobject/10"]' },
              ],
            },
          ],
        },
      },
    });
    const [bottle] = await listBottles(fetch);
    expect(bottle?.templateIds).toEqual(['gid://shopify/Metaobject/10']);
  });

  it("saves a template's name and design", async () => {
    const { fetch, calls } = fakeFetch({
      data: {
        metaobjectUpdate: { metaobject: { id: 'gid://shopify/Metaobject/10' }, userErrors: [] },
      },
    });
    await saveTemplate('gid://shopify/Metaobject/10', 'Gold', design, fetch);
    expect(sent(calls[0]).variables).toEqual({
      id: 'gid://shopify/Metaobject/10',
      metaobject: {
        fields: [
          { key: 'name', value: 'Gold' },
          { key: 'design', value: JSON.stringify(design) },
        ],
      },
    });
  });

  it("reports Shopify's own errors when saving (for example a field that is too long)", async () => {
    const { fetch } = fakeFetch({
      data: {
        metaobjectUpdate: { metaobject: null, userErrors: [{ message: 'Value is too long' }] },
      },
    });
    await expect(
      saveTemplate('gid://shopify/Metaobject/10', 'Gold', design, fetch),
    ).rejects.toThrow(/too long/);
  });

  it('refuses a design larger than a JSON field holds, before sending it', async () => {
    const { fetch, calls } = fakeFetch();
    const big = { ...design, note: 'x'.repeat(MAX_TEMPLATE_BYTES) };
    await expect(saveTemplate('gid://shopify/Metaobject/10', 'Big', big, fetch)).rejects.toThrow(
      TemplateTooLargeError,
    );
    expect(calls).toHaveLength(0);
    expect(templateBytes(design)).toBeLessThan(MAX_TEMPLATE_BYTES);
  });

  it('creates a template and links it to the bottle, after the ones it has', async () => {
    const { fetch, calls } = fakeFetch(
      definitions,
      {
        data: {
          metaobjectCreate: { metaobject: { id: 'gid://shopify/Metaobject/11' }, userErrors: [] },
        },
      },
      {
        data: {
          metaobjectUpdate: { metaobject: { id: 'gid://shopify/Metaobject/1' }, userErrors: [] },
        },
      },
    );
    const id = await createTemplate(
      { id: 'gid://shopify/Metaobject/1', templateIds: ['gid://shopify/Metaobject/10'] },
      'New',
      design,
      fetch,
    );
    expect(id).toBe('gid://shopify/Metaobject/11');
    expect(sent(calls[1]).variables).toEqual({
      metaobject: {
        type: 'label_template',
        fields: [
          { key: 'name', value: 'New' },
          { key: 'design', value: JSON.stringify(design) },
        ],
      },
    });
    expect(sent(calls[2]).variables).toEqual({
      id: 'gid://shopify/Metaobject/1',
      metaobject: {
        fields: [
          {
            key: 'templates',
            value: JSON.stringify(['gid://shopify/Metaobject/10', 'gid://shopify/Metaobject/11']),
          },
        ],
      },
    });
  });

  it('unlinks a template from a bottle, without deleting it', async () => {
    const { fetch, calls } = fakeFetch({
      data: {
        metaobjectUpdate: { metaobject: { id: 'gid://shopify/Metaobject/1' }, userErrors: [] },
      },
    });
    await setBottleTemplates('gid://shopify/Metaobject/1', ['gid://shopify/Metaobject/11'], fetch);
    expect(sent(calls[0]).query).toContain('metaobjectUpdate');
    expect(sent(calls[0]).query).not.toContain('metaobjectDelete');
    expect(sent(calls[0]).variables).toEqual({
      id: 'gid://shopify/Metaobject/1',
      metaobject: { fields: [{ key: 'templates', value: '["gid://shopify/Metaobject/11"]' }] },
    });
  });
});

describe("listAllTemplates (the shop's templates, to add one to a bottle)", () => {
  it('lists every Label template entry with its name, design and label size', async () => {
    const design = {
      format: 'dl-school-wine-label',
      schemaVersion: 2,
      labelSize: { widthMm: 100, heightMm: 80 },
      elements: [],
    };
    const { fetch, calls } = fakeFetch(
      {
        data: {
          metaobjectDefinitions: { nodes: [{ type: 'label_template', name: 'Label template' }] },
        },
      },
      {
        data: {
          metaobjects: {
            nodes: [
              {
                id: 'gid://shopify/Metaobject/20',
                handle: 'silver',
                displayName: 'Silver',
                fields: [
                  { key: 'name', value: 'Silver' },
                  { key: 'design', value: JSON.stringify(design) },
                ],
              },
            ],
          },
        },
      },
    );
    expect(await listAllTemplates(fetch)).toEqual([
      { id: 'gid://shopify/Metaobject/20', handle: 'silver', name: 'Silver', design },
    ]);
    expect(sent(calls[1]).variables).toEqual({ type: 'label_template' });
  });
});

describe('the shop\'s graphics (AGENTS.md, "Shop graphics")', () => {
  const definitions = {
    data: { metaobjectDefinitions: { nodes: [{ type: 'graphic', name: 'Graphic' }] } },
  };

  it('lists the Graphic entries with their name, file and colour mode', async () => {
    const { fetch, calls } = fakeFetch(definitions, {
      data: {
        metaobjects: {
          nodes: [
            {
              id: 'gid://shopify/Metaobject/40',
              handle: 'logo',
              fields: [
                { key: 'name', value: 'Our logo', reference: null },
                {
                  key: 'file',
                  value: 'gid://shopify/GenericFile/5',
                  reference: { url: 'https://cdn.shopify.com/s/files/1/logo.svg?v=1' },
                },
                { key: 'one_colour', value: 'true', reference: null },
              ],
            },
            {
              id: 'gid://shopify/Metaobject/41',
              handle: 'no-file',
              fields: [{ key: 'name', value: 'Without file', reference: null }],
            },
          ],
        },
      },
    });
    expect(await listShopGraphics(fetch)).toEqual([
      {
        id: 'gid://shopify/Metaobject/40',
        handle: 'logo',
        name: 'Our logo',
        url: 'https://cdn.shopify.com/s/files/1/logo.svg?v=1',
        oneColour: true,
        active: true,
      },
    ]);
    expect(sent(calls[1]).variables).toEqual({ type: 'graphic' });
  });

  it('refuses a file that is not a plain drawing, before anything is sent', async () => {
    const { fetch, calls } = fakeFetch();
    const file = new File(
      ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script/></svg>'],
      'x.svg',
    );
    await expect(
      uploadShopGraphic({ file, name: 'X', oneColour: true }, { fetchFn: fetch }),
    ).rejects.toBeInstanceOf(SvgRefusedError);
    expect(calls).toEqual([]);
  });

  it('uploads through Shopify (staged upload, file, entry) and returns the new graphic', async () => {
    const target = 'https://shopify-staged-uploads.storage.googleapis.com/tmp/1';
    const { fetch, calls } = fakeFetch(
      {
        data: {
          stagedUploadsCreate: {
            stagedTargets: [
              {
                url: target,
                resourceUrl: `${target}/divider.svg`,
                parameters: [{ name: 'key', value: 'tmp/1/divider.svg' }],
              },
            ],
            userErrors: [],
          },
        },
      },
      {},
      {
        data: {
          fileCreate: { files: [{ id: 'gid://shopify/GenericFile/7' }], userErrors: [] },
        },
      },
      { data: { node: { fileStatus: 'PROCESSING', url: null } } },
      {
        data: {
          node: { fileStatus: 'READY', url: 'https://cdn.shopify.com/s/files/1/divider.svg?v=9' },
        },
      },
      definitions,
      {
        data: {
          metaobjectCreate: {
            metaobject: { id: 'gid://shopify/Metaobject/50', handle: 'divider' },
            userErrors: [],
          },
        },
      },
    );
    const svg =
      '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 2"><path d="M0 1H20" stroke="#000"/></svg>';
    const graphic = await uploadShopGraphic(
      { file: new File([svg], 'divider.svg'), name: 'Divider', oneColour: true },
      { fetchFn: fetch, wait: () => Promise.resolve() },
    );
    expect(graphic).toEqual({
      id: 'gid://shopify/Metaobject/50',
      handle: 'divider',
      name: 'Divider',
      url: 'https://cdn.shopify.com/s/files/1/divider.svg?v=9',
      oneColour: true,
      active: true,
    });
    // 1: where to upload, for an SVG of this size.
    expect(sent(calls[0]).variables).toEqual({
      input: [
        {
          filename: 'divider.svg',
          mimeType: 'image/svg+xml',
          resource: 'FILE',
          httpMethod: 'POST',
          fileSize: expect.any(String) as unknown,
        },
      ],
    });
    // 2: the checked file (as checked, header removed) to Shopify's upload target.
    expect(calls[1]?.url).toBe(target);
    expect(calls[1]?.init?.method).toBe('POST');
    const form = calls[1]?.init?.body as FormData;
    expect(form.get('key')).toBe('tmp/1/divider.svg');
    const uploaded = form.get('file') as File;
    expect(await uploaded.text()).toMatch(/^<svg /);
    // 3: the file in the shop's Files; 4-5: waiting until it is ready.
    expect(sent(calls[2]).variables).toEqual({
      files: [{ originalSource: `${target}/divider.svg`, contentType: 'FILE', alt: 'Divider' }],
    });
    // 6-7: the Graphic entry with its name, file and colour mode.
    expect(sent(calls[6]).variables).toEqual({
      metaobject: {
        type: 'graphic',
        fields: [
          { key: 'name', value: 'Divider' },
          { key: 'file', value: 'gid://shopify/GenericFile/7' },
          { key: 'one_colour', value: 'true' },
        ],
      },
    });
  });

  it('says what Shopify refused', async () => {
    const { fetch } = fakeFetch({
      data: {
        stagedUploadsCreate: {
          stagedTargets: [],
          userErrors: [{ field: ['input'], message: 'File size is too large' }],
        },
      },
    });
    const file = new File(
      ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0"/></svg>'],
      'a.svg',
    );
    await expect(
      uploadShopGraphic({ file, name: 'A', oneColour: false }, { fetchFn: fetch }),
    ).rejects.toThrow('File size is too large');
  });
});

describe('entries the shop can see (definitions with an Active/Draft status)', () => {
  const publishable = (type: string, name: string, storefront = 'PUBLIC_READ') => ({
    data: {
      metaobjectDefinitions: {
        nodes: [
          { type, name, access: { storefront }, capabilities: { publishable: { enabled: true } } },
        ],
      },
    },
  });
  const created = {
    data: {
      metaobjectCreate: {
        metaobject: { id: 'gid://shopify/Metaobject/9', handle: 'x' },
        userErrors: [],
      },
    },
  };
  const updated = (id: string) => ({
    data: { metaobjectUpdate: { metaobject: { id }, userErrors: [] } },
  });

  it('a new template is made Active, so the shop shows it (new entries start as Draft)', async () => {
    const { fetch, calls } = fakeFetch(
      publishable('label_template', 'Label template'),
      created,
      updated('gid://shopify/Metaobject/9'),
      updated('gid://shopify/Metaobject/1'),
    );
    await createTemplate({ id: 'gid://shopify/Metaobject/1', templateIds: [] }, 'New', {}, fetch);
    expect(sent(calls[2]).variables).toEqual({
      id: 'gid://shopify/Metaobject/9',
      metaobject: { capabilities: { publishable: { status: 'ACTIVE' } } },
    });
  });

  it('lists a draft graphic as not active', async () => {
    const { fetch } = fakeFetch(publishable('graphic', 'Graphic'), {
      data: {
        metaobjects: {
          nodes: [
            {
              id: 'gid://shopify/Metaobject/40',
              handle: 'logo',
              capabilities: { publishable: { status: 'DRAFT' } },
              fields: [
                { key: 'name', value: 'Logo', reference: null },
                { key: 'file', value: 'f', reference: { url: 'https://cdn.shopify.com/logo.svg' } },
              ],
            },
          ],
        },
      },
    });
    expect((await listShopGraphics(fetch))[0]?.active).toBe(false);
  });

  it('publishes an entry (Active)', async () => {
    const { fetch, calls } = fakeFetch(updated('gid://shopify/Metaobject/40'));
    await publishEntry('gid://shopify/Metaobject/40', fetch);
    expect(sent(calls[0]).variables).toEqual({
      id: 'gid://shopify/Metaobject/40',
      metaobject: { capabilities: { publishable: { status: 'ACTIVE' } } },
    });
  });

  it('knows whether the shop page can read the Graphic entries (storefront access)', async () => {
    expect(await shopSeesGraphics(fakeFetch(publishable('graphic', 'Graphic')).fetch)).toBe(true);
    expect(await shopSeesGraphics(fakeFetch(publishable('graphic', 'Graphic', 'NONE')).fetch)).toBe(
      false,
    );
  });
});
