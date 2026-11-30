// Settings the shop page gives the embedded app (Shopify integration, see README):
//   <div data-wine-label-designer data-language="de">
//     <script type="application/json" data-bottle>{ …the product's bottle (metaobject)… }</script>
//   </div>
// For the personalised label (a variant of the product), also data-label-option="Label",
// data-label-value="Personalised label", data-original-value="Original label" and
//     <script type="application/json" data-product>{ "options": […], "variants": […] }</script>
// Everything is read from the page itself; nothing is fetched. The bottle is chosen on the
// product in the shop admin, so the app offers no bottle choice (decided by the project owner,
// 2026-11-30). Its data is typed in the admin, so it is checked like a built-in bottle; without
// a valid one, the app uses the standard bottle.
import { z } from 'zod';
import { detectLanguage, type Language } from '../i18n';
import { bottleFromParams, bottleParamsSchema, type BottleShape } from '../templates/bottles';

const MAX_NAME_LENGTH = 80;

export interface EmbedInput {
  /** data-language: the shop's language, for example "de" or "de-DE". */
  language: string | undefined;
  /** The text of the JSON script with the product's bottle, or null if there is none. */
  bottleJson: string | null;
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

export interface EmbedConfig {
  language: Language;
  /** The product's bottle, or null: then the standard bottle. */
  bottle: BottleShape | null;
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

function parseBottle(json: string | null, warnings: string[]): BottleShape | null {
  const fallback = (problem: string) => {
    warnings.push(`The product's bottle: ${problem}; using the standard bottle.`);
    return null;
  };
  if (json === null || json.trim() === '' || json.trim() === 'null') {
    return fallback('the product has no bottle (metafield custom.bottle)');
  }
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return fallback('the data is not valid JSON');
  }
  const named = shopEntrySchema.safeParse(data);
  if (!named.success || Array.isArray(data)) {
    return fallback(named.success ? 'expected one bottle' : describe(named.error.issues));
  }
  const { name, ...params } = named.data;
  const parsed = bottleParamsSchema.safeParse(params);
  if (!parsed.success) return fallback(describe(parsed.error.issues));
  return { ...bottleFromParams(parsed.data), name: name.slice(0, MAX_NAME_LENGTH) };
}

const VARIANT_ID = /^\d{1,20}$/;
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
  const bottle = parseBottle(input.bottleJson, warnings);
  const language = detectLanguage(input.language ? [input.language, ...preferred] : preferred);
  const labelOrder = parseLabelOrder(input, warnings);
  return { language, bottle, labelOrder, warnings };
}
