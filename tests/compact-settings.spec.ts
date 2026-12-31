import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { SAVE_STORAGE_KEY, parseSavedMap } from '../src/app/save/save-format';
import { openAppearance } from './settings';

async function ready(page: Page) {
  await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
}
async function save(page: Page, name: string) {
  await ready(page);
  await page.locator('#save-name').fill(name);
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await expect(page.locator('.library-message .notice')).toHaveText(`Saved “${name}”.`);
  const records: unknown = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? '[]'),
    SAVE_STORAGE_KEY,
  );
  if (!Array.isArray(records)) throw Error('Missing saves');
  const record = records.map(parseSavedMap).find((record) => record?.name === name);
  if (!record) throw Error('Missing saved map');
  return record.map;
}
for (const [width, height, type] of [
  [1440, 1000, 'Dungeon'],
  [800, 700, 'Tower'],
  [768, 900, 'Forest'],
  [320, 800, 'Courtyard'],
] as const)
  test(`${type} at ${width}px: compact disclosures retain drafts and keep accepted-map actions separate`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByRole('radio', { name: type, exact: true }).check();
    await ready(page);
    const settings = page.locator('aside[forge-settings-panel]');
    const sections = settings.locator('details.settings-section');
    const layout = sections.filter({
      has: page.locator('summary > span').getByText('Layout', { exact: true }),
    });
    const appearance = sections.filter({
      has: page.getByText('Appearance & furnishings', { exact: true }),
    });
    const summary = appearance.locator(':scope > summary');
    await expect(sections).toHaveCount(2);
    await expect(layout).toHaveAttribute('open', '');
    expect(await appearance.evaluate((node) => (node as HTMLDetailsElement).open)).toBe(false);
    expect((await settings.boundingBox())?.height).toBeLessThan(type === 'Tower' ? 1000 : 800);
    const base = await save(page, 'Accepted settings');
    await summary.focus();
    await page.keyboard.press('Enter');
    expect(await appearance.evaluate((node) => (node as HTMLDetailsElement).open)).toBe(true);
    if (width > 800) {
      const actions = settings.locator('.generation-actions');
      await expect(actions).toHaveCSS('position', 'static');
      const footer = await actions.boundingBox();
      const appearanceBounds = await appearance.boundingBox();
      if (!footer || !appearanceBounds) throw new Error('Missing settings bounds');
      expect(footer.y).toBeGreaterThanOrEqual(appearanceBounds.y + appearanceBounds.height - 1);
    }
    await page.getByRole('radio', { name: 'Sparse', exact: true }).check();
    await summary.focus();
    await page.keyboard.press('Space');
    expect(await appearance.evaluate((node) => (node as HTMLDetailsElement).open)).toBe(false);
    await expect(summary).toContainText('Sparse');
    await expect(page.getByRole('region', { name: 'Pending changes', exact: true })).toBeVisible();
    expect(await save(page, 'Collapsed draft')).toEqual(base);
    await openAppearance(page);
    await expect(page.getByRole('radio', { name: 'Sparse', exact: true })).toBeChecked();
    const shuffle = page.getByRole('button', { name: 'Shuffle details', exact: true });
    await expect(
      page.locator('.map-toolbar').getByRole('button', { name: 'Shuffle details', exact: true }),
    ).toHaveCount(1);
    await shuffle.click();
    await expect(page.locator('.status')).toContainText('shuffled');
    await ready(page);
    const shuffled = await save(page, 'Shuffled accepted settings');
    expect(shuffled.decoration.density).toBe(base.decoration.density);
    await expect(page.getByRole('radio', { name: 'Sparse', exact: true })).toBeChecked();
    await page.getByRole('button', { name: 'Undo change', exact: true }).click();
    await expect(page.locator('.status')).toContainText('Change undone.');
    await ready(page);
    expect(await save(page, 'Undo toolbar action')).toEqual(base);
    const review = settings.locator('.pending-settings details');
    await review.locator(':scope > summary').click();
    await expect(review.locator('dl')).toBeVisible();
    await page.getByRole('button', { name: 'Reset changes', exact: true }).click();
    await expect(settings.locator('.pending-settings')).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Balanced', exact: true })).toBeChecked();
    await summary.click();
    await page.screenshot({
      path: `artifacts/compact-settings/${width}-${type.toLowerCase()}.png`,
      fullPage: true,
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });

test('one map history toolbar uses Current while Pinned is displayed and stays available in edit modes', async ({
  page,
}) => {
  await page.goto('/');
  await ready(page);
  const base = await save(page, 'Toolbar source');
  if (base.type !== 'dungeon') throw Error('Missing Dungeon');
  await page.getByRole('button', { name: 'Pin this map', exact: true }).click();
  await page.getByRole('button', { name: 'Edit objects', exact: true }).click();
  const picker = page.getByRole('combobox', { name: 'Objects on this map', exact: true });
  const option = await picker.locator('option:not([value=""])').first().getAttribute('value');
  if (!option) throw Error('Missing object');
  await picker.selectOption(option);
  // The default dungeon exposes an independent ordinary object first.
  await page.getByRole('button', { name: 'Remove object', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Undo map change', exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Pinned', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Shuffle unlocked rooms', exact: true }),
  ).toBeEnabled();
  await page.getByRole('button', { name: 'Undo change', exact: true }).click();
  await expect(page.locator('.status')).toContainText('Change undone.');
  await ready(page);
  expect(await save(page, 'Current restored from pin view')).toEqual(base);
  await expect(page.getByRole('button', { name: 'Shuffle details', exact: true })).toBeEnabled();
});

test('an invalid draft reveals collapsed controls without replacing the accepted map', async ({
  page,
}) => {
  await page.goto('/');
  await ready(page);
  const before = await page.locator('#map-summary').textContent();
  await page.getByLabel('World seed').fill('');
  const layout = page
    .locator('details.settings-section')
    .filter({ has: page.getByText('Layout', { exact: true }) });
  await layout.locator(':scope > summary').click();
  await expect(page.getByLabel('World seed')).not.toBeVisible();
  await page.getByRole('button', { name: 'Generate dungeon', exact: true }).click();
  await ready(page);
  await expect(page.getByLabel('World seed')).toBeVisible();
  await expect(page.getByLabel('World seed')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#map-summary')).toHaveText(before ?? '');
});
