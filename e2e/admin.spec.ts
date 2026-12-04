// The template editor in the Shopify admin (AGENTS.md, "Template editor in the Shopify admin"):
// the built admin page (dist-admin, served here at a stand-in address), with a stand-in for
// Shopify's App Bridge that answers the Admin API like a shop would.
import { expect, test, type Page } from './fixtures';
import { adminMessages } from '../src/admin/messages';
import { addMessages, createI18n } from '../src/i18n';
import classicTemplate from '../src/templates/data/templates/classic.json' with { type: 'json' };

addMessages('admin', adminMessages);
const { t } = createI18n('en');
const ADMIN = 'https://wine-admin.example';
const APP_BRIDGE = 'https://cdn.shopify.com/shopifycloud/app-bridge.js';

const TYPES: Record<string, string> = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
};

/** What the stand-in shop answers; templates by id. Saves are recorded in window.shopCalls. */
type Answers = { definitions: unknown; bottles: unknown; templates?: Record<string, unknown> };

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
      const { query, variables } = JSON.parse(body) as {
        query: string;
        variables: Record<string, unknown>;
      };
      const calls = ((window as unknown as { shopCalls?: unknown[] }).shopCalls ??= []);
      let data: unknown;
      if (query.includes('metaobjectDefinitions')) data = shop.definitions;
      else if (query.includes('metaobjects(type') && variables.type === 'label_template') {
        data = { metaobjects: { nodes: Object.values(shop.templates ?? {}) } };
      } else if (query.includes('metaobjects(type')) data = shop.bottles;
      else if (query.includes('nodes(ids')) {
        const ids = variables.ids as string[];
        data = { nodes: ids.map((id) => shop.templates?.[id] ?? null) };
      } else if (query.includes('metaobjectCreate')) {
        calls.push({ create: variables });
        data = {
          metaobjectCreate: { metaobject: { id: 'gid://shopify/Metaobject/new' }, userErrors: [] },
        };
      } else if (query.includes('metaobjectUpdate')) {
        calls.push({ update: variables });
        data = {
          metaobjectUpdate: { metaobject: { id: variables.id as string }, userErrors: [] },
        };
      }
      return new Response(JSON.stringify({ data }), { status: 200 });
    };
  }, answers);
  await page.goto(`${ADMIN}/`);
  return requests;
}

const shop: Answers = {
  definitions: {
    metaobjectDefinitions: {
      nodes: [
        { type: 'bottle', name: 'Bottle' },
        { type: 'label_template', name: 'Label template' },
      ],
    },
  },
  templates: {
    'gid://shopify/Metaobject/20': {
      id: 'gid://shopify/Metaobject/20',
      handle: 'silver-wide',
      displayName: 'Silver wide',
      fields: [
        { key: 'name', value: 'Silver wide' },
        {
          key: 'design',
          value: JSON.stringify({ ...classicTemplate, labelSize: { widthMm: 100, heightMm: 80 } }),
        },
      ],
    },
    'gid://shopify/Metaobject/10': {
      id: 'gid://shopify/Metaobject/10',
      handle: 'gold-classic',
      fields: [
        { key: 'name', value: 'Gold classic' },
        { key: 'design', value: JSON.stringify(classicTemplate) },
      ],
    },
  },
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
            { key: 'templates', value: '["gid://shopify/Metaobject/10"]' },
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

type ShopCall = { create?: Record<string, unknown>; update?: Record<string, unknown> };
const shopCalls = (page: Page) =>
  page.evaluate(() => (window as unknown as { shopCalls?: unknown[] }).shopCalls ?? []) as Promise<
    ShopCall[]
  >;
/** The value of a field in a recorded mutation. */
const fieldOf = (call: ShopCall | undefined, key: string) => {
  const input = (call?.create ?? call?.update)?.metaobject as
    { fields: { key: string; value: string }[] } | undefined;
  return input?.fields.find((field) => field.key === key)?.value;
};

async function openBottle(page: Page, name: string) {
  await openAdmin(page, shop);
  await page
    .getByRole('list', { name: t('admin:bottles') })
    .getByRole('button', { name: new RegExp(name) })
    .click();
}

test("shows a bottle's templates with a drawn preview", async ({ page }) => {
  await openBottle(page, 'Schlegel olive');
  await expect(page.getByRole('heading', { level: 2, name: 'Schlegel olive' })).toBeVisible();
  const templates = page.getByRole('list', { name: t('admin:templates') }).getByRole('listitem');
  await expect(templates).toHaveCount(1);
  await expect(templates.first()).toContainText('Gold classic');
  await expect(templates.first().locator('img')).toHaveAttribute('src', /^data:image\/png/, {
    timeout: 20_000,
  });
  await expect(page.getByRole('button', { name: t('admin:newTemplate') })).toBeVisible();
});

test('edits a template at the bottle size and saves it to the shop', async ({ page }) => {
  await openBottle(page, 'Schlegel olive');
  await page.getByRole('button', { name: `${t('admin:edit')}: Gold classic` }).click();
  const name = page.getByLabel(t('admin:templateName'));
  await expect(name).toHaveValue('Gold classic');
  // The designer, with the template's label, and no bottle or size choice.
  await expect(page.getByTestId('label-canvas')).toBeVisible();
  await expect(page.getByRole('group', { name: t('templates:bottles') })).toHaveCount(0);
  await expect(page.getByLabel(t('editor:labelSize.title'), { exact: true })).toHaveCount(0);

  await name.fill('Gold classic 2');
  await page.getByRole('button', { name: t('admin:save') }).click();
  await expect(page.getByRole('status')).toHaveText(t('admin:saved'));
  const [call] = await shopCalls(page);
  expect(call?.update?.id).toBe('gid://shopify/Metaobject/10');
  expect(fieldOf(call, 'name')).toBe('Gold classic 2');
  const design = JSON.parse(fieldOf(call, 'design') ?? '{}') as {
    labelSize: unknown;
    elements: unknown[];
  };
  expect(design.labelSize).toEqual({ widthMm: 90, heightMm: 120 });
  expect(design.elements.length).toBe(classicTemplate.elements.length);
});

test('creates a new template for the bottle and links it', async ({ page }) => {
  await openBottle(page, 'Schlegel olive');
  await page.getByRole('button', { name: t('admin:newTemplate') }).click();
  await page.getByLabel(t('admin:templateName')).fill('Riesling 2025');
  await page.getByRole('button', { name: t('editor:addText') }).click();
  await page.getByRole('button', { name: t('admin:save') }).click();
  await expect(page.getByRole('status')).toHaveText(t('admin:saved'));
  const [create, link] = await shopCalls(page);
  expect(fieldOf(create, 'name')).toBe('Riesling 2025');
  expect(create?.create?.metaobject).toMatchObject({ type: 'label_template' });
  expect(link?.update?.id).toBe('gid://shopify/Metaobject/1');
  expect(fieldOf(link, 'templates')).toBe(
    JSON.stringify(['gid://shopify/Metaobject/10', 'gid://shopify/Metaobject/new']),
  );
});

test('unlinks a template from the bottle after a confirmation, without deleting it', async ({
  page,
}) => {
  await openBottle(page, 'Schlegel olive');
  await page.getByRole('button', { name: `${t('admin:unlink')}: Gold classic` }).click();
  expect(await shopCalls(page)).toEqual([]);
  await page.getByRole('button', { name: t('admin:confirmUnlink') }).click();
  await expect(page.getByRole('list', { name: t('admin:templates') })).toHaveCount(0);
  const [call] = await shopCalls(page);
  expect(call?.update?.id).toBe('gid://shopify/Metaobject/1');
  expect(fieldOf(call, 'templates')).toBe('[]');
  expect((await shopCalls(page)).some((each) => each.create)).toBe(false);
});

test('adds an existing template of the shop to the bottle', async ({ page }) => {
  await openBottle(page, 'Schlegel olive');
  await page.getByRole('button', { name: t('admin:addExisting') }).click();
  const choices = page.getByRole('list', { name: t('admin:otherTemplates') }).getByRole('listitem');
  // Only templates the bottle does not have yet; one made for another size says so.
  await expect(choices).toHaveCount(1);
  await expect(choices.first()).toContainText('Silver wide');
  await expect(choices.first()).toContainText(t('admin:otherSize', { size: '100 × 80 mm' }));

  await page.getByRole('button', { name: `${t('admin:add')}: Silver wide` }).click();
  const linked = page.getByRole('list', { name: t('admin:templates') }).getByRole('listitem');
  await expect(linked).toHaveCount(2);
  await expect(linked.nth(1)).toContainText('Silver wide');
  const [call] = await shopCalls(page);
  expect(call?.update?.id).toBe('gid://shopify/Metaobject/1');
  expect(fieldOf(call, 'templates')).toBe(
    JSON.stringify(['gid://shopify/Metaobject/10', 'gid://shopify/Metaobject/20']),
  );
});

test('finds a template to add by its name', async ({ page }) => {
  await openBottle(page, 'Champagne gold');
  await page.getByRole('button', { name: t('admin:addExisting') }).click();
  const choices = page.getByRole('list', { name: t('admin:otherTemplates') }).getByRole('listitem');
  await expect(choices).toHaveCount(2);
  await page.getByLabel(t('admin:search')).fill('silver');
  await expect(choices).toHaveCount(1);
  await expect(choices.first()).toContainText('Silver wide');
});

test('"Licences" in the template editor shows the notices', async ({ page }) => {
  await openBottle(page, 'Schlegel olive');
  await page.getByRole('button', { name: `${t('admin:edit')}: Gold classic` }).click();
  await page.getByRole('button', { name: t('editor:licences') }).click();
  const notices = page.getByRole('dialog', { name: t('editor:licencesTitle') });
  await expect(notices.getByTestId('licence-notices')).toHaveText(/^zod \d+\.\d+\.\d+ \(MIT\)$/m);
});
