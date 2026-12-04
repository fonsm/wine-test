import { COLLAR_OFF, CURRENT_SCHEMA_VERSION } from './schema';

export type RawDesign = Record<string, unknown>;

/** A migration step from version N (the key) to N + 1. Works on unvalidated data. */
export type Migrations = Readonly<Partial<Record<number, (raw: RawDesign) => RawDesign>>>;

/** All migration steps. Add a step for every new version. */
export const MIGRATIONS: Migrations = {
  // Version 2 added the collar label: older designs have it switched off.
  1: (raw) => ({ ...raw, collar: { ...COLLAR_OFF } }),
  // Version 3 added letter spacing: older texts have none.
  2: (raw) => ({
    ...raw,
    elements: Array.isArray(raw.elements)
      ? raw.elements.map((element: unknown) => withTextStyle(element, { letterSpacingEm: 0 }))
      : raw.elements,
  }),
  // Version 4 added curved text: older texts are straight.
  3: (raw) => ({
    ...raw,
    elements: Array.isArray(raw.elements)
      ? raw.elements.map((element: unknown) => withTextStyle(element, { curveDeg: 0 }))
      : raw.elements,
  }),
  // Version 5 added graphics from the built-in library: older designs have none.
  4: (raw) => raw,
};

const isRecord = (value: unknown): value is RawDesign =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A text element with these style fields added; anything else (also broken data) unchanged. */
function withTextStyle(element: unknown, fields: RawDesign): unknown {
  if (!isRecord(element) || element.type !== 'text' || !isRecord(element.style)) return element;
  return { ...element, style: { ...element.style, ...fields } };
}

/** Upgrades raw design data from `fromVersion` to `toVersion`, one step at a time. */
export function migrateDesign(
  raw: RawDesign,
  fromVersion: number,
  migrations: Migrations = MIGRATIONS,
  toVersion: number = CURRENT_SCHEMA_VERSION,
): RawDesign {
  let current = raw;
  for (let version = fromVersion; version < toVersion; version++) {
    const step = migrations[version];
    if (!step)
      throw new Error(`No migration from version ${String(version)} to ${String(version + 1)}`);
    current = { ...step(current), schemaVersion: version + 1 };
  }
  return current;
}
