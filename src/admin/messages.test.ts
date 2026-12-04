import { describe, expect, it } from 'vitest';
import { addMessages, createI18n } from '../i18n';
import { adminMessages } from './messages';

addMessages('admin', adminMessages);

describe('admin messages (the template editor in the Shopify admin)', () => {
  it('has the same keys in German and English', () => {
    expect(Object.keys(adminMessages.de).sort()).toEqual(Object.keys(adminMessages.en).sort());
  });

  it('has translated, non-empty texts in both languages', () => {
    const de = createI18n('de').t;
    const en = createI18n('en').t;
    for (const key of Object.keys(adminMessages.en)) {
      expect(en(`admin:${key}`)).not.toContain('admin:');
      expect(de(`admin:${key}`), key).not.toBe(en(`admin:${key}`));
    }
  });
});
