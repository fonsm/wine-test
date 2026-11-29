import { describe, expect, it, vi } from 'vitest';
import { LABEL_PROPERTY, UPLOAD_FILE_NAME, addLabelToCart } from './cart';
import type { CartConfig } from './config';

const CART: CartConfig = {
  variantId: '45123456789012',
  addUrl: '/en/cart/add.js',
  cartUrl: '/en/cart',
};
const PDF = new TextEncoder().encode('%PDF-1.7 test label');

/** What Shopify answers: the added line item, with the file's URL as the property. */
function shopAnswer(
  properties: Record<string, unknown> = {
    [LABEL_PROPERTY]: 'https://cdn.shopify.com/s/files/1/uploads/abc.pdf',
  },
) {
  return new Response(JSON.stringify({ id: 1, quantity: 1, properties }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function fakeFetch(answer: () => Promise<Response>) {
  return vi.fn<typeof fetch>(answer);
}

describe('addLabelToCart', () => {
  it("sends one POST to the shop's cart with the variant, quantity 1 and the PDF only", async () => {
    const fetchFn = fakeFetch(() => Promise.resolve(shopAnswer()));
    await addLabelToCart(CART, PDF, fetchFn);

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe('/en/cart/add.js');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('same-origin');
    const body = init?.body;
    expect(body).toBeInstanceOf(FormData);
    const form = body as FormData;
    expect([...form.keys()]).toEqual(['id', 'quantity', `properties[${LABEL_PROPERTY}]`]);
    expect(form.get('id')).toBe('45123456789012');
    expect(form.get('quantity')).toBe('1');
    const file = form.get(`properties[${LABEL_PROPERTY}]`);
    expect(file).toBeInstanceOf(File);
    expect((file as File).name).toBe(UPLOAD_FILE_NAME);
    expect((file as File).type).toBe('application/pdf');
    expect(new Uint8Array(await (file as File).arrayBuffer())).toEqual(PDF);
  });

  it('reports success when Shopify stored the file', async () => {
    expect(
      await addLabelToCart(
        CART,
        PDF,
        fakeFetch(() => Promise.resolve(shopAnswer())),
      ),
    ).toEqual({
      ok: true,
    });
  });

  it('reports a failure when the shop refuses, the network fails or the file was not stored', async () => {
    const cases: [string, () => Promise<Response>][] = [
      [
        'refused',
        () => Promise.resolve(new Response('{"description":"sold out"}', { status: 422 })),
      ],
      ['network', () => Promise.reject(new TypeError('Failed to fetch'))],
      ['no property', () => Promise.resolve(shopAnswer({}))],
      ['empty property', () => Promise.resolve(shopAnswer({ [LABEL_PROPERTY]: '' }))],
      ['not JSON', () => Promise.resolve(new Response('<html>', { status: 200 }))],
    ];
    for (const [name, answer] of cases) {
      expect(await addLabelToCart(CART, PDF, fakeFetch(answer)), name).toEqual({ ok: false });
    }
  });
});
