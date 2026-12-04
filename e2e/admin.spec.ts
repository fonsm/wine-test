// The template editor in the Shopify admin (AGENTS.md, "Template editor in the Shopify admin"):
// the built admin page (dist-admin, served here at a stand-in address), with a stand-in for
// Shopify's App Bridge that answers the Admin API like a shop would.
import { expect, test, type Page } from './fixtures';
import { createI18n } from '../src/i18n';

const { t } = createI18n('en');
const ADMIN = 'https://wine-admin.example';
const APP_BRIDGE = 'https://cdn.shopify.com/shopifycloud/app-bridge.js';

const TYPES: Record<string, string> = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
};

/** What the stand-in shop answers, by the query's first word after "{" or the operation name. */
type Answers = { definitions: unknown; bottles: unknown };

async function openAdmin(page: Page, answers: Answers | null) {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.route(`${ADMIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    const file = path === '/' ? 'index.html' : path.slice(1);
    if (!/^[\w./-]+$/.test(file) || file.includes('..')) return route.fulfill({ status: 404 });
    return route.fulfill({
      path: `dist-admin/${file}`,
      contentType: TYPES[file.split('.').pop() ?? ''] ?? 'application/octet-stream',
    });
  });
  // App Bridge is Shopify's; here a stand-in that only marks itself as loaded.
  await page.route(APP_BRIDGE, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: 'window.shopify = { loaded: true };' }),
  );
  // Inside the Shopify admin, App Bridge answers "shopify:" URLs; here the stand-in shop does.
  await page.addInitScript((shop) => {
    const real = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (!url.startsWith('shopify:')) return real(input, init);
      if (!shop) throw new TypeError('URL scheme "shopify" is not supported.');
      const body = typeof init?.body === 'string' ? init.body : '{}';
      const { query } = JSON.parse(body) as { query: string };
      const data = query.includes('metaobjectDefinitions') ? shop.definitions : shop.bottles;
      return new Response(JSON.stringify({ data }), { status: 200 });
    };
  }, answers);
  await page.goto(`${ADMIN}/`);
  return requests;
}

const shop: Answers = {
  definitions: { metaobjectDefinitions: { nodes: [{ type: 'bottle', name: 'Bottle' }] } },
  bottles: {
    metaobjects: {
      nodes: [
        {
          id: 'gid://shopify/Metaobject/1',
          handle: 'schlegel-olive',
          displayName: 'Schlegel olive',
          fields: [
            { key: 'shape', value: 'schlegel-750' },
            { key: 'label_width_mm', value: '90.0' },
            { key: 'label_height_mm', value: '120.0' },
          ],
        },
        {
          id: 'gid://shopify/Metaobject/2',
          handle: 'champagne',
          displayName: 'Champagne gold',
          fields: [{ key: 'shape', value: 'champagne-750' }],
        },
      ],
    },
  },
};

test("lists the shop's bottles with their shape and label size", async ({ page }) => {
  await openAdmin(page, shop);
  await expect(page.getByRole('heading', { level: 1, name: t('admin:title') })).toBeVisible();
  const bottles = page.getByRole('list', { name: t('admin:bottles') }).getByRole('listitem');
  await expect(bottles).toHaveCount(2);
  await expect(bottles.nth(0)).toContainText('Schlegel olive');
  await expect(bottles.nth(0)).toContainText('schlegel-750');
  await expect(bottles.nth(0)).toContainText('90 × 120 mm');
  await expect(bottles.nth(1)).toContainText(t('admin:sizeMissing'));
});

test('says what is wrong when it runs outside the Shopify admin', async ({ page }) => {
  await openAdmin(page, null);
  await expect(page.getByRole('alert')).toContainText(t('admin:failed'));
  await expect(page.getByRole('alert')).toContainText('shopify');
});

test('loads only its own files and App Bridge from Shopify, nothing else', async ({ page }) => {
  const requests = await openAdmin(page, shop);
  await expect(page.getByRole('list', { name: t('admin:bottles') })).toBeVisible();
  const others = requests.filter((url) => !url.startsWith(`${ADMIN}/`) && url !== APP_BRIDGE);
  expect(others).toEqual([]);
  expect(requests).toContain(APP_BRIDGE);
});
