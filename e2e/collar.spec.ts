// The collar label (neck band): off by default, switched on in one click with the label's text
// and colour, its text and colour editable; the rest of the editor stays as it was.
import { expect, test, type Page } from './fixtures';
import { createI18n } from '../src/i18n';
import { captureDownloads, download, sameBytes, screenshotBytes } from './helpers';
import { inspectPdf } from '../src/export/testing/inspectPdf';

const { t } = createI18n('en');

const templates = (page: Page) => page.getByRole('group', { name: t('templates:templates') });
const collarSection = (page: Page) => page.getByRole('region', { name: t('editor:collar.title') });
const collarSwitch = (page: Page) =>
  collarSection(page).getByRole('checkbox', { name: t('editor:collar.enable') });
const collarText = (page: Page) =>
  collarSection(page).getByRole('textbox', { name: t('editor:collar.text') });
const collarColor = (page: Page) => collarSection(page).getByLabel(t('editor:collar.background'));

test.beforeEach(async ({ page }) => {
  await captureDownloads(page);
  await page.goto('/');
  await expect(page.getByTestId('bottle-preview')).toHaveAttribute('data-mode', /3d|flat/, {
    timeout: 20_000,
  });
});

test('is off by default and shows only its switch', async ({ page }) => {
  await expect(collarSection(page)).toBeVisible();
  await expect(collarSwitch(page)).not.toBeChecked();
  await expect(collarText(page)).toHaveCount(0);
  await expect(collarColor(page)).toHaveCount(0);
});

test("switched on, starts with the label's first text and background colour", async ({ page }) => {
  await templates(page)
    .getByRole('button', { name: t('templates:templateNames.elegant') })
    .click();
  await collarSwitch(page).check();
  await expect(collarText(page)).toHaveValue('Grauburgunder');
  await expect(collarColor(page)).toHaveValue('#1d1a2b');
});

test('the text and colour can be changed, undone, and the collar switched off again', async ({
  page,
}) => {
  await templates(page)
    .getByRole('button', { name: t('templates:templateNames.classic') })
    .click();
  await collarSwitch(page).check();
  await collarText(page).fill('Cuvée Anna');
  await collarColor(page).fill('#7b1e3a');
  await expect(collarText(page)).toHaveValue('Cuvée Anna');

  await page.getByRole('button', { name: t('editor:undo') }).click();
  await expect(collarColor(page)).toHaveValue('#ffffff');
  await expect(collarText(page)).toHaveValue('Cuvée Anna');

  await collarSwitch(page).uncheck();
  await expect(collarText(page)).toHaveCount(0);
  // Switched on again: what was typed is still there.
  await collarSwitch(page).check();
  await expect(collarText(page)).toHaveValue('Cuvée Anna');
});

test('shows the collar on the bottle in the preview, and hides it when switched off', async ({
  page,
}) => {
  const preview = page.getByTestId('bottle-preview');
  const canvas = preview.getByRole('img', { name: t('preview:canvasLabel') });
  const revision = async () => Number((await preview.getAttribute('data-revision')) ?? '0');
  await expect.poll(revision).toBeGreaterThan(0);
  const before = await screenshotBytes(canvas);

  const shown = await revision();
  await collarSwitch(page).check();
  await expect.poll(revision).toBeGreaterThan(shown);
  const withCollar = await screenshotBytes(canvas);
  expect(sameBytes(withCollar, before)).toBe(false);

  const shownWithCollar = await revision();
  await collarSwitch(page).uncheck();
  await expect.poll(revision).toBeGreaterThan(shownWithCollar);
  // A 3D picture is not always identical to the byte: it is enough that the collar is gone.
  expect(sameBytes(await screenshotBytes(canvas), withCollar)).toBe(false);
});

test('the label PDF has the collar on page 2, cut to its shape', async ({ page }) => {
  await page
    .getByRole('group', { name: t('templates:bottles') })
    .getByRole('button', {
      name: t('templates:bottleNames.champagne-750'),
    })
    .click();
  await templates(page)
    .getByRole('button', { name: t('templates:templateNames.classic') })
    .click();
  await collarSwitch(page).check();
  // Print-shop layout with bleed, as the shop's order uses.
  await page.getByRole('radio', { name: t('export:layout.shop') }).check();
  const pages = await inspectPdf((await download(page, t('export:download'))).bytes);
  expect(pages).toHaveLength(2);
  const collar = pages[1];
  expect(collar?.images).toHaveLength(1);
  // The curved band of the Champagne bottle: wider than tall, about the neck's circumference.
  expect(collar?.widthMm).toBeGreaterThan(120);
  expect(collar?.heightMm).toBeLessThan(collar?.widthMm ?? 0);

  // Switched off: one page, as before.
  await collarSwitch(page).uncheck();
  expect(await inspectPdf((await download(page, t('export:download'))).bytes)).toHaveLength(1);
});
