import { expect, test } from '@playwright/test';
import { openAppearance } from './settings';

for (const width of [1440, 320]) {
  test(`settings dropdown supports keyboard commit and cancellation at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await openAppearance(page);
    const summary = await page.locator('#map-summary').textContent();
    const select = page.getByLabel('Room use', { exact: true });
    await expect(select.locator('selectedcontent')).toHaveText('General rooms');
    await expect(select.getByRole('button')).toHaveCount(0);
    await select.focus();
    await page.keyboard.press('Space');
    await expect.poll(() => select.evaluate((e) => e.matches(':open'))).toBe(true);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(select).toBeFocused();
    await expect(select).toHaveValue('General rooms');
    await select.click();
    await page.getByRole('option', { name: 'Barracks', exact: true }).click();
    await expect(select).toHaveValue('Barracks');
    await expect(page.locator('#map-summary')).toHaveText(summary ?? '');
    await expect(page.getByRole('button', { name: 'Generate dungeon', exact: true })).toBeEnabled();
    await select.click();
    const choice = page.getByRole('option', { name: 'Barracks', exact: true });
    const box = await choice.boundingBox();
    if (!box) throw new Error('Missing open option');
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `artifacts/dropdowns/keyboard-${width}.png` });
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
  });
}

for (const [type, title] of [
  ['Dungeon', 'Stone Dungeon'],
  ['Forest', 'Forest Clearing'],
  ['Courtyard', 'Ruined Courtyard'],
  ['Tower', 'Wizard’s Tower'],
  ['Cavern', 'Echoing Cavern'],
] as const) {
  test(`${type} object dropdown retains native selection and forest styling`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto('/');
    await page.getByRole('radio', { name: type, exact: true }).check();
    await expect(page.locator('#map-title')).toHaveText(title);
    await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
    await page.getByRole('button', { name: 'Edit objects', exact: true }).click();
    const select = page.getByRole('combobox', { name: 'Objects on this map', exact: true });
    await expect(select.locator('selectedcontent')).toHaveText('Choose an object');
    const accepted = await page.locator('#map-summary').textContent();
    const first = select.locator('option:not([value=""])').first();
    const value = await first.getAttribute('value');
    if (!value) throw new Error('Missing object option');
    await select.click();
    await expect(first).toBeVisible();
    await expect(select).toHaveCSS('color', 'rgb(228, 231, 214)');
    const box = await first.boundingBox();
    if (!box) throw new Error('Missing option bounds');
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    await first.click();
    await expect(select).toHaveValue(value);
    const content = select.locator('selectedcontent');
    await expect(content).toHaveText((await first.textContent()) ?? '');
    const bounds = await select.boundingBox();
    const text = await content.boundingBox();
    if (!bounds || !text) throw new Error('Missing closed control bounds');
    expect(text.x + text.width).toBeLessThanOrEqual(bounds.x + bounds.width - 20);
    await expect(page.locator('#map-summary')).toHaveText(accepted ?? '');
  });
}

test('library and modal export dropdowns support pointer selection without changing the map', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('#save-name').fill('Dropdown example');
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await expect(page.locator('.saved-item')).toHaveCount(1);
  await expect(page.locator('#library-sort selectedcontent')).toHaveText('Favorites first');
  await page.locator('#library-sort').click();
  await page.getByRole('option', { name: 'Name A–Z', exact: true }).click();
  await expect(page.locator('#library-sort')).toHaveValue('name');
  const summary = await page.locator('#map-summary').textContent();
  await page.getByRole('button', { name: 'Export options', exact: true }).click();
  await expect(page.locator('#export-preset selectedcontent')).toHaveText('Standard PNG');
  await page.locator('#export-preset').click();
  await page.getByRole('option', { name: 'Roll20', exact: true }).click();
  await expect(page.locator('#export-preset')).toHaveValue('roll20');
  await expect(page.getByRole('button', { name: 'Download PNG', exact: true })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('#map-summary')).toHaveText(summary ?? '');
});

test('forced colors uses the native picker and retains keyboard selection', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  await openAppearance(page);
  const select = page.getByLabel('Room use', { exact: true });
  await expect(select).toHaveCSS('appearance', 'auto');
  await select.focus();
  await page.keyboard.press('ArrowDown');
  await expect(select).toHaveValue('Mixed rooms');
  await expect(select).toBeFocused();
});

test.describe('touch dropdowns', () => {
  test.use({ hasTouch: true });
  test('phone taps open the menu and select a pending setting', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/');
    await openAppearance(page);
    const accepted = await page.locator('#map-summary').textContent();
    const select = page.getByLabel('Room use', { exact: true });
    await select.tap();
    await page.getByRole('option', { name: 'Mixed rooms', exact: true }).tap();
    await expect(select).toHaveValue('Mixed rooms');
    await expect(page.locator('#map-summary')).toHaveText(accepted ?? '');
  });
});
