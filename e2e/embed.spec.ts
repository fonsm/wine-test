// The app embedded in a shop page, as in Shopify (see README, "Shopify"): the page comes from
// the shop's domain, the app's files from a CDN. Both are simulated here; Playwright answers
// every request itself, so nothing reaches the internet.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from './fixtures';
import { createI18n } from '../src/i18n';
import classicTemplate from '../src/templates/data/templates/classic.json' with { type: 'json' };
import { serializeDesign } from '../src/model/serialize';
import { sampleDesign } from '../src/model/testing/fixtures';
import { DESIGN_INPUT, IMAGE_INPUT, captureDownloads, chooseFile, openLayers } from './helpers';
import { privacyProblems, recordRequests, type AllowedSource } from './privacy';

const SHOP = 'https://wine-shop.example';
const PRODUCT_PATH = '/products/custom-label';
const CDN = 'https://cdn.shop.example';
/** The shop's AJAX cart endpoint, where the theme's own product forms send to. */
const CART_ADD = `${SHOP}/cart/add.js`;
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
  {
    withoutBottle = false,
    collar = false,
    graphics = null,
    labelSize = null,
    // Like a real shop, the bottle has a template: the Classic one, by its German name.
    templates = [
      { id: 'classic', name: de('templates:templateNames.classic'), design: classicTemplate },
    ],
  }: {
    withoutBottle?: boolean;
    collar?: boolean;
    labelSize?: [number, number] | null;
    /** The bottle's label templates, as the block writes them (a JSON list); null for none. */
    templates?: unknown[] | null;
    /** The shop's own graphics, as the block writes them (a JSON list); null for none. */
    graphics?: unknown[] | null;
  } = {},
): Promise<ReturnType<typeof recordRequests>> {
  const recorder = recordRequests(page);
  await page.route(`${SHOP}/**`, (route) => {
    const request = route.request();
    if (request.url() === CART_ADD && request.method() === 'POST') {
      // Like Shopify: the added line item, with the stored file's URL as the property.
      return route.fulfill({
        json: {
          id: 1,
          variant_id: 102,
          quantity: 1,
          properties: { 'Label PDF': 'https://cdn.shopify.example/s/files/1/uploads/abc.pdf' },
        },
      });
    }
    return new URL(request.url()).pathname === PRODUCT_PATH
      ? route.fulfill({ path: 'e2e/shop/product.html', contentType: 'text/html' })
      : route.fulfill({ status: 404 });
  });
  // The shop's own files (Shopify serves them from the shop's domain, too).
  await page.route(`${SHOP}/cdn/shop/files/**`, (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const body = SHOP_FILES[name];
    return body
      ? route.fulfill({ body, contentType: 'image/svg+xml' })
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
  if (withoutBottle) {
    // A product without its bottle metafield: the block writes an empty data-bottle. The page
    // is parsed by then ("interactive"), and the app's module script has not run yet.
    await page.addInitScript(() => {
      document.addEventListener('readystatechange', () => {
        const host = document.querySelector('[data-wine-label-designer]');
        if (document.readyState === 'interactive' && host) host.setAttribute('data-bottle', '');
      });
    });
  }
  if (labelSize) {
    // The bottle's label size from its Bottle entry.
    await page.addInitScript((size) => {
      document.addEventListener('readystatechange', () => {
        const host = document.querySelector('[data-wine-label-designer]');
        if (document.readyState !== 'interactive' || !host) return;
        host.setAttribute('data-label-width', String(size[0]));
        host.setAttribute('data-label-height', String(size[1]));
      });
    }, labelSize);
  }
  if (templates) {
    await page.addInitScript((json) => {
      document.addEventListener('readystatechange', () => {
        const host = document.querySelector('[data-wine-label-designer]');
        if (document.readyState !== 'interactive' || !host) return;
        const script = document.createElement('script');
        script.type = 'application/json';
        script.dataset.templates = '';
        script.textContent = json;
        host.append(script);
      });
    }, JSON.stringify(templates));
  }
  if (graphics) {
    await page.addInitScript((json) => {
      document.addEventListener('readystatechange', () => {
        const host = document.querySelector('[data-wine-label-designer]');
        if (document.readyState !== 'interactive' || !host) return;
        const script = document.createElement('script');
        script.type = 'application/json';
        script.dataset.graphics = '';
        script.textContent = json;
        host.append(script);
      });
    }, JSON.stringify(graphics));
  }
  if (collar) {
    // The product's Bottle entry offers the collar label (its yes/no field).
    await page.addInitScript(() => {
      document.addEventListener('readystatechange', () => {
        const host = document.querySelector('[data-wine-label-designer]');
        if (document.readyState === 'interactive' && host) host.setAttribute('data-collar', 'true');
      });
    });
  }
  await page.goto(`${SHOP}${PRODUCT_PATH}`);
  return recorder;
}

/** The shop's own graphic files (AGENTS.md, "Shop graphics"): one plain, one with a script. */
const SHOP_FILES: Record<string, string> = {
  'logo.svg':
    '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><path fill="#123456" d="M0 0H20V10z"/></svg>',
  'broken.svg':
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>alert(1)</script></svg>',
};

const SOURCES: AllowedSource[] = [
  { origin: SHOP, paths: new RegExp(`^${PRODUCT_PATH}$`) },
  { origin: SHOP, paths: /^\/cdn\/shop\/files\/[\w.-]+\.svg$/, query: /^\?v=\d+$/ },
  { origin: CDN, paths: new RegExp(`^${ASSETS}[\\w.-]+$`) },
];

const bottles = (page: Page) => page.getByRole('group', { name: de('templates:bottles') });
const popup = (page: Page) => page.getByRole('dialog', { name: de('export:label.dialogTitle') });
/** The block's button that opens the popup (before a label is saved). */
const designButton = (page: Page) => page.getByRole('button', { name: de('export:label.design') });
/** The block's short privacy notice, a paragraph as wide as the block. */
const blockNotice = (page: Page) => page.getByText(de('export:label.notice'));
/** A value in the theme's own variant picker (e2e/shop/product.html). */
const radio = (page: Page, value: string) =>
  page.locator(`[data-theme-picker] input[value="${value}"]`);

/** The designer opens in a popup when the shopper picks "Personalised label" in the theme. */
async function openPopup(page: Page) {
  await radio(page, 'Personalised label').check();
  await expect(popup(page)).toBeVisible();
}

test("runs in the shop page in the shop's language, with the product's bottle", async ({
  page,
}) => {
  await openShop(page);
  await openPopup(page);

  await expect(page.getByRole('region', { name: de('app:title') })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: de('templates:titleTemplatesOnly') }),
  ).toBeVisible();
  // The bottle is the product's, chosen in the shop admin: the shopper gets no bottle choice.
  const preview = page.getByTestId('bottle-preview');
  await expect(preview).toHaveAttribute('data-bottle', 'schlegel-750');
  await expect(preview).toHaveAttribute('data-mode', /3d|flat/, { timeout: 20_000 });
  await expect(bottles(page)).toHaveCount(0);
  await expect(page.getByRole('group', { name: de('templates:templates') })).toBeVisible();

  // The page stays the shop's: its title, language, single <main> and <h1>; nothing stored.
  expect(await page.title()).toBe('Eigenes Etikett – Testshop');
  expect(await page.locator('html').getAttribute('lang')).toBe('de');
  await expect(page.locator('main')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Eigenes Etikett');
  // Opened from the theme's picker: the personalised label is selected there.
  await expect(radio(page, 'Personalised label')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Deutsch (DE)' })).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test('opening a design file for another bottle keeps the standard bottle', async ({ page }) => {
  // Without the product's bottle, the standard bottle is used; the shopper cannot change it.
  await openShop(page, { withoutBottle: true });
  await openPopup(page);
  const preview = page.getByTestId('bottle-preview');
  await expect(preview).toHaveAttribute('data-bottle', 'bordeaux-750');

  // A design saved in the standalone app, for another bottle.
  const design = { ...sampleDesign(), bottleId: 'schlegel-750' };
  await chooseFile(page, DESIGN_INPUT, 'design.json', 'application/json', {
    text: serializeDesign(design),
  });
  await expect(page.getByTestId('design-file-status')).toBeVisible();
  await expect(preview).toHaveAttribute('data-bottle', 'bordeaux-750');
});

test("uses the bottle's label size from the shop, which the shopper does not change", async ({
  page,
}) => {
  await openShop(page, { labelSize: [100, 70] });
  await openPopup(page);
  await expect(page.getByTestId('bottle-preview')).toHaveAttribute('data-mode', /3d|flat/, {
    timeout: 20_000,
  });
  const canvas = popup(page).getByTestId('label-canvas').locator('canvas').first();
  const aspect = async () => {
    const box = await canvas.boundingBox();
    return (box?.width ?? 0) / (box?.height ?? 1);
  };
  // Width over height with 3 mm bleed on every side.
  const expected = (100 + 6) / (70 + 6);
  await expect.poll(aspect).toBeCloseTo(expected, 2);
  await expect(popup(page).getByLabel(de('editor:labelSize.title'), { exact: true })).toHaveCount(
    0,
  );

  // A template keeps the bottle's size.
  await popup(page)
    .getByRole('group', { name: de('templates:templates') })
    .getByRole('button', { name: de('templates:templateNames.classic') })
    .click();
  await expect.poll(aspect).toBeCloseTo(expected, 2);
});

test('the popup has no print download: "Save label" makes the PDF for the order', async ({
  page,
}) => {
  await openShop(page);
  await openPopup(page);
  await expect(popup(page).getByRole('button', { name: de('export:label.save') })).toBeVisible({
    timeout: 20_000,
  });
  await expect(popup(page).getByRole('button', { name: de('export:download') })).toHaveCount(0);
  await expect(
    popup(page).getByRole('button', { name: de('export:downloadCalibration') }),
  ).toHaveCount(0);
  await expect(popup(page).getByRole('radio', { name: de('export:layout.printer') })).toHaveCount(
    0,
  );
});

test("offers the bottle's own label templates from the shop, and the empty label", async ({
  page,
}) => {
  const classic = structuredClone(classicTemplate);
  await openShop(page, {
    labelSize: [90, 120],
    templates: [
      { id: 'gold-classic', name: 'Gold classic', design: classic },
      { id: 'broken', name: 'Broken', design: { ...classic, elements: 'nope' } },
    ],
  });
  await openPopup(page);
  const gallery = popup(page).getByRole('group', { name: de('templates:templates') });
  await expect(gallery.getByRole('button')).toHaveText([
    de('templates:templateNames.blank'),
    'Gold classic',
  ]);
  // Its preview is drawn by the designer (the shop sends no picture).
  const preview = gallery.getByRole('button', { name: 'Gold classic' }).locator('img');
  await expect(preview).toHaveAttribute('src', /^data:image\/png/, { timeout: 20_000 });

  await gallery.getByRole('button', { name: 'Gold classic' }).click();
  await openLayers(page);
  await expect(
    popup(page)
      .getByRole('list', { name: de('editor:layers') })
      .getByRole('button', { name: 'Spätburgunder' }),
  ).toBeVisible();
});

test('offers the collar label only when the shop switches it on for the bottle', async ({
  page,
}) => {
  const collar = () => popup(page).getByRole('region', { name: de('editor:collar.title') });
  await openShop(page);
  await openPopup(page);
  await expect(page.getByTestId('bottle-preview')).toHaveAttribute('data-mode', /3d|flat/, {
    timeout: 20_000,
  });
  await expect(collar()).toHaveCount(0);

  await openShop(page, { collar: true });
  await openPopup(page);
  await expect(collar()).toBeVisible({ timeout: 20_000 });
  await expect(collar().getByRole('checkbox')).not.toBeChecked();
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
    // The gallery's heading: with the bottle choice standalone, without it in the shop.
    target.getByRole('heading', {
      name: new RegExp(`^(${de('templates:title')}|${de('templates:titleTemplatesOnly')})$`),
    }),
    target.getByRole('button', { name: de('editor:addText') }),
    // A form field in both (the shop has neither the label size nor the print download).
    target.getByLabel(de('upload:label')),
  ];

  // The same elements in the standalone app, in German.
  await page.goto('/');
  await page.getByRole('button', { name: 'Deutsch (DE)' }).click();
  const standalone = await Promise.all(targets(page).map(look));

  await openShop(page);
  await openPopup(page);
  await expect(
    page.getByRole('heading', { name: de('templates:titleTemplatesOnly') }),
  ).toBeVisible();
  expect(await Promise.all(targets(page).map(look))).toEqual(standalone);
});

test('in the popup on a wide screen, and on a right-to-left page, the layout holds', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openShop(page);
  // A right-to-left page around the app (for example an Arabic theme).
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
  });
  await openPopup(page);
  const stage = page.getByTestId('label-canvas');
  const panel = page.getByRole('heading', { name: de('templates:titleTemplatesOnly') });
  await expect(panel).toBeVisible();

  // The popup is wide: the panel is next to the label, inside the popup.
  const box = await popup(page).boundingBox();
  const wide = { stage: await stage.boundingBox(), panel: await panel.boundingBox() };
  expect(wide.panel?.x).toBeGreaterThan((wide.stage?.x ?? 0) + (wide.stage?.width ?? 0) - 1);
  for (const target of [stage, panel, page.getByRole('button', { name: de('editor:addText') })]) {
    const inner = await target.boundingBox();
    expect(inner?.x ?? -1).toBeGreaterThanOrEqual((box?.x ?? 0) - 1);
    expect((inner?.x ?? 0) + (inner?.width ?? 0)).toBeLessThanOrEqual(
      (box?.x ?? 0) + (box?.width ?? 0) + 1,
    );
  }
  for (const target of [
    page.getByRole('button', { name: de('editor:addText') }),
    blockNotice(page),
  ]) {
    expect(await target.evaluate((element) => getComputedStyle(element).direction)).toBe('ltr');
  }
});

test('takes the full width also in theme layouts that size blocks to their content', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openShop(page);
  await expect(designButton(page)).toBeVisible();
  const host = page.locator('#wine-label-designer');
  const panel = blockNotice(page);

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
    // The block's notice and button inside are usable at that width.
    expect((await panel.boundingBox())?.width ?? 0, name).toBeGreaterThan(200);
  }
});

test('fits padded sections on a small phone in every theme layout, without sideways scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openShop(page);
  await expect(designButton(page)).toBeVisible();
  const host = page.locator('#wine-label-designer');

  // Themes pad their sections, so less than the 320 px fallback is left. The block must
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

test('no accessibility problems in the embedded block (WCAG 2.2 A and AA, as a11y.spec.ts)', async ({
  page,
}) => {
  for (const size of [
    { width: 1280, height: 900 },
    { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await openShop(page);
    // The block below the theme's picker (the open popup: see 'personalised label' below).
    await expect(designButton(page)).toBeVisible();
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
  await openPopup(page);
  await expect(page.getByTestId('bottle-preview')).toHaveAttribute('data-mode', /3d|flat/, {
    timeout: 20_000,
  });

  // Template (loads its fonts from the CDN), own text, photo, PDF.
  await page
    .getByRole('group', { name: de('templates:templates') })
    .getByRole('button', { name: de('templates:templateNames.classic') })
    .click();
  await openLayers(page);
  const layers = page.getByRole('list', { name: de('editor:layers') });
  await layers.getByRole('button', { name: 'Spätburgunder' }).click();
  await page.getByLabel(de('editor:fields.text'), { exact: true }).fill(USER_TEXT);
  await chooseFile(page, IMAGE_INPUT, PHOTO_NAME, 'image/jpeg', {
    canvas: { type: 'image/jpeg', width: 1200, height: 900 },
  });
  await expect(layers.getByRole('button', { name: de('editor:imageLayer') })).toBeVisible();
  // The PDF is made by "Save label" (the popup has no print download) and attached to the
  // theme's form; nothing is sent before "Add to cart".
  await popup(page)
    .getByRole('button', { name: de('export:label.save') })
    .click();
  await expect(popup(page)).toBeHidden({ timeout: 20_000 });
  expect(
    await page
      .locator('#product-form-main input[type="file"]')
      .evaluate((field: HTMLInputElement) => field.files?.[0]?.type ?? ''),
  ).toBe('application/pdf');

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
  await openLayers(page);
  const layers = page.getByRole('list', { name: de('editor:layers') });
  await layers.getByRole('button', { name: 'Spätburgunder' }).click();
  await page.getByLabel(de('editor:fields.text'), { exact: true }).fill(USER_TEXT);
  await chooseFile(page, IMAGE_INPUT, PHOTO_NAME, 'image/jpeg', {
    canvas: { type: 'image/jpeg', width: 1200, height: 900 },
  });
  await expect(layers.getByRole('button', { name: de('editor:imageLayer') })).toBeVisible();
}

test("a WOFF2 font loads in the shop under the app's own name", async ({ page }) => {
  await openShop(page);
  await openPopup(page);
  await popup(page)
    .getByRole('button', { name: de('editor:addText') })
    .click();
  await popup(page).getByLabel(de('editor:fields.font'), { exact: true }).selectOption('Fraunces');
  // Added under the app's own name and loaded; never under the plain name, which a theme may
  // use for a font of its own. (Chrome reports family names in quotes.)
  const faces = () =>
    page.evaluate(() =>
      [...document.fonts].map((face) => [face.family.replace(/^"|"$/g, ''), face.status]),
    );
  await expect.poll(faces).toContainEqual(['WLD Fraunces', 'loaded']);
  expect((await faces()).map(([family]) => family)).not.toContain('Fraunces');
});

test("the graphics gallery works in the popup, with only the app's own files", async ({ page }) => {
  const recorder = await openShop(page);
  await openPopup(page);
  const gallery = popup(page).getByRole('region', { name: de('editor:graphics.title') });
  await gallery.getByLabel(de('editor:graphics.category'), { exact: true }).selectOption('nature');
  await gallery.getByRole('button', { name: de('graphics:names.grapes'), exact: true }).click();
  await openLayers(page);
  await expect(
    popup(page)
      .getByRole('list', { name: de('editor:layers') })
      .getByRole('button', {
        name: de('graphics:names.grapes'),
      }),
  ).toBeVisible();
  expect(privacyProblems(await recorder.requests(), { sources: SOURCES, userData: [] })).toEqual(
    [],
  );
  expect(recorder.sockets).toEqual([]);
});

test('"Licences" in the popup shows the notices, and closing them keeps the popup open', async ({
  page,
}) => {
  await openShop(page);
  await openPopup(page);
  await popup(page)
    .getByRole('button', { name: de('editor:licences') })
    .click();
  const notices = page.getByRole('dialog', { name: de('editor:licencesTitle') });
  await expect(notices.getByTestId('licence-notices')).toHaveText(/^react \d+\.\d+\.\d+ \(MIT\)$/m);
  await expect(notices.getByTestId('licence-notices')).toHaveText(/^Playfair Display \(font\)$/m);
  await page.keyboard.press('Escape');
  await expect(notices).toBeHidden();
  await expect(popup(page)).toBeVisible();
});

test("the shop's own graphics: offered first, drawn, recoloured; a broken file is not used", async ({
  page,
}) => {
  const recorder = await openShop(page, {
    graphics: [
      { handle: 'logo', name: 'Unser Logo', url: '/cdn/shop/files/logo.svg?v=1', one_colour: true },
      {
        handle: 'broken',
        name: 'Kaputt',
        url: '/cdn/shop/files/broken.svg?v=1',
        one_colour: false,
      },
    ],
  });
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await openPopup(page);
  const gallery = popup(page).getByRole('region', { name: de('editor:graphics.title') });
  await expect(gallery.getByLabel(de('editor:graphics.category'), { exact: true })).toHaveValue(
    'shop',
  );
  await gallery.getByRole('button', { name: 'Unser Logo', exact: true }).click();
  await openLayers(page);
  const layers = popup(page).getByRole('list', { name: de('editor:layers') });
  await expect(layers.getByRole('button', { name: 'Unser Logo' })).toBeVisible();
  // One colour: the shopper can choose it.
  await expect(popup(page).getByLabel(de('editor:fields.color'), { exact: true })).toBeVisible();

  // The broken file is refused when it is loaded: nothing is added.
  await gallery.getByRole('button', { name: 'Kaputt', exact: true }).click();
  await expect.poll(() => warnings.join(' ')).toContain('<script>');
  await expect(layers.getByRole('button', { name: 'Kaputt' })).toHaveCount(0);

  expect(privacyProblems(await recorder.requests(), { sources: SOURCES, userData: [] })).toEqual(
    [],
  );
});

// The personalised label (AGENTS.md, "Order upload"): picking "Personalised label" in the
// theme's own picker (or "Design label" in the block) opens the designer in a popup; "Save
// label" attaches the PDF to the theme's product forms. The theme's own button sends it.
test.describe('personalised label in a popup', () => {
  const themeAdd = (page: Page) => page.locator('#product-form-main button');
  const price = (page: Page) => page.locator('[data-theme-price]');
  const editButton = (page: Page) => page.getByRole('button', { name: de('export:label.edit') });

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
    await openPopup(page);
    await makeLabel(page);
    await popup(page)
      .getByRole('button', { name: de('export:label.save') })
      .click();
    await expect(popup(page)).toBeHidden({ timeout: 20_000 });
  }

  test('shows "Design label" with its notice; the original label is ordered without a PDF', async ({
    page,
  }) => {
    const posts = cartPosts(page);
    await openShop(page);
    await expect(designButton(page)).toHaveAccessibleDescription(de('export:label.notice'));
    expect(de('export:label.notice')).toMatch(/Fotos/);
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(popup(page)).toBeHidden();

    await themeAdd(page).click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]?.names).toEqual(['id', 'quantity']);
    expect(posts[0]?.body).toMatch(/name="id"\r\n\r\n101\r\n/);
  });

  test('"Design label" selects the personalised label and opens the popup', async ({ page }) => {
    await openShop(page);
    await designButton(page).click();
    await expect(popup(page)).toBeVisible();
    await expect(radio(page, 'Personalised label')).toBeChecked();
    await expect(price(page)).toHaveText('17,00 €');
  });

  test('closing the popup without saving goes back to the original label', async ({ page }) => {
    const posts = cartPosts(page);
    await openShop(page);
    await openPopup(page);
    await expect(price(page)).toHaveText('17,00 €');
    await popup(page)
      .getByRole('button', { name: de('export:label.close') })
      .click();
    await expect(popup(page)).toBeHidden();
    await expect(radio(page, 'Original label')).toBeChecked();
    await expect(price(page)).toHaveText('12,00 €');

    // Escape closes it the same way.
    await openPopup(page);
    await page.keyboard.press('Escape');
    await expect(popup(page)).toBeHidden();
    await expect(radio(page, 'Original label')).toBeChecked();
    // The theme switches its form a moment later (like loading the variant); then add.
    await expect(price(page)).toHaveText('12,00 €');
    await expect(page.locator('#product-form-main input[name="id"]')).toHaveValue('101');

    await themeAdd(page).click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]?.names).toEqual(['id', 'quantity']);
  });

  test('refuses "Add to cart" for the personalised variant without a label, and says why', async ({
    page,
  }) => {
    const posts = cartPosts(page);
    await openShop(page);
    await expect(designButton(page)).toBeVisible();
    // Selected without a click by the shopper, as when the page opens with that variant: the
    // popup does not open by itself.
    await radio(page, 'Personalised label').evaluate((input: HTMLInputElement) => {
      input.checked = true;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(price(page)).toHaveText('17,00 €');
    await expect(popup(page)).toBeHidden();

    await themeAdd(page).click();
    await expect(page.getByRole('alert')).toHaveText(de('export:label.required'));
    const message = await page
      .locator('#product-form-main input[type="file"]')
      .evaluate((field: HTMLInputElement) => field.validationMessage);
    expect(message).toBe(de('export:label.required'));
    await page.waitForTimeout(300);
    expect(posts).toEqual([]);
  });

  test('Save label attaches the PDF, the theme sends it; the app itself sends nothing', async ({
    page,
  }) => {
    const posts = cartPosts(page);
    const { requests: recordedRequests } = await openShop(page);
    await saveLabel(page);

    await expect(page.getByText(de('export:label.saved'))).toBeVisible();
    await expect(editButton(page)).toBeVisible();

    // A small preview of the saved label on the product's bottle, next to "Edit label".
    const small = page.getByTestId('bottle-preview-small');
    await expect(small).toHaveAttribute('data-bottle', 'schlegel-750');
    await expect(small).toHaveAttribute('data-mode', /3d|flat/, { timeout: 20_000 });
    const smallBox = await small.boundingBox();
    const editBox = await editButton(page).boundingBox();
    expect(smallBox?.width ?? 0).toBeLessThanOrEqual(180);
    expect(smallBox?.width ?? 0).toBeGreaterThan(60);
    expect(Math.abs((smallBox?.y ?? 0) - (editBox?.y ?? 999))).toBeLessThan(smallBox?.height ?? 0);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .include('#wine-label-designer')
      .analyze();
    expect(violations.map((violation) => violation.id)).toEqual([]);
    await expect(designButton(page)).toHaveCount(0);
    await expect(radio(page, 'Personalised label')).toBeChecked();
    await expect(price(page)).toHaveText('17,00 €');
    for (const form of ['#product-form-main', '#product-form-sticky']) {
      await expect(page.locator(`${form} input[name="id"]`)).toHaveValue('102');
      await expect(page.locator(`${form} input[name="properties[Label PDF]"]`)).toHaveCount(1);
    }
    // Another product's form on the page gets nothing, nor a form that sends to another site.
    await expect(page.locator('#quick-add-other input[type="file"]')).toHaveCount(0);
    await expect(page.locator('#foreign-form input[type="file"]')).toHaveCount(0);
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

    // "Edit label" opens the popup again, with the design kept; closing it keeps the label.
    await editButton(page).click();
    await expect(popup(page)).toBeVisible();
    await openLayers(page);
    await expect(
      popup(page)
        .getByRole('list', { name: de('editor:layers') })
        .getByRole('button', { name: USER_TEXT }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(popup(page)).toBeHidden();
    await expect(radio(page, 'Personalised label')).toBeChecked();
    await expect(editButton(page)).toBeVisible();
  });

  test('a label PDF over 20 MB is not attached, and the shopper is told what helps', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await openShop(page);
    await openPopup(page);
    // Nine very detailed photos (noise does not compress): about 2.6 MB each in the PDF.
    const input = popup(page).locator(IMAGE_INPUT);
    for (let i = 0; i < 9; i++) {
      await input.evaluate(async (element: HTMLInputElement, seed) => {
        const [w, h] = [1500, 1950];
        const canvas = new OffscreenCanvas(w, h);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('no 2d context');
        const pixels = context.createImageData(w, h);
        let s = 12_345 + seed;
        for (let p = 0; p < pixels.data.length; p++) {
          s = (s * 16_807) % 2_147_483_647;
          pixels.data[p] = p % 4 === 3 ? 255 : s & 255;
        }
        context.putImageData(pixels, 0, 0);
        const blob = await canvas.convertToBlob({ type: 'image/png' });
        const files = new DataTransfer();
        files.items.add(new File([blob], `detail-${String(seed)}.png`, { type: 'image/png' }));
        element.files = files.files;
        element.dispatchEvent(new Event('change', { bubbles: true }));
      }, i);
      await openLayers(page);
      await expect(
        popup(page)
          .getByRole('list', { name: de('editor:layers') })
          .getByRole('button'),
      ).toHaveCount(i + 1, { timeout: 30_000 });
    }

    await popup(page)
      .getByRole('button', { name: de('export:label.save') })
      .click();
    const status = popup(page).getByTestId('save-label-status');
    await expect(status).toContainText('MB', { timeout: 120_000 });
    // Announced to screen readers as an alert.
    await expect(status).toHaveAttribute('role', 'alert');
    await expect(status).toContainText(/höchstens 20 MB/);
    await expect(status).toContainText(/Fotos/);
    // Nothing attached: the popup stays open, the label is not saved.
    await expect(popup(page)).toBeVisible();
    await expect(editButton(page)).toHaveCount(0);
    expect(
      await page
        .locator('#product-form-main input[type="file"]')
        .evaluate((field: HTMLInputElement) => field.files?.length ?? 0),
    ).toBe(0);
  });

  test('closing the popup while the PDF is still being made cancels the save', async ({ page }) => {
    await openShop(page);
    // The PDF code loads slowly, so the shopper can close the popup before it is ready.
    await page.route(`${CDN}${ASSETS}wld-exportPdf-*.js`, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.fallback();
    });
    await openPopup(page);
    await makeLabel(page);
    await popup(page)
      .getByRole('button', { name: de('export:label.save') })
      .click();
    await popup(page)
      .getByRole('button', { name: de('export:label.close') })
      .click();
    await expect(popup(page)).toBeHidden();
    await expect(radio(page, 'Original label')).toBeChecked();

    // Well after the PDF would have been ready: still the original label, nothing attached.
    await page.waitForTimeout(3000);
    await expect(radio(page, 'Original label')).toBeChecked();
    await expect(page.locator('#product-form-main input[name="id"]')).toHaveValue('101');
    await expect(designButton(page)).toBeVisible();
    await expect(editButton(page)).toHaveCount(0);
    expect(
      await page
        .locator('#product-form-main input[type="file"]')
        .evaluate((field: HTMLInputElement) => field.files?.length ?? 0),
    ).toBe(0);
  });

  test('while the PDF is being made, the focus stays on "Save label", which says it is busy', async ({
    page,
  }) => {
    await openShop(page);
    let pdfRequests = 0;
    await page.route(`${CDN}${ASSETS}wld-exportPdf-*.js`, async (route) => {
      pdfRequests += 1;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.fallback();
    });
    await openPopup(page);
    await makeLabel(page);
    const save = popup(page).getByRole('button', { name: de('export:label.save') });
    await save.focus();
    await page.keyboard.press('Enter');
    await expect(popup(page).getByTestId('save-label-status')).toHaveText(
      de('export:label.saving'),
    );
    await expect(save).toBeFocused();
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    // Pressing it again does not start a second save.
    await page.keyboard.press('Enter');
    await expect(popup(page)).toBeHidden({ timeout: 20_000 });
    expect(pdfRequests).toBe(1);
    await expect(editButton(page)).toBeVisible();
  });

  test('Escape on the label canvas deselects; elsewhere it closes the popup', async ({ page }) => {
    await openShop(page);
    await openPopup(page);
    await makeLabel(page);
    const canvas = popup(page).getByRole('application', { name: de('editor:canvasLabel') });
    const deleteButton = popup(page).getByRole('button', { name: de('editor:delete') });
    await canvas.focus();
    await expect(deleteButton).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(popup(page)).toBeVisible();
    await expect(deleteButton).toBeDisabled();

    // With an element selected and the focus on a button: Escape closes the popup.
    await openLayers(page);
    await popup(page)
      .getByRole('list', { name: de('editor:layers') })
      .getByRole('button', { name: USER_TEXT })
      .click();
    await expect(deleteButton).toBeEnabled();
    await popup(page)
      .getByRole('button', { name: de('export:label.save') })
      .focus();
    await page.keyboard.press('Escape');
    await expect(popup(page)).toBeHidden();
  });

  test('Escape closes the popup while the PDF is still being made, and cancels the save', async ({
    page,
  }) => {
    await openShop(page);
    await page.route(`${CDN}${ASSETS}wld-exportPdf-*.js`, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.fallback();
    });
    await openPopup(page);
    await makeLabel(page);
    await popup(page)
      .getByRole('button', { name: de('export:label.save') })
      .click();
    await expect(popup(page).getByTestId('save-label-status')).toHaveText(
      de('export:label.saving'),
    );
    await page.keyboard.press('Escape');
    await expect(popup(page)).toBeHidden();
    await expect(radio(page, 'Original label')).toBeChecked();

    // Well after the PDF would have been ready: still nothing saved.
    await page.waitForTimeout(3000);
    await expect(designButton(page)).toBeVisible();
    await expect(editButton(page)).toHaveCount(0);
  });

  test('a theme that resets its form after adding still sends the PDF the next time', async ({
    page,
  }) => {
    const posts = cartPosts(page);
    await openShop(page);
    await saveLabel(page);
    await themeAdd(page).click();
    await expect.poll(() => posts.length).toBe(1);

    // Some themes reset the form after "Add to cart"; that empties file fields.
    await page.locator('#product-form-main').evaluate((form: HTMLFormElement) => {
      form.reset();
    });
    await themeAdd(page).click();
    await expect.poll(() => posts.length).toBe(2);
    expect(posts[1]?.names).toEqual(['id', 'quantity', 'properties[Label PDF]']);
    expect(posts[1]?.body).toContain('%PDF-');
  });

  test('a form that changes to another product or another site loses the PDF', async ({ page }) => {
    await openShop(page);
    await saveLabel(page);
    for (const form of ['#product-form-main', '#product-form-sticky']) {
      await expect(page.locator(`${form} input[name="properties[Label PDF]"]`)).toHaveCount(1);
    }

    // The theme reuses its forms: the sticky bar now adds another product, and the main form
    // sends to another site. Neither may keep the label.
    await page.evaluate(() => {
      const sticky = document.querySelector<HTMLFormElement>('#product-form-sticky');
      const main = document.querySelector<HTMLFormElement>('#product-form-main');
      if (!sticky || !main) throw new Error('forms missing');
      (sticky.elements.namedItem('id') as HTMLInputElement).value = '999';
      main.action = 'https://other-site.example/cart/add';
      // Any later sync (a click, a page change) must clean up.
      document.body.append(document.createElement('div'));
    });
    for (const form of ['#product-form-main', '#product-form-sticky']) {
      await expect(page.locator(`${form} input[type="file"]`)).toHaveCount(0);
    }
  });

  test('the original label is sent without the PDF; back to personalised, the label is kept', async ({
    page,
  }) => {
    const posts = cartPosts(page);
    await openShop(page);
    await saveLabel(page);

    await radio(page, 'Original label').check();
    await expect(page.locator('#product-form-main input[name="id"]')).toHaveValue('101');
    await expect(designButton(page)).toBeVisible();
    await themeAdd(page).click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]?.names).toEqual(['id', 'quantity']);

    // Back to the personalised label: the saved label is attached again, without the popup.
    await radio(page, 'Personalised label').check();
    await expect(page.locator('#product-form-main input[name="id"]')).toHaveValue('102');
    await expect(editButton(page)).toBeVisible();
    await expect(popup(page)).toBeHidden();
    await themeAdd(page).click();
    await expect.poll(() => posts.length).toBe(2);
    expect(posts[1]?.names).toEqual(['id', 'quantity', 'properties[Label PDF]']);
  });

  test('after the first save, keyboard focus is on "Edit label"', async ({ page }) => {
    await openShop(page);
    await designButton(page).focus();
    await page.keyboard.press('Enter');
    await expect(popup(page)).toBeVisible();
    await makeLabel(page);
    await popup(page)
      .getByRole('button', { name: de('export:label.save') })
      .click();
    await expect(popup(page)).toBeHidden({ timeout: 20_000 });
    await expect(editButton(page)).toBeFocused();
  });

  test("the block's text follows the theme's text color, also on a dark theme", async ({
    page,
  }) => {
    await openShop(page);
    await page.evaluate(() => {
      document.body.style.background = 'rgb(20, 20, 20)';
      document.body.style.color = 'rgb(240, 240, 240)';
    });
    await expect(blockNotice(page)).toHaveCSS('color', 'rgb(240, 240, 240)');
  });

  test('a focused field in the popup is never hidden under its sticky header or Save bar', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openShop(page);
    await designButton(page).click();
    await makeLabel(page);
    const covered: string[] = [];
    for (let step = 0; step < 60; step += 1) {
      await page.keyboard.press('Tab');
      const problem = await page.evaluate(() => {
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        const dialog = active?.closest('dialog');
        if (!active || !dialog || active === dialog) return null;
        const header = dialog.querySelector('.label-dialog-header');
        const bar = dialog.querySelector('.save-label-panel');
        if (header?.contains(active) || bar?.contains(active)) return null;
        const box = active.getBoundingClientRect();
        if (box.height === 0) return null;
        // Covered: part of the field lies under the header or the bar.
        const overlaps = (part: Element | null | undefined) => {
          if (!part) return false;
          const cover = part.getBoundingClientRect();
          return box.bottom > cover.top + 1 && box.top < cover.bottom - 1;
        };
        return overlaps(header) || overlaps(bar)
          ? `${active.tagName} ${active.getAttribute('aria-label') ?? active.textContent}`
          : null;
      });
      if (problem) covered.push(problem);
    }
    expect(covered).toEqual([]);
  });

  test('the "Save label" section scrolls with the rest: with its notice, it would cover a large part of the screen', async ({
    page,
  }) => {
    for (const size of [
      { width: 320, height: 640 },
      { width: 1280, height: 900 },
    ]) {
      await page.setViewportSize(size);
      await openShop(page);
      await designButton(page).click();
      const section = popup(page).locator('.save-label-panel');
      await expect(section).toBeVisible({ timeout: 20_000 });
      // The notice stays next to the button: the shopper reads it before saving.
      await expect(section.getByText(de('export:label.saveNotice'))).toBeVisible();
      expect(
        await section.evaluate((element) => getComputedStyle(element).position),
        `${String(size.width)} px`,
      ).not.toBe('sticky');
    }
  });

  test('a theme form with novalidate is still refused without a label', async ({ page }) => {
    const posts = cartPosts(page);
    await openShop(page);
    await page.locator('#product-form-main').evaluate((form: HTMLFormElement) => {
      form.noValidate = true;
    });
    await radio(page, 'Personalised label').evaluate((input: HTMLInputElement) => {
      input.checked = true;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(price(page)).toHaveText('17,00 €');
    await themeAdd(page).click();
    await expect(page.getByRole('alert')).toHaveText(de('export:label.required'));
    await page.waitForTimeout(300);
    expect(posts).toEqual([]);
  });

  test('a theme script clicking the picker does not open the popup', async ({ page }) => {
    await openShop(page);
    await expect(designButton(page)).toBeVisible();
    // For example a theme that restores the variant from the address.
    await radio(page, 'Personalised label').evaluate((input: HTMLInputElement) => {
      input.click();
    });
    await expect(price(page)).toHaveText('17,00 €');
    await page.waitForTimeout(500);
    await expect(popup(page)).toBeHidden();
  });

  test("another product's picker with the same values does not open this designer", async ({
    page,
  }) => {
    await openShop(page);
    await expect(designButton(page)).toBeVisible();
    // A quick-add card of another wine, with its own label picker.
    await page.evaluate(() => {
      const card = document.createElement('section');
      card.innerHTML =
        '<fieldset><legend>Other wine</legend>' +
        '<label><input type="radio" name="other-label" value="Original label" checked> Original label</label>' +
        '<label><input type="radio" name="other-label" value="Personalised label"> Personalised label</label>' +
        '</fieldset>' +
        '<form id="quick-add-picker" action="/cart/add" method="post">' +
        '<input type="hidden" name="id" value="999"><button type="submit">Add</button></form>';
      document.body.append(card);
    });
    await page.locator('input[name="other-label"][value="Personalised label"]').check();
    await page.waitForTimeout(500);
    await expect(popup(page)).toBeHidden();
    await expect(page.locator('#product-form-main input[name="id"]')).toHaveValue('101');
  });

  test('the popup fills a phone screen and has no accessibility problems', async ({ page }) => {
    for (const size of [
      { width: 1280, height: 900 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(size);
      await openShop(page);
      await designButton(page).click();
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
