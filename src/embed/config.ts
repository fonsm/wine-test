// Settings the shop page gives the embedded app (Shopify integration, see README):
//   <div data-wine-label-designer data-language="de" data-bottle="riesling"
//        data-variant-id="45123456789012" data-cart-add-url="/cart/add" data-cart-url="/cart">
//     <script type="application/json">[ …bottles from the shop's metaobjects… ]</script>
//   </div>
// For the personalised label (a variant of the product), also data-label-option="Label",
// data-label-value="Personalised label", data-original-value="Original label" and
//     <script type="application/json" data-product>{ "options": […], "variants": […] }</script>
// Everything is read from the page itself; nothing is fetched. The bottle data is typed in the
// shop admin, so every bottle is checked like a built-in one, and bad bottles are skipped.
import { z } from 'zod';
import { detectLanguage, type Language } from '../i18n';
import { bottleFromParams, bottleParamsSchema, type BottleShape } from '../templates/bottles';
import { BOTTLES } from '../templates/catalog';

/** More bottles than a shop plausibly offers; protects the gallery from runaway data. */
export const MAX_SHOP_BOTTLES = 50;
const MAX_NAME_LENGTH = 80;

export interface EmbedInput {
  /** data-language: the shop's language, for example "de" or "de-DE". */
  language: string | undefined;
  /** data-bottle: id (metaobject handle) of the product's bottle. */
  bottle: string | undefined;
  /** The text of the JSON script inside the element, or null if there is none. */
  bottlesJson: string | null;
  /** data-variant-id: the product variant a label is ordered with. */
  variantId: string | undefined;
  /** data-cart-add-url: the shop's route for adding to the cart, for example "/en/cart/add". */
  cartAddUrl: string | undefined;
  /** data-cart-url: the shop's cart page, for example "/cart". */
  cartUrl: string | undefined;
  /** The text of the JSON script with the product's options and variants, or null. */
  productJson: string | null;
  /** data-label-option: the product option for the label, for example "Label". */
  labelOption: string | undefined;
  /** data-label-value: its value for a personalised label, for example "Personalised label". */
  labelValue: string | undefined;
  /** data-original-value: its value without one, for example "Original label". */
  originalValue: string | undefined;
}

/** A variant of the product, with its option values in the order of the product's options. */
export interface ProductVariant {
  id: string;
  options: string[];
}

/**
 * The personalised label is a variant of the product with a higher price (decided by the
 * project owner, 2026-11-29): the product option `optionIndex` has a value for it and one for
 * the original label.
 */
export interface LabelOrderConfig {
  optionIndex: number;
  personalisedValue: string;
  originalValue: string;
  variants: ProductVariant[];
}

/** Where and with what the label is added to the shop's cart (AGENTS.md, "Order upload"). */
export interface CartConfig {
  variantId: string;
  /** The shop's own AJAX cart endpoint, a path on the shop's domain ("/cart/add.js"). */
  addUrl: string;
  /** The shop's cart page, a path on the shop's domain. */
  cartUrl: string;
}

export interface EmbedConfig {
  language: Language;
  /** The shop's bottles, or null to keep the built-in ones. */
  bottles: BottleShape[] | null;
  /** The bottle to start with, if the product names one that exists. */
  bottleId: string | null;
  /** The cart, or null: then the app offers no "Add to cart" (as in the standalone app). */
  cart: CartConfig | null;
  /** The label variant, or null: then the app offers no personalised label. */
  labelOrder: LabelOrderConfig | null;
  /** Problems with the shop's data, for the console (the app still starts). */
  warnings: string[];
}

const shopEntrySchema = z.looseObject({ name: z.string().trim().min(1) });

function describe(issues: readonly { path: PropertyKey[]; message: string }[]): string {
  return issues
    .map((issue) => `${issue.path.map(String).join('.') || '-'}: ${issue.message}`)
    .join('; ');
}

/** The entry's id for messages: only if it is text, and shortened. */
function idHint(entry: unknown): string {
  if (typeof entry !== 'object' || entry === null || !('id' in entry)) return '';
  return typeof entry.id === 'string' ? ` (${entry.id.slice(0, 64)})` : '';
}

function parseBottles(json: string | null, warnings: string[]): BottleShape[] | null {
  if (json === null || json.trim() === '') return null;
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    warnings.push('Shop bottles: the data is not valid JSON; using the built-in bottles.');
    return null;
  }
  if (!Array.isArray(data)) {
    warnings.push('Shop bottles: expected a list; using the built-in bottles.');
    return null;
  }
  if (data.length > MAX_SHOP_BOTTLES) {
    warnings.push(`Shop bottles: only the first ${String(MAX_SHOP_BOTTLES)} are used.`);
  }
  const bottles: BottleShape[] = [];
  data.slice(0, MAX_SHOP_BOTTLES).forEach((entry: unknown, index) => {
    const label = `Shop bottle ${String(index + 1)}${idHint(entry)}`;
    const named = shopEntrySchema.safeParse(entry);
    if (!named.success) {
      warnings.push(`${label} skipped: ${describe(named.error.issues)}`);
      return;
    }
    const { name, ...params } = named.data;
    const parsed = bottleParamsSchema.safeParse(params);
    if (!parsed.success) {
      warnings.push(`${label} skipped: ${describe(parsed.error.issues)}`);
      return;
    }
    if (bottles.some((bottle) => bottle.id === parsed.data.id)) {
      warnings.push(`${label} skipped: the id "${parsed.data.id}" appears twice`);
      return;
    }
    bottles.push({ ...bottleFromParams(parsed.data), name: name.slice(0, MAX_NAME_LENGTH) });
  });
  if (bottles.length === 0) {
    warnings.push('Shop bottles: no valid bottle; using the built-in bottles.');
    return null;
  }
  return bottles;
}

const VARIANT_ID = /^\d{1,20}$/;
/** A path on the shop's own domain, with an optional locale prefix such as "/de-at". */
const CART_ADD_ROUTE = /^(\/[a-z]{2}(-[a-z]{2})?)?\/cart\/add$/i;
const CART_ROUTE = /^(\/[a-z]{2}(-[a-z]{2})?)?\/cart$/i;

/**
 * The PDF may only go to the shop's own cart endpoint, so every value must have the exact
 * form Shopify writes. Anything else turns the cart off rather than send it elsewhere.
 */
function parseCart(input: EmbedInput, warnings: string[]): CartConfig | null {
  const { variantId, cartAddUrl, cartUrl } = input;
  if (variantId === undefined && cartAddUrl === undefined && cartUrl === undefined) return null;
  const problems = [
    !variantId || !VARIANT_ID.test(variantId) ? 'data-variant-id' : null,
    !cartAddUrl || !CART_ADD_ROUTE.test(cartAddUrl) ? 'data-cart-add-url' : null,
    !cartUrl || !CART_ROUTE.test(cartUrl) ? 'data-cart-url' : null,
  ].filter((problem) => problem !== null);
  if (problems.length > 0 || !variantId || !cartAddUrl || !cartUrl) {
    warnings.push(
      `No "Add to cart": the cart settings are missing or wrong (${problems.join(', ')}).`,
    );
    return null;
  }
  return { variantId, addUrl: `${cartAddUrl}.js`, cartUrl };
}

/** Shopify allows at most 3 options and 2048 variants per product. */
const productSchema = z.object({
  options: z.array(z.string()).min(1).max(3),
  variants: z
    .array(
      z.object({
        id: z.union([z.number().int().positive(), z.string().regex(VARIANT_ID)]),
        options: z.array(z.string()),
      }),
    )
    .min(1)
    .max(2048),
});

function parseLabelOrder(input: EmbedInput, warnings: string[]): LabelOrderConfig | null {
  const { productJson, labelOption, labelValue, originalValue } = input;
  const given = [productJson, labelOption, labelValue, originalValue];
  if (given.every((value) => value === undefined || value === null)) return null;
  const fail = (problem: string) => {
    warnings.push(`No personalised label: ${problem}.`);
    return null;
  };
  let data: unknown;
  try {
    data = JSON.parse(productJson ?? '');
  } catch {
    return fail("the product's data is missing or not valid JSON");
  }
  const product = productSchema.safeParse(data);
  if (!product.success)
    return fail(`the product's data is wrong (${describe(product.error.issues)})`);
  if (!labelOption || !labelValue || !originalValue || labelValue === originalValue) {
    return fail('the label option or its values are missing in the block settings');
  }
  const optionIndex = product.data.options.indexOf(labelOption);
  if (optionIndex < 0) return fail(`the product has no option "${labelOption}"`);
  const variants = product.data.variants.map((variant) => ({
    id: String(variant.id),
    options: variant.options,
  }));
  for (const value of [labelValue, originalValue]) {
    if (!variants.some((variant) => variant.options[optionIndex] === value)) {
      return fail(`no variant has the option value "${value}"`);
    }
  }
  return { optionIndex, personalisedValue: labelValue, originalValue, variants };
}

/** Reads the shop's settings. Never throws: bad data falls back to the standalone defaults. */
export function parseEmbedConfig(input: EmbedInput, preferred: readonly string[]): EmbedConfig {
  const warnings: string[] = [];
  const bottles = parseBottles(input.bottlesJson, warnings);
  const offered = bottles ?? BOTTLES;
  let bottleId: string | null = null;
  if (input.bottle) {
    if (offered.some((bottle) => bottle.id === input.bottle)) bottleId = input.bottle;
    else warnings.push(`The product's bottle "${input.bottle}" is not in the shop's bottles.`);
  }
  const language = detectLanguage(input.language ? [input.language, ...preferred] : preferred);
  const cart = parseCart(input, warnings);
  const labelOrder = parseLabelOrder(input, warnings);
  return { language, bottles, bottleId, cart, labelOrder, warnings };
}
