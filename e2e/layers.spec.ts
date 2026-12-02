// The layers panel: left of the label, collapsed by default, small; each layer with a coloured
// indicator, the selected one highlighted; reordered by drag-and-drop or Alt + arrow keys.
import { expect, test, type Page } from './fixtures';
import { createI18n } from '../src/i18n';

const { t } = createI18n('en');

const toggle = (page: Page) => page.getByRole('button', { name: t('editor:layers') });
const list = (page: Page) => page.getByRole('list', { name: t('editor:layers') });
const rows = (page: Page) => list(page).getByRole('button');
const names = async (page: Page) => (await rows(page).allTextContents()).map((n) => n.trim());
const canvas = (page: Page) => page.getByRole('application', { name: t('editor:canvasLabel') });

test.use({ viewport: { width: 1280, height: 900 } });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('group', { name: t('templates:templates') })
    .getByRole('button', { name: t('templates:templateNames.classic') })
    .click();
});

test('is collapsed by default, and sits left of the label', async ({ page }) => {
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(list(page)).toBeHidden();
  const panel = await toggle(page).boundingBox();
  const label = await canvas(page).boundingBox();
  expect((panel?.x ?? 0) + (panel?.width ?? 0)).toBeLessThanOrEqual(label?.x ?? 0);

  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(list(page)).toBeVisible();
  expect(await rows(page).count()).toBeGreaterThan(3);
});

test('shows a coloured indicator for every layer, in small type', async ({ page }) => {
  await toggle(page).click();
  const count = await rows(page).count();
  for (let i = 0; i < count; i++) {
    const swatch = rows(page).nth(i).locator('.layer-swatch');
    await expect(swatch).toHaveCount(1);
    const look = await swatch.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        background: style.backgroundColor,
        border: style.borderColor,
        image: style.backgroundImage,
      };
    });
    // Coloured: a fill, an outline or a picture, never nothing.
    expect(
      look.background !== 'rgba(0, 0, 0, 0)' ||
        look.border !== 'rgba(0, 0, 0, 0)' ||
        look.image !== 'none',
    ).toBe(true);
  }
  const fontSize = await rows(page)
    .first()
    .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
  expect(fontSize).toBeLessThanOrEqual(13);
  // Still easy to hit (WCAG 2.5.8: at least 24 px).
  expect((await rows(page).first().boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(24);
});

test('highlights the selected layer with a subtle background', async ({ page }) => {
  await toggle(page).click();
  const background = (index: number) =>
    rows(page)
      .nth(index)
      .evaluate((element) => getComputedStyle(element).backgroundColor);
  const before = await background(1);
  await rows(page).nth(1).click();
  await expect(rows(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect(await background(1)).not.toBe(before);
  expect(await background(2)).toBe(before);
});

test('reorders by drag-and-drop on the grip', async ({ page }) => {
  await toggle(page).click();
  const start = await names(page);
  const grip = list(page).locator('.layer-grip').first();
  const target = await rows(page).nth(2).boundingBox();
  const from = await grip.boundingBox();
  if (!target || !from) throw new Error('no boxes');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, target.y + target.height * 0.75, { steps: 8 });
  await page.mouse.up();
  // The front layer is now third from the front; the others keep their order.
  await expect.poll(() => names(page)).toEqual([start[1], start[2], start[0], ...start.slice(3)]);

  await page.getByRole('button', { name: t('editor:undo') }).click();
  await expect.poll(() => names(page)).toEqual(start);
});

test('reorders with Alt + arrow keys on a layer (without dragging)', async ({ page }) => {
  await toggle(page).click();
  const start = await names(page);
  await rows(page).first().focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(() => names(page)).toEqual([start[1], start[0], ...start.slice(2)]);
  // The moved layer keeps the focus, so it can be moved on.
  await expect(rows(page).nth(1)).toBeFocused();
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => names(page)).toEqual(start);
});
