import { describe, expect, it } from 'vitest';
import {
  ADMIN_GRAPHQL_URL,
  AdminApiError,
  MAX_TEMPLATE_BYTES,
  TemplateTooLargeError,
  adminQuery,
  createTemplate,
  listAllTemplates,
  listBottles,
  loadTemplates,
  saveTemplate,
  setBottleTemplates,
  templateBytes,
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
