import { expect, test } from './fixtures';

test('loads the app and shows the heading', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Wine Label Designer' })).toBeVisible();
});

test('makes no requests to other origins (AGENTS.md: no third-party requests)', async ({
  page,
  baseURL,
}) => {
  const appOrigin = new URL(baseURL ?? '').origin;
  const foreign: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol !== 'data:' && url.origin !== appOrigin) foreign.push(request.url());
  });

  await page.goto('/');
  await page.waitForLoadState('networkidle');

  expect(foreign).toEqual([]);
});

test('"Licences" shows the notices of the shipped libraries and fonts', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Licences' }).click();
  const dialog = page.getByRole('dialog', { name: 'Third-party software and fonts' });
  await expect(dialog).toBeVisible();
  const notices = dialog.getByTestId('licence-notices');
  for (const text of [
    /^react \d+\.\d+\.\d+ \(MIT\)$/m,
    /^three \d+\.\d+\.\d+ \(MIT\)$/m,
    /^pdf-lib \d+\.\d+\.\d+ \(MIT\)$/m,
    /^konva \d+\.\d+\.\d+ \(MIT\)$/m,
    /^Inter \(font\)$/m,
    /^Twemoji \(graphics\)$/m,
    /^Lucide icons \(graphics\)$/m,
    /SIL OPEN FONT LICENSE/,
    /Permission is hereby granted, free of charge/,
  ]) {
    await expect(notices).toHaveText(text);
  }
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});
