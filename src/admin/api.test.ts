import { describe, expect, it } from 'vitest';
import { ADMIN_GRAPHQL_URL, AdminApiError, adminQuery, listBottles } from './api';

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
      },
      {
        id: 'gid://shopify/Metaobject/2',
        handle: 'champagne',
        name: 'Champagne',
        shape: 'champagne-750',
        labelSize: null,
      },
    ]);
    expect(sent(calls[1]).variables).toEqual({ type: 'bottle' });
  });

  it('says so when the shop has no Bottle definition', async () => {
    const { fetch } = fakeFetch({ data: { metaobjectDefinitions: { nodes: [] } } });
    await expect(listBottles(fetch)).rejects.toThrow(/Bottle/);
  });
});
