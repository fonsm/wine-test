// The product's variants with and without a personalised label (see LabelOrderConfig).
import type { LabelOrderConfig } from './config';

export type LabelChoice = 'personalised' | 'original';

const valueOf = (config: LabelOrderConfig, choice: LabelChoice) =>
  choice === 'personalised' ? config.personalisedValue : config.originalValue;

/** Whether the variant is one with a personalised label. */
export function isPersonalised(config: LabelOrderConfig, variantId: string): boolean {
  const variant = config.variants.find((entry) => entry.id === variantId);
  return variant?.options[config.optionIndex] === config.personalisedValue;
}

/**
 * The variant with the same other options as `variantId` and the chosen label, or null if the
 * product has none (or `variantId` is not one of its variants).
 */
export function variantWithLabel(
  config: LabelOrderConfig,
  variantId: string,
  choice: LabelChoice,
): string | null {
  const current = config.variants.find((entry) => entry.id === variantId);
  if (!current) return null;
  const wanted = valueOf(config, choice);
  const match = config.variants.find((entry) =>
    entry.options.every((value, index) =>
      index === config.optionIndex ? value === wanted : value === current.options[index],
    ),
  );
  return match?.id ?? null;
}
