import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { createI18n, type Language } from '../i18n';
import { I18nProvider } from '../i18n/I18nContext';
import { createEmptyDesign } from '../model/schema';
import { AddToCartPanel } from './AddToCartPanel';
import type { CartConfig } from './config';

const CART: CartConfig = { variantId: '1', addUrl: '/cart/add.js', cartUrl: '/cart' };

function render(language: Language = 'en') {
  return renderToStaticMarkup(
    <I18nProvider language={language}>
      <AddToCartPanel design={createEmptyDesign()} cart={CART} />
    </I18nProvider>,
  );
}

describe('AddToCartPanel', () => {
  it('says what is sent to the shop before the button, and links the two', () => {
    const { t } = createI18n('en');
    const html = render();
    const notice = html.indexOf(t('export:cart.notice'));
    expect(notice).toBeGreaterThan(-1);
    expect(notice).toBeLessThan(html.indexOf(t('export:cart.add')));
    const noticeId = /<p id="([^"]+)"[^>]*>[^<]*sent to the shop/.exec(html)?.[1];
    expect(noticeId).toBeDefined();
    expect(html).toMatch(new RegExp(`<button[^>]*aria-describedby="${String(noticeId)}"`));
  });

  it('mentions photos in the notice', () => {
    expect(createI18n('en').t('export:cart.notice')).toMatch(/photos/);
    expect(createI18n('de').t('export:cart.notice')).toMatch(/Fotos/);
  });

  it('is translated', () => {
    const { t } = createI18n('de');
    const html = render('de');
    expect(html).toContain(t('export:cart.title'));
    expect(html).toContain(t('export:cart.add'));
  });
});

describe('Add to cart in the app', () => {
  const addButton = createI18n('en').t('export:cart.add');

  it('is offered when the shop page gives the cart settings', () => {
    expect(renderToStaticMarkup(<App embedded cart={CART} />)).toContain(addButton);
  });

  it('is not offered without them, and never in the standalone app', () => {
    expect(renderToStaticMarkup(<App embedded />)).not.toContain(addButton);
    expect(renderToStaticMarkup(<App />)).not.toContain(addButton);
    expect(renderToStaticMarkup(<App cart={CART} />)).not.toContain(addButton);
  });
});
