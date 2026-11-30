// The app embedded in a shop page, as in Shopify (see README, "Shopify"): the page comes from
// the shop's domain, the app's files from a CDN. Both are simulated here; Playwright answers
// every request itself, so nothing reaches the internet.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from './fixtures';
import { createI18n } from '../src/i18n';
import { IMAGE_INPUT, captureDownloads, chooseFile, download } from './helpers';
import { privacyProblems, recordRequests, type AllowedSource } from './privacy';

const SHOP = 'https://wine-shop.example';
const PRODUCT_PATH = '/products/custom-label';
const CDN = 'https://cdn.shop.example';
/** The shop's AJAX cart endpoint (data-cart-add-url in product.html, plus ".js"). */
const CART_ADD = `${SHOP}/cart/add.js`;
const VARIANT_ID = '45123456789012';
const ASSETS = '/extensions/test-extension/assets/';

const de = createI18n('de').t;
const USER_TEXT = 'Weingut Geheim W4R';
const PHOTO_NAME = 'hof-foto-P2M.jpg';

const CONTENT_TYPES: Record<string, string> = {
  js: 'text/javascript',
  css: 'text/css',
  ttf: 'font/ttf',
  png: 'image/png',
};

/** Serves the fake shop page and the built embed files (dist-embed) as the CDN. */
async function openShop(
  page: Page,
  shopPage = 'e2e/shop/product.html',
): Promise<ReturnType<typeof recordRequests>> {
  const recorder = recordRequests(page);
  await page.route(`${SHOP}/**`, (route) => {
    const request = route.request();
    if (request.url() === CART_ADD && request.method() === 'POST') {
      // Like Shopify: the added line item, with the stored file's URL as the property.
      return route.fulfill({
        json: {
          id: 1,
          variant_id: Number(VARIANT_ID),
          quantity: 1,
          properties: { 'Label PDF': 'https://cdn.shopify.example/s/files/1/uploads/abc.pdf' },
        },
      });
    }
    return new URL(request.url()).pathname === PRODUCT_PATH
      ? route.fulfill({ path: shopPage, contentType: 'text/html' })
      : route.fulfill({ status: 404 });
  });
  await page.route(`${CDN}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    const name = pathname.slice(ASSETS.length);
    if (!pathname.startsWith(ASSETS) || !/^[\w.-]+$/.test(name)) {
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({
      path: `dist-embed/${name}`,
      contentType: CONTENT_TYPES[name.split('.').pop() ?? ''] ?? 'application/octet-stream',
      // Like Shopify's CDN: module scripts and fonts from another origin need CORS.
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  // The theme's own fonts (see product.html). Answered here so a request is recorded, not sent.
  await page.route('https://theme-fonts.example/**', (route) =>
    route.fulfill({ status: 200, body: '', headers: { 'access-control-allow-origin': '*' } }),
  );
  await page.goto(`${SHOP}${PRODUCT_PATH}`);
  return recorder;
}

const SOURCES: AllowedSource[] = [
  { origin: SHOP, paths: new RegExp(`^${PRODUCT_PATH}$`) },
  { origin: CDN, paths: new RegExp(`^${ASSETS}[\\w.-]+$`) },
];

const bottles = (page: Page) => page.getByRole('group', { name: de('templates:bottles') });

test("runs in the shop page in the shop's language, with the shop's bottles", async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await openShop(page);

  await expect(page.getByRole('region', { name: de('app:title') })).toBeVisible();
  await expect(page.getByRole('heading', { name: de('templates:title') })).toBeVisible();
  await expect(bottles(page).getByRole('button')).toHaveText([
    'Riesling-Flasche (Shop)',
    'Spätburgunder-Flasche (Shop)',
  ]);
  await expect(bottles(page).getByRole('button', { pressed: true })).toHaveText(
    'Riesling-Flasche (Shop)',
  );
  const preview = page.getByTestId('bottle-preview');
  await expect(preview).toHaveAttribute('data-bottle', 'shop-schlegel');
  await expect(preview).toHaveAttribute('data-mode', /3d|flat/, { timeout: 20_000 });

  // The badly typed shop bottle is skipped and reported on the console, not shown.
  expect(warnings.join('\n')).toContain('typo');

  // The page stays the shop's: its title, language, single <main> and <h1>; nothing stored.
  expect(await page.title()).toBe('Eigenes Etikett – Testshop');
  expect(await page.locator('html').getAttribute('lang')).toBe('de');
  await expect(page.locator('main')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eigenes Etikett');
  await expect(page.getByRole('button', { name: 'Deutsch (DE)' })).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test("the shop theme's CSS does not change the app", async ({ page }) => {
  const look = (target: ReturnType<Page['getByRole']>) =>
    target.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        fontSize: style.fontSize,
        fontFamily: style.fontFamily,
        color: style.color,
        background: style.backgroundColor,
        letterSpacing: style.letterSpacing,
        textTransform: style.textTransform,
        lineHeight: style.lineHeight,
        borderRadius: style.borderRadius,
        boxSizing: style.boxSizing,
      };
    });
  const targets = (target: Page) => [
    target.getByRole('heading', { name: de('templates:title') }),
    target.getByRole('button', { name: de('editor:addText') }),
    target.getByRole('combobox', { name: de('editor:labelSize.title') }),
  ];

  // The same elements in the standalone app, in German.
  await page.goto('/');
  await page.getByRole('button', { name: 'Deutsch (DE)' }).click();
  const standalone = await Promise.all(targets(page).map(look));

  await openShop(page);
  await expect(page.getByRole('heading', { name: de('templates:title') })).toBeVisible();
  expect(await Promise.all(targets(page).map(look))).toEqual(standalone);
});

test('in a narrow column on a wide screen, and on a right-to-left page, the layout holds', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openShop(page);
  const host = page.locator('#wine-label-designer');
  const stage = page.getByTestId('label-canvas');
  const panel = page.getByRole('heading', { name: de('templates:title') });
  await expect(panel).toBeVisible();

  // Wide column: the panel is next to the label.
  const wide = { stage: await stage.boundingBox(), panel: await panel.boundingBox() };
  expect(wide.panel?.x).toBeGreaterThan((wide.stage?.x ?? 0) + (wide.stage?.width ?? 0) - 1);

  // A product column of 400 px with an RTL page around it (for example an Arabic theme).
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
    const element = document.querySelector<HTMLElement>('#wine-label-designer');
    if (element) element.style.width = '400px';
  });
  await expect
    .poll(async () => (await panel.boundingBox())?.y ?? 0)
    .toBeGreaterThan(
      ((await stage.boundingBox())?.y ?? 0) + ((await stage.boundingBox())?.height ?? 0) - 1,
    );
  const box = await host.boundingBox();
  for (const target of [stage, panel, page.getByRole('button', { name: de('editor:addText') })]) {
    const inner = await target.boundingBox();
    expect(inner?.x ?? -1).toBeGreaterThanOrEqual((box?.x ?? 0) - 1);
    expect((inner?.x ?? 0) + (inner?.width ?? 0)).toBeLessThanOrEqual(
      (box?.x ?? 0) + (box?.width ?? 0) + 1,
    );
  }
  expect(
    await page
      .getByRole('button', { name: de('editor:addText') })
      .evaluate((element) => getComputedStyle(element).direction),
  ).toBe('ltr');
});

test('takes the full width also in theme layouts that size blocks to their content', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openShop(page);
  await expect(page.getByRole('heading', { name: de('templates:title') })).toBeVisible();
  const host = page.locator('#wine-label-designer');
  const panel = page.getByRole('heading', { name: de('templates:title') });

  // How themes lay out the blocks of a section (the designer's element is a child of <main>).
  // Flex and block layouts give the block a width: the designer takes all of it. Layouts that
  // size a block only by its content (inline-block, an auto grid column) give it none: then
  // the designer takes the phone width instead of collapsing.
  const layouts = [
    {
      name: 'flex column, items at the start',
      css: 'display:flex;flex-direction:column;align-items:flex-start',
      full: true,
    },
    { name: 'flex row', css: 'display:flex;flex-direction:row', full: true },
    { name: 'block', css: 'display:block', full: true },
    {
      name: 'grid with an auto column',
      css: 'display:grid;grid-template-columns:auto;justify-content:start',
      full: false,
    },
    { name: 'inline-block wrapper', css: 'display:block', wrap: true, full: false },
  ];
  for (const { name, css, wrap = false, full } of layouts) {
    await page.evaluate(
      ([style, wrapIt]) => {
        const main = document.querySelector('main');
        const element = document.querySelector<HTMLElement>('#wine-label-designer');
        if (!main || !element) return;
        main.setAttribute('style', style ?? '');
        if (wrapIt === 'true') {
          const wrapper = document.createElement('div');
          wrapper.style.display = 'inline-block';
          main.insertBefore(wrapper, element);
          wrapper.append(element);
        }
      },
      [css, String(wrap)],
    );
    // The room for the designer: the section's width, less what other items take in a row.
    const available = await page.locator('main').evaluate((main) => {
      const style = getComputedStyle(main);
      if (style.display !== 'flex' || style.flexDirection !== 'row') return main.clientWidth;
      const others = [...main.children].filter(
        (child) => !child.contains(document.querySelector('#wine-label-designer')),
      );
      const gaps = parseFloat(style.columnGap) || 0;
      return (
        main.clientWidth -
        others.reduce((sum, child) => sum + child.getBoundingClientRect().width + gaps, 0)
      );
    });
    const width = async () => (await host.boundingBox())?.width ?? 0;
    // Wait for the layout (slow with software graphics), then check with the measured value,
    // so a failure shows the width.
    const minimum = full ? available * 0.95 : 319;
    await expect
      .poll(width, { timeout: 15_000 })
      .toBeGreaterThanOrEqual(minimum)
      .catch(() => undefined);
    expect(await width(), name).toBeGreaterThanOrEqual(minimum);
    expect(await width(), name).toBeLessThanOrEqual(available + 1);
    // The app inside is usable at that width.
    expect((await panel.boundingBox())?.width ?? 0, name).toBeGreaterThan(200);
  }
});

test('fits padded sections on a small phone in every theme layout, without sideways scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openShop(page);
  await expect(page.getByRole('heading', { name: de('templates:title') })).toBeVisible();
  const host = page.locator('#wine-label-designer');

  // Themes pad their sections, so less than the 320 px fallback is left. The designer must
  // shrink to the room it gets in every layout, also those that size a block by its content.
  const layouts = [
    {
      name: 'flex column, items at the start',
      css: 'display:flex;flex-direction:column;align-items:flex-start',
    },
    { name: 'flex row, wrapping', css: 'display:flex;flex-direction:row;flex-wrap:wrap' },
    { name: 'block', css: 'display:block' },
    {
      name: 'grid with an auto column',
      css: 'display:grid;grid-template-columns:auto;justify-content:start',
    },
    { name: 'inline-block wrapper', css: 'display:block', wrap: true },
  ];
  for (const { name, css, wrap = false } of layouts) {
    await page.evaluate(
      ([style, wrapIt]) => {
        const main = document.querySelector('main');
        const element = document.querySelector<HTMLElement>('#wine-label-designer');
        if (!main || !element) return;
        main.setAttribute('style', `${style ?? ''};padding:0 24px;box-sizing:border-box`);
        const old = document.querySelector('[data-test-wrapper]');
        if (old) old.replaceWith(element);
        if (wrapIt === 'true') {
          const wrapper = document.createElement('div');
          wrapper.dataset.testWrapper = '';
          wrapper.style.display = 'inline-block';
          main.insertBefore(wrapper, element);
          wrapper.append(element);
        }
      },
      [css, String(wrap)],
    );
    // The section's content box: its width less the padding.
    const room = await page.locator('main').evaluate((main) => {
      const box = main.getBoundingClientRect();
      const style = getComputedStyle(main);
      return {
        left: box.left + parseFloat(style.paddingLeft),
        right: box.right - parseFloat(style.paddingRight),
      };
    });
    const edges = async () => {
      const box = await host.boundingBox();
      return { left: box?.x ?? 0, right: (box?.x ?? 0) + (box?.width ?? 0) };
    };
    await expect
      .poll(async () => (await edges()).right, { timeout: 15_000 })
      .toBeLessThanOrEqual(room.right + 1)
      .catch(() => undefined);
    const { left, right } = await edges();
    expect(right, name).toBeLessThanOrEqual(room.right + 1);
    expect(right - left, name).toBeGreaterThan(200);
    expect(
      await page.evaluate(() => {
        const root = document.documentElement;
        return root.scrollWidth - root.clientWidth;
      }),
      `${name}: sideways scrolling`,
    ).toBeLessThanOrEqual(0);
  }
});

test('no accessibility problems in the embedded app (WCAG 2.2 A and AA, as a11y.spec.ts)', async ({
  page,
}) => {
  for (const size of [
    { width: 1280, height: 900 },
    { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await openShop(page);
    await expect(page.getByTestId('bottle-preview')).toHaveAttribute('data-mode', /3d|flat/, {
      timeout: 20_000,
    });
    // Only the app: the shop page around it is the theme's responsibility.
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .include('#wine-label-designer')
      .analyze();
    expect(
      violations.map(
        (violation) =>
          `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`,
      ),
      `${String(size.width)} px`,
    ).toEqual([]);
    // No horizontal scrolling on a small phone.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      size.width,
    );
  }
});

test("full flow: only the shop page and the app's files on the CDN, nothing about the user", async ({
  page,
  context,
}) => {
  await captureDownloads(page);
  const { requests: recordedRequests, sockets } = await openShop(page);
  await expect(page.getByTestId('bottle-preview')).toHaveAttribute('data-mode', /3d|flat/, {
    timeout: 20_000,
  });

  // Template (loads its fonts from the CDN), own text, other bottle, photo, PDF.
  await page
    .getByRole('group', { name: de('templates:templates') })
    .getByRole('button', { name: de('templates:templateNames.classic') })
    .click();
  const layers = page.getByRole('list', { name: de('editor:layers') });
  await layers.getByRole('button', { name: 'Spätburgunder' }).click();
  await page.getByLabel(de('editor:fields.text'), { exact: true }).fill(USER_TEXT);
  await bottles(page).getByRole('button', { name: 'Spätburgunder-Flasche (Shop)' }).click();
  await expect(page.getByTestId('bottle-preview')).toHaveAttribute('data-bottle', 'shop-burgund');
  await chooseFile(page, IMAGE_INPUT, PHOTO_NAME, 'image/jpeg', {
    canvas: { type: 'image/jpeg', width: 1200, height: 900 },
  });
  await expect(layers.getByRole('button', { name: de('editor:imageLayer') })).toBeVisible();
  const { bytes } = await download(page, de('export:download'));
  expect(new TextDecoder('latin1').decode(bytes.slice(0, 5))).toBe('%PDF-');
  await expect(page.getByTestId('export-status')).toHaveText(de('export:done'));

  const requests = await recordedRequests();

  // Every element of the app (the root and all inside it; the <link> next to it shows no
  // text) names only generic fonts or the app's own label fonts (WLD …),
  // never a name the theme could define and load from elsewhere.
  const named = await page.locator('#wine-label-designer').evaluate((host) => {
    const families = new Set<string>();
    for (const element of host.shadowRoot?.querySelectorAll('.wld-root, .wld-root *') ?? []) {
      for (const family of getComputedStyle(element).fontFamily.split(',')) {
        families.add(family.trim().replace(/^"|"$/g, ''));
      }
    }
    return [...families];
  });
  expect(
    named.filter(
      (family) => !/^(system-ui|sans-serif|serif|cursive|monospace|WLD .+)$/.test(family),
    ),
  ).toEqual([]);

  // The label fonts came from the CDN and are in use, under the app's own names; the theme's
  // font with the same name (product.html) was never loaded.
  // Shopify accepts no font files in an extension, so each font comes as a script.
  const fromCdn = requests.filter(({ url }) => url.startsWith(CDN)).map(({ url }) => url);
  expect(fromCdn.some((url) => /\/wld-PlayfairDisplay-[\w-]+\.js$/.test(url))).toBe(true);
  expect(fromCdn.filter((url) => !/\.(jpe?g|js|css|png|svg|json|wasm)$/.test(url))).toEqual([]);
  expect(await page.evaluate(() => document.fonts.check('16px "WLD Playfair Display"'))).toBe(true);

  expect(
    privacyProblems(requests, { sources: SOURCES, userData: [USER_TEXT, PHOTO_NAME] }),
  ).toEqual([]);
  expect(sockets).toEqual([]);

  // Nothing stored: no cookies, no web storage, no IndexedDB, no service worker.
  expect(await context.cookies()).toEqual([]);
  const stored = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookie: document.cookie,
    workers: (await navigator.serviceWorker.getRegistrations()).length,
    databases: (await indexedDB.databases()).length,
  }));
  expect(stored).toEqual({ local: [], session: [], cookie: '', workers: 0, databases: 0 });
});

/** A label with the user's own text and photo, as in the full flow above. */
async function makeLabel(page: Page) {
  await expect(page.getByTestId('bottle-preview')).toHaveAttribute('data-mode', /3d|flat/, {
    timeout: 20_000,
  });
  await page
    .getByRole('group', { name: de('templates:templates') })
    .getByRole('button', { name: de('templates:templateNames.classic') })
    .click();
  const layers = page.getByRole('list', { name: de('editor:layers') });
  await layers.getByRole('button', { name: 'Spätburgunder' }).click();
  await page.getByLabel(de('editor:fields.text'), { exact: true }).fill(USER_TEXT);
  await chooseFile(page, IMAGE_INPUT, PHOTO_NAME, 'image/jpeg', {
    canvas: { type: 'image/jpeg', width: 1200, height: 900 },
  });
  await expect(layers.getByRole('button', { name: de('editor:imageLayer') })).toBeVisible();
}

test("Add to cart: after the notice, one POST with the PDF to the shop's own cart, nothing else", async ({
  page,
}) => {
  const { requests: recordedRequests } = await openShop(page);
  await makeLabel(page);

  const button = page.getByRole('button', { name: de('export:cart.add') });
  await expect(page.getByText(de('export:cart.notice'))).toBeVisible();
  await expect(button).toHaveAccessibleDescription(de('export:cart.notice'));

  const sent = page.waitForRequest((request) => request.method() !== 'GET');
  await button.click();
  const upload = await sent;
  await expect(page.getByTestId('cart-status')).toContainText(de('export:cart.done'));
  await expect(page.getByRole('link', { name: de('export:cart.viewCart') })).toHaveAttribute(
    'href',
    '/cart',
  );

  // The request: the shop's own cart endpoint, the variant, quantity 1 and the PDF only.
  expect(upload.method()).toBe('POST');
  expect(upload.url()).toBe(CART_ADD);
  // As text: the PDF's bytes are not exact here, but the form's parts and markers are.
  const body = upload.postData() ?? '';
  expect([...body.matchAll(/; name="([^"]+)"/g)].map((match) => match[1])).toEqual([
    'id',
    'quantity',
    'properties[Label PDF]',
  ]);
  expect(body).toMatch(new RegExp(`name="id"\\r\\n\\r\\n${VARIANT_ID}\\r\\n`));
  expect(body).toMatch(/name="quantity"\r\n\r\n1\r\n/);
  expect(body).toContain('filename="wine-label.pdf"');
  expect(body).toContain('Content-Type: application/pdf');
  expect(body).toContain('%PDF-');
  // The user's data is only inside the PDF: not in the address, the headers or the file name.
  const outside = [upload.url(), ...Object.values(await upload.allHeaders())].join('\n');
  expect(outside).not.toContain(USER_TEXT);
  expect(outside).not.toContain(PHOTO_NAME);
  expect(body).not.toContain(PHOTO_NAME);

  // Every other request follows the usual rules, and this was the only one that sent data.
  const requests = await recordedRequests();
  const others = requests.filter(
    (request) => !(request.method === 'POST' && request.url === CART_ADD),
  );
  expect(requests.length - others.length).toBe(1);
  expect(privacyProblems(others, { sources: SOURCES, userData: [USER_TEXT, PHOTO_NAME] })).toEqual(
    [],
  );
});

test.describe('when the shop refuses', () => {
  // The browser itself logs the refused request (HTTP 422) as a console error.
  test.use({ expectedConsoleErrors: [/status of 422/] });

  test('Add to cart says so', async ({ page }) => {
    await openShop(page);
    // Registered last, so it answers instead of the shop route in openShop.
    await page.route(CART_ADD, (route) =>
      route.fulfill({ status: 422, json: { status: 422, description: 'Sold out' } }),
    );
    await makeLabel(page);
    await page.getByRole('button', { name: de('export:cart.add') }).click();
    await expect(page.getByRole('alert')).toHaveText(de('export:cart.failed'));
  });
});

// The personalised label (AGENTS.md, "Order upload"): a checkbox below the theme's "Add to
// cart" opens the designer in a popup; "Save label" attaches the PDF to the theme's product
// forms and selects the personalised variant. The theme's own button sends it.
test.describe('personalised label in a popup', () => {
  const LABEL_PAGE = 'e2e/shop/label-product.html';
  const checkbox = (page: Page) =>
    page.getByRole('checkbox', { name: de('export:label.checkbox') });
  const popup = (page: Page) => page.getByRole('dialog', { name: de('export:label.dialogTitle') });
  const themeAdd = (page: Page) => page.locator('#product-form-main button');
  const price = (page: Page) => page.locator('[data-theme-price]');
  const radio = (page: Page, value: string) =>
    page.locator(`[data-theme-picker] input[value="${value}"]`);

  /** The theme's cart requests: the names of the form's parts, and the whole body. */
  function cartPosts(page: Page) {
    const posts: { names: string[]; body: string }[] = [];
    page.on('request', (request) => {
      if (request.url() !== CART_ADD || request.method() !== 'POST') return;
      const body = request.postData() ?? '';
      posts.push({ names: [...body.matchAll(/; name="([^"]+)"/g)].map((m) => m[1] ?? ''), body });
    });
    return posts;
  }

  async function saveLabel(page: Page) {
    await checkbox(page).click();
    await expect(popup(page)).toBeVisible();
    await makeLabel(page);
    await popup(page)
      .getByRole('button', { name: de('export:label.save') })
      .click();
    await expect(popup(page)).toBeHidden({ timeout: 20_000 });
  }

  test('shows the checkbox with its notice; the original label is ordered without a PDF', async ({
    page,
  }) => {
    const posts = cartPosts(page);
    await openShop(page, LABEL_PAGE);
    await expect(checkbox(page)).not.toBeChecked();
    await expect(checkbox(page)).toHaveAccessibleDescription(de('export:label.notice'));
    expect(de('export:label.notice')).toMatch(/Fotos/);
    await expect(popup(page)).toBeHidden();

    await themeAdd(page).click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]?.names).toEqual(['id', 'quantity']);
    expect(posts[0]?.body).toMatch(/name="id"\r\n\r\n101\r\n/);
  });

  test('refuses "Add to cart" for the personalised variant without a label, and says why', async ({
    page,
  }) => {
    const posts = cartPosts(page);
    await openShop(page, LABEL_PAGE);
    await expect(checkbox(page)).toBeVisible();
    await radio(page, 'Personalised label').check();
    await expect(price(page)).toHaveText('17,00 €');

    await themeAdd(page).click();
    await expect(page.getByRole('alert')).toHaveText(de('export:label.required'));
    const message = await page
      .locator('#product-form-main input[type="file"]')
      .evaluate((field: HTMLInputElement) => field.validationMessage);
    expect(message).toBe(de('export:label.required'));
    await page.waitForTimeout(300);
    expect(posts).toEqual([]);
    await expect(checkbox(page)).not.toBeChecked();
  });

  test('Save label attaches the PDF, the theme sends it; the app itself sends nothing', async ({
    page,
  }) => {
    const posts = cartPosts(page);
    const { requests: recordedRequests } = await openShop(page, LABEL_PAGE);
    await saveLabel(page);

    await expect(checkbox(page)).toBeChecked();
    await expect(radio(page, 'Personalised label')).toBeChecked();
    await expect(price(page)).toHaveText('17,00 €');
    for (const form of ['#product-form-main', '#product-form-sticky']) {
      await expect(page.locator(`${form} input[name="id"]`)).toHaveValue('102');
      await expect(page.locator(`${form} input[name="properties[Label PDF]"]`)).toHaveCount(1);
    }
    // Another product's form on the page gets nothing.
    await expect(page.locator('#quick-add-other input[type="file"]')).toHaveCount(0);
    // Nothing has left the browser yet.
    expect((await recordedRequests()).filter((request) => request.method !== 'GET')).toEqual([]);

    await themeAdd(page).click();
    await expect.poll(() => posts.length).toBe(1);
    const { names, body } = posts[0] ?? { names: [], body: '' };
    expect(names).toEqual(['id', 'quantity', 'properties[Label PDF]']);
    expect(body).toMatch(/name="id"\r\n\r\n102\r\n/);
    expect(body).toContain('filename="wine-label.pdf"');
    expect(body).toContain('Content-Type: application/pdf');
    expect(body).toContain('%PDF-');
    expect(body).not.toContain(PHOTO_NAME);

    // Every other request follows the usual rules.
    const requests = await recordedRequests();
    const others = requests.filter((request) => request.method !== 'POST');
    expect(requests.length - others.length).toBe(1);
    expect(
      privacyProblems(others, { sources: SOURCES, userData: [USER_TEXT, PHOTO_NAME] }),
    ).toEqual([]);

    // "Edit label" opens the popup again, with the design kept.
    await page.getByRole('button', { name: de('export:label.edit') }).click();
    await expect(popup(page)).toBeVisible();
    await expect(
      popup(page)
        .getByRole('list', { name: de('editor:layers') })
        .getByRole('button', {
          name: USER_TEXT,
        }),
    ).toBeVisible();
  });

  test('unticking, or picking the original label in the theme, sends no PDF', async ({ page }) => {
    const posts = cartPosts(page);
    await openShop(page, LABEL_PAGE);
    await saveLabel(page);
    await expect(checkbox(page)).toBeChecked();

    await checkbox(page).click();
    await expect(checkbox(page)).not.toBeChecked();
    await expect(radio(page, 'Original label')).toBeChecked();
    await expect(price(page)).toHaveText('12,00 €');
    await themeAdd(page).click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]?.names).toEqual(['id', 'quantity']);

    // Saved again, then the shopper picks the original label in the theme's own picker.
    await saveLabel(page);
    await expect(checkbox(page)).toBeChecked();
    await radio(page, 'Original label').check();
    await expect(checkbox(page)).not.toBeChecked();
    await expect(page.locator('#product-form-main input[name="id"]')).toHaveValue('101');
    await themeAdd(page).click();
    await expect.poll(() => posts.length).toBe(2);
    expect(posts[1]?.names).toEqual(['id', 'quantity']);
  });

  test('the popup fills a phone screen and has no accessibility problems', async ({ page }) => {
    for (const size of [
      { width: 1280, height: 900 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(size);
      await openShop(page, LABEL_PAGE);
      await checkbox(page).click();
      await expect(page.getByTestId('bottle-preview')).toHaveAttribute('data-mode', /3d|flat/, {
        timeout: 20_000,
      });
      const box = await popup(page).boundingBox();
      if (size.width === 320) {
        expect(box?.width).toBeCloseTo(320, 0);
        expect(box?.height).toBeCloseTo(640, 0);
      } else {
        expect(box?.width).toBe(1200);
      }
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .include('#wine-label-designer')
        .analyze();
      expect(
        violations.map(
          (violation) =>
            `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`,
        ),
        `${String(size.width)} px`,
      ).toEqual([]);
      // The popup's content scrolls inside it, never sideways.
      expect(
        await popup(page).evaluate((element) => element.scrollWidth - element.clientWidth),
      ).toBeLessThanOrEqual(0);
    }
  });
});
