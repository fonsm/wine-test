// The order upload (AGENTS.md, "Order upload"): adds the product with the label's print PDF to
// the shop's cart. This is the app's only request that sends data. It goes to the shop's own
// AJAX cart endpoint, which stores the file and puts its URL on the line item. A Flow workflow
// in the shop copies it into the Files library (README, "Orders").
import type { CartConfig } from './config';

/**
 * The line item property that holds the PDF. The same in every language: the shop's Flow
 * workflow looks for exactly this name.
 */
export const LABEL_PROPERTY = 'Label PDF';
/** A fixed name, so the upload carries no user data besides the PDF itself. */
export const UPLOAD_FILE_NAME = 'wine-label.pdf';

export type AddToCartResult = { ok: true } | { ok: false };

/** Shopify answers with the added line item; the property then holds the stored file's URL. */
function storedFile(answer: unknown): boolean {
  if (typeof answer !== 'object' || answer === null || !('properties' in answer)) return false;
  const { properties } = answer;
  if (typeof properties !== 'object' || properties === null) return false;
  const url = (properties as Record<string, unknown>)[LABEL_PROPERTY];
  return typeof url === 'string' && url !== '';
}

export async function addLabelToCart(
  cart: CartConfig,
  pdf: Uint8Array,
  fetchFn: typeof fetch = fetch,
): Promise<AddToCartResult> {
  const form = new FormData();
  form.append('id', cart.variantId);
  form.append('quantity', '1');
  form.append(
    `properties[${LABEL_PROPERTY}]`,
    new File([pdf as Uint8Array<ArrayBuffer>], UPLOAD_FILE_NAME, { type: 'application/pdf' }),
  );
  try {
    const response = await fetchFn(cart.addUrl, {
      method: 'POST',
      body: form,
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return { ok: false };
    return storedFile(await response.json()) ? { ok: true } : { ok: false };
  } catch {
    return { ok: false };
  }
}
