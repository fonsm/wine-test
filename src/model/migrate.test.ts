import { describe, expect, it } from 'vitest';
import { MIGRATIONS, migrateDesign, type Migrations } from './migrate';
import { CURRENT_SCHEMA_VERSION } from './schema';

describe('migrateDesign', () => {
  it('version 2 added the collar label, 3 letter spacing, 4 curved text, 5 graphics', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(5);
    expect(Object.keys(MIGRATIONS)).toEqual(['1', '2', '3', '4']);
  });

  it('a version 4 design stays as it is: version 5 only adds graphics', () => {
    const raw = { schemaVersion: 4, elements: [{ id: 't', type: 'text', style: {} }] };
    expect(migrateDesign(raw, 4)).toEqual({ ...raw, schemaVersion: 5 });
  });

  it('a version 1 design gets the collar label, switched off', () => {
    const upgraded = migrateDesign({ schemaVersion: 1, elements: [] }, 1, MIGRATIONS, 2);
    expect(upgraded).toEqual({
      schemaVersion: 2,
      elements: [],
      collar: { enabled: false, text: '', background: '#ffffff' },
    });
  });

  it('a version 2 design gets letter spacing 0 on its texts, and nothing else changes', () => {
    const text = { id: 't', type: 'text', style: { fontFamily: 'Inter', align: 'center' } };
    const shape = { id: 's', type: 'shape', style: { fill: '#ffffff' } };
    const upgraded = migrateDesign({ schemaVersion: 2, elements: [text, shape] }, 2, MIGRATIONS, 3);
    expect(upgraded).toEqual({
      schemaVersion: 3,
      elements: [{ ...text, style: { ...text.style, letterSpacingEm: 0 } }, shape],
    });
  });

  it('leaves broken version 2 data for the schema to report', () => {
    expect(migrateDesign({ schemaVersion: 2, elements: 'x' }, 2, MIGRATIONS, 3)).toEqual({
      schemaVersion: 3,
      elements: 'x',
    });
    expect(
      migrateDesign({ schemaVersion: 2, elements: [null, { type: 'text' }] }, 2, MIGRATIONS, 3),
    ).toEqual({
      schemaVersion: 3,
      elements: [null, { type: 'text' }],
    });
  });

  it('a version 3 design gets straight texts (curve 0), and nothing else changes', () => {
    const text = { id: 't', type: 'text', style: { letterSpacingEm: 0.1 } };
    const shape = { id: 's', type: 'shape', style: { fill: '#ffffff' } };
    expect(
      migrateDesign({ schemaVersion: 3, elements: [text, shape, null] }, 3, MIGRATIONS, 4),
    ).toEqual({
      schemaVersion: 4,
      elements: [{ ...text, style: { ...text.style, curveDeg: 0 } }, shape, null],
    });
  });

  it('returns a current-version design unchanged', () => {
    const raw = { schemaVersion: CURRENT_SCHEMA_VERSION, a: 1 };
    expect(migrateDesign(raw, CURRENT_SCHEMA_VERSION)).toEqual(raw);
  });

  it('applies each step in order and sets the new version', () => {
    const steps: Migrations = {
      1: (raw) => ({ ...raw, steps: ['1→2'] }),
      2: (raw) => ({ ...raw, steps: [...(raw.steps as string[]), '2→3'] }),
    };
    expect(migrateDesign({ schemaVersion: 1 }, 1, steps, 3)).toEqual({
      schemaVersion: 3,
      steps: ['1→2', '2→3'],
    });
  });

  it('throws if a step is missing', () => {
    expect(() => migrateDesign({ schemaVersion: 1 }, 1, {}, 2)).toThrow(/1 to 2/);
  });
});
