import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import {
  makeSavedMap,
  parseSavedMap,
  SAVE_STORAGE_KEY,
  serializeBundle,
} from '../src/app/save/save-format';
import { generateCourtyard } from '../src/app/engine/courtyard-generate';
import { applyCourtyardCommand } from '../src/app/engine/object-editor/courtyard-commands';
import { setAddition } from './additions';

test('ruined market generates, saves, reopens, and exports as a courtyard addition', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Courtyard', exact: true }).check();
  await expect(page.getByRole('heading', { name: 'Ruined Courtyard', exact: true })).toBeVisible();
  await setAddition(page, 'Ruined market');
  await page.getByRole('button', { name: 'Generate courtyard', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Ruined market');
  await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('forge-preview canvas')).toHaveAttribute(
    'aria-label',
    /ruined market.*stall.*goods/i,
  );
  await page.locator('#save-name').fill('Market courtyard');
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await expect(page.locator('.library-message .notice')).toContainText('Market courtyard');
  const raw = await page.evaluate((key) => localStorage.getItem(key), SAVE_STORAGE_KEY);
  const records: unknown = JSON.parse(raw ?? '[]');
  if (!Array.isArray(records)) throw Error('Missing library');
  const saved = records.map(parseSavedMap).find((record) => record?.name === 'Market courtyard');
  expect(saved?.map.type).toBe('courtyard');
  if (saved?.map.type !== 'courtyard') throw Error('Missing market map');
  expect(saved.map.decoration.market).toBe(true);
  expect(saved.map.decoration.props.filter((prop) => prop.kind.startsWith('market_'))).toHaveLength(
    4,
  );
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Quick export PNG', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toContain('-ruined-market');
  const bytes = await readFile(await file.path());
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  const card = page.locator('.saved-item').filter({
    has: page.locator('.saved-name').getByText('Market courtyard', { exact: true }),
  });
  await card.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Ruined market');
});

test('market rotates as one group with exact Undo, Redo, save, and PNG output', async ({
  page,
}) => {
  const generated = generateCourtyard({
    seed: 'market-court',
    density: 'Balanced',
    character: 'Overgrown',
    fountain: false,
    market: true,
  });
  if (!generated.ok) throw Error(generated.error);
  const base = generated.map;
  let target: { x: number; y: number } | undefined;
  let expected;
  for (let y = 0; y < 30 && !target; y++)
    for (let x = 0; x < 40 && !target; x++) {
      const result = applyCourtyardCommand(base, {
        kind: 'move-group',
        id: 'market',
        target: { x, y },
        rotation: 1,
      });
      if (result.ok && result.document !== base) {
        target = { x, y };
        expected = result.document;
      }
    }
  if (!target || !expected) throw Error('No valid market rotation');
  await page.goto('/');
  const record = makeSavedMap(
    base,
    'Market starting map',
    'data:image/png;base64,AAAA',
    'market-start',
    '2026-12-23T00:00:00Z',
  );
  await page.locator('input[type=file]').setInputFiles({
    name: 'market.json',
    mimeType: 'application/json',
    buffer: Buffer.from(serializeBundle([record])),
  });
  await expect(page.locator('.library-message .notice')).toContainText('Imported 1 map');
  await page.locator('.saved-item').getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Ruined market');
  await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
  const png = async () => {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Quick export PNG', exact: true }).click();
    const file = await pending;
    return readFile(await file.path());
  };
  const originalPng = await png();
  await page.getByRole('button', { name: 'Edit objects', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Objects on this map', exact: true })
    .selectOption('group-market');
  await page.getByRole('spinbutton', { name: 'Column', exact: true }).fill(String(target.x + 1));
  await page.getByRole('spinbutton', { name: 'Row', exact: true }).fill(String(target.y + 1));
  await page.getByRole('button', { name: 'Rotate addition right', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Valid position' })).toBeVisible();
  await page.getByRole('button', { name: 'Place object', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Customized');
  await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
  const rotatedPng = await png();
  expect(rotatedPng.equals(originalPng)).toBe(false);
  await page.getByRole('button', { name: 'Undo map change', exact: true }).click();
  await expect(page.locator('#map-summary')).not.toContainText('Customized');
  await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
  expect((await png()).equals(originalPng)).toBe(true);
  await page.getByRole('button', { name: 'Redo map change', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Customized');
  await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
  expect((await png()).equals(rotatedPng)).toBe(true);
  await page.locator('#save-name').fill('Rotated market');
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await expect(page.locator('.library-message .notice')).toContainText('Rotated market');
  const raw = await page.evaluate((key) => localStorage.getItem(key), SAVE_STORAGE_KEY);
  const records: unknown = JSON.parse(raw ?? '[]');
  if (!Array.isArray(records)) throw Error('Missing library');
  const saved = records.map(parseSavedMap).find((entry) => entry?.name === 'Rotated market');
  expect(saved?.map).toEqual(expected);
  await page.reload();
  const card = page.locator('.saved-item').filter({
    has: page.locator('.saved-name').getByText('Rotated market', { exact: true }),
  });
  await card.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Ruined market');
  await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
  expect((await png()).equals(rotatedPng)).toBe(true);
});
