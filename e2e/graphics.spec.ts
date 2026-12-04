// The graphics library in the editor: the gallery, drag and drop, colour, background, PDF.
import { expect, test, type Page } from './fixtures';
import { LABEL_PDF_FILE_NAME } from '../src/export/ExportPanel';
import { inspectPdf } from '../src/export/testing/inspectPdf';
import { createI18n } from '../src/i18n';
import { BLEED_MM } from '../src/print/geometry';
import {
  captureDownloads,
  download,
  openLayers,
  recordNetworkRequests,
  sameBytes,
  screenshotBytes,
} from './helpers';

const { t } = createI18n('en');

const gallery = (page: Page) => page.getByRole('region', { name: t('editor:graphics.title') });
const category = (page: Page) =>
  gallery(page).getByLabel(t('editor:graphics.category'), { exact: true });
const graphic = (page: Page, id: string) =>
  gallery(page).getByRole('button', { name: t(`graphics:names.${id}`), exact: true });
const layers = (page: Page) => page.getByRole('list', { name: t('editor:layers') });
const field = (page: Page, key: string) =>
  page.getByLabel(t(`editor:fields.${key}`), { exact: true });
const canvas = (page: Page) => page.getByTestId('label-canvas');

test.beforeEach(async ({ page }) => {
  await captureDownloads(page);
  await page.goto('/');
  await openLayers(page);
});

test('choose a graphic: it lands in the middle, takes a colour, can become the background', async ({
  page,
}) => {
  const requests = recordNetworkRequests(page);
  const empty = await screenshotBytes(canvas(page));
  await category(page).selectOption('nature');
  await graphic(page, 'grapes').click();
  const layer = layers(page).getByRole('button', { name: t('graphics:names.grapes') });
  await expect(layer).toHaveAttribute('aria-pressed', 'true');
  // 40 % of the 90 mm label, in the middle.
  await expect(field(page, 'width')).toHaveValue('36');
  await expect(field(page, 'x')).toHaveValue('27');
  await expect.poll(async () => sameBytes(await screenshotBytes(canvas(page)), empty)).toBe(false);

  const bordeaux = await screenshotBytes(canvas(page));
  await field(page, 'color').fill('#2f5d3a');
  await expect
    .poll(async () => sameBytes(await screenshotBytes(canvas(page)), bordeaux))
    .toBe(false);

  await page.getByRole('button', { name: t('editor:useAsBackground') }).click();
  await expect(field(page, 'x')).toHaveValue(String(-BLEED_MM));
  await expect(field(page, 'width')).toHaveValue(String(90 + 2 * BLEED_MM));
  await page.getByRole('button', { name: t('editor:undo') }).click();
  await expect(field(page, 'x')).toHaveValue('27');

  // Only the app's own files: the graphic is one of them.
  const origin = new URL(page.url()).origin;
  expect(requests.filter((url) => new URL(url).origin !== origin)).toEqual([]);
});

test('drag a graphic onto the label: it lands where it is dropped', async ({ page }) => {
  // Gallery and label both in view: Playwright would otherwise scroll between pressing and
  // moving, and start the drag from whatever is then under the mouse.
  await page.setViewportSize({ width: 1280, height: 1400 });
  await category(page).selectOption('emblems');
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error('canvas not visible');
  const pxPerMm = box.width / (90 + 2 * BLEED_MM);
  await graphic(page, 'seal-ring').dragTo(canvas(page), {
    targetPosition: { x: (BLEED_MM + 25) * pxPerMm, y: (BLEED_MM + 30) * pxPerMm },
  });
  await expect(
    layers(page).getByRole('button', { name: t('graphics:names.seal-ring') }),
  ).toBeVisible();
  // 36 mm wide and high, centred on the drop point (25, 30).
  await expect.poll(async () => Number(await field(page, 'x').inputValue())).toBeCloseTo(7, 0);
  expect(Number(await field(page, 'y').inputValue())).toBeCloseTo(12, 0);
});

test('a multi-colour graphic keeps its own colours', async ({ page }) => {
  await category(page).selectOption('nature');
  await graphic(page, 'twemoji-monkey').click();
  await expect(
    layers(page).getByRole('button', { name: t('graphics:names.twemoji-monkey') }),
  ).toBeVisible();
  await expect(field(page, 'color')).toHaveCount(0);
});

test('a frame fits the label, and graphics are in the PDF as sharp pictures', async ({ page }) => {
  await graphic(page, 'frame-classic').click();
  await expect(field(page, 'x')).toHaveValue('3');
  await expect(field(page, 'width')).toHaveValue('84');
  await page.getByRole('radio', { name: t('export:layout.shop') }).check();
  const { name, bytes } = await download(page, t('export:download'));
  expect(name).toBe(LABEL_PDF_FILE_NAME);
  const [pdfPage] = await inspectPdf(bytes);
  expect(pdfPage?.images).toHaveLength(1);
  expect(pdfPage?.images[0]?.widthMm).toBeCloseTo(84, 1);
});
