import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { createI18n, type Language } from '../i18n';
import { I18nProvider } from '../i18n/I18nContext';
import { createEmptyDesign } from '../model/schema';
import { SaveLabelPanel } from './SaveLabelPanel';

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
