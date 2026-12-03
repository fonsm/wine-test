import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { createI18n, type Language } from '../i18n';
import { I18nProvider } from '../i18n/I18nContext';
import { createEmptyDesign } from '../model/schema';
import { MAX_ORDER_PDF_BYTES, SaveLabelPanel, orderPdfTooLarge } from './SaveLabelPanel';

const SAVE = { start: () => () => undefined };

function render(language: Language = 'en') {
  return renderToStaticMarkup(
    <I18nProvider language={language}>
      <SaveLabelPanel design={createEmptyDesign()} save={SAVE} />
    </I18nProvider>,
  );
}

describe('SaveLabelPanel', () => {
  it('says what happens with the PDF before the button, and links the two', () => {
    const { t } = createI18n('en');
    const html = render();
    const notice = html.indexOf(t('export:label.saveNotice'));
    expect(notice).toBeGreaterThan(-1);
    expect(notice).toBeLessThan(html.lastIndexOf(t('export:label.save')));
    const noticeId = /<p id="([^"]+)"[^>]*>[^<]*print PDF/.exec(html)?.[1];
    expect(noticeId).toBeDefined();
    expect(html).toMatch(new RegExp(`<button[^>]*aria-describedby="${String(noticeId)}"`));
  });

  it('mentions photos and the shop in the notices', () => {
    for (const key of ['export:label.saveNotice', 'export:label.notice']) {
      expect(createI18n('en').t(key)).toMatch(/photos.*shop|shop.*photos/);
      expect(createI18n('de').t(key)).toMatch(/Fotos.*Shop|Shop.*Fotos/);
    }
  });

  it('is translated', () => {
    const html = render('de');
    expect(html).toContain(createI18n('de').t('export:label.save'));
  });
});

describe('Save label in the app', () => {
  const button = createI18n('en').t('export:label.save');

  it('is offered only embedded, in the popup', () => {
    expect(renderToStaticMarkup(<App embedded labelSave={SAVE} />)).toContain(button);
    expect(renderToStaticMarkup(<App embedded />)).not.toContain(button);
    expect(renderToStaticMarkup(<App labelSave={SAVE} />)).not.toContain(button);
  });
});

describe('the order PDF size limit (Shopify accepts files up to 20 MB)', () => {
  it('is 20 MB, counted as 20,000,000 bytes to stay below the limit either way', () => {
    expect(MAX_ORDER_PDF_BYTES).toBe(20_000_000);
  });

  it('lets a PDF up to the limit through', () => {
    expect(orderPdfTooLarge(MAX_ORDER_PDF_BYTES)).toBeNull();
    expect(orderPdfTooLarge(1_000)).toBeNull();
  });

  it('stops a larger one, with its size in MB (rounded up, so it never reads as 20.0)', () => {
    expect(orderPdfTooLarge(MAX_ORDER_PDF_BYTES + 1)).toEqual({ sizeMb: '20.1', maxMb: '20' });
    expect(orderPdfTooLarge(23_456_789)).toEqual({ sizeMb: '23.5', maxMb: '20' });
  });

  it('explains it in both languages: the size, the limit, and what helps', () => {
    for (const language of ['en', 'de'] as const) {
      const { t } = createI18n(language);
      const message = t('export:label.tooLarge', { size: '23.5', max: '20' });
      expect(message, language).toContain('23.5');
      expect(message, language).toContain('20');
      expect(message, language).toMatch(language === 'en' ? /photos/ : /Fotos/);
    }
  });
});
