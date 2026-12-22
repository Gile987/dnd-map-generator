import { expect, test } from '@playwright/test';
import { openAppearance } from './settings';
import { openAdditions } from './additions';
import { PNG } from './png';
import {
  changeCavernAppearance,
  generateCavern,
  shuffleCavernDetails,
} from '../src/app/engine/cavern-generate';
import { applyEditorCommand } from '../src/app/engine/object-editor/editor-commands';
import { cavernGroups } from '../src/app/engine/object-editor/cavern-document';

test('Cavern generates, edits, saves, reopens, and exports through the workbench', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('radio', { name: 'Cavern', exact: true }).check();
  await expect(page.locator('#map-summary')).toContainText('echoing-depths');
  await expect(page.locator('#map-summary')).toContainText('CHAMBERS');
  await openAppearance(page);
  await expect(page.getByRole('button', { name: 'Choose additions' })).toBeVisible();
  await page.getByRole('button', { name: 'Choose character', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Choose character', exact: true });
  await picker.getByRole('radio', { name: 'Luminous fungal cave', exact: true }).check();
  await picker.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Limestone');
  await page.getByRole('button', { name: 'Generate cavern' }).click();
  await expect(page.locator('#map-summary')).toContainText('Fungal');
  await page.getByRole('button', { name: 'Shuffle details' }).click();
  await expect(page.locator('#map-summary')).toContainText('r1');
  await page.getByRole('button', { name: 'Edit objects', exact: true }).click();
  await page.getByRole('button', { name: 'Add object', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Cavern object catalog' })).toBeVisible();
  const base = generateCavern({
    seed: 'echoing-depths',
    density: 'Balanced',
    character: 'Limestone',
  });
  if (!base.ok) throw new Error(base.error);
  const current = shuffleCavernDetails(
    changeCavernAppearance(base.map, {
      seed: base.map.seed,
      density: 'Balanced',
      character: 'Fungal',
    }),
  );
  const area = current.layout.encounter;
  const tile = current.layout.route.find((index) => {
    const x = index % 40;
    const y = Math.floor(index / 40);
    return (
      x >= area.x &&
      x < area.x + area.width &&
      y >= area.y &&
      y < area.y + area.height &&
      applyEditorCommand(current, {
        kind: 'add',
        propKind: 'stalagmite',
        target: { x, y },
      }).ok
    );
  });
  expect(tile).toBeDefined();
  if (tile === undefined) throw new Error('No editable route tile inside the encounter area');
  await page.getByRole('button', { name: 'Add Stalagmite', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Column', exact: true }).fill(String((tile % 40) + 1));
  await page
    .getByRole('spinbutton', { name: 'Row', exact: true })
    .fill(String(Math.floor(tile / 40) + 1));
  await page.getByRole('button', { name: 'Place object', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Customized');
  await page.locator('#save-name').fill('Fungal Cavern');
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  const saved = page
    .locator('.saved-item')
    .filter({ has: page.getByText('Fungal Cavern', { exact: true }) });
  await expect(saved).toBeVisible();
  await page.getByRole('radio', { name: 'Dungeon', exact: true }).check();
  await saved.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Fungal');
  await expect(page.locator('#map-summary')).toContainText('Customized');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Quick export PNG' }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toContain('cavern');
  expect(await PNG.read(await download.path())).toEqual({ width: 2560, height: 1920 });
  expect(errors).toEqual([]);
});

test('Cavern crystals and varied shallow and deep pools remain distinct through save and PNG export', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Cavern', exact: true }).check();
  const picker = await openAdditions(page);
  await expect(picker).toContainText(
    'An irregular pool of clear, walkable water in varying sizes.',
  );
  await expect(picker).toContainText(
    'An irregular dark pool in varying sizes that blocks movement.',
  );
  await expect(picker).not.toContainText('wall-side');
  for (const name of ['Crystal grotto', 'Shallow pool', 'Deep pool'])
    await picker.getByRole('checkbox', { name, exact: true }).check();
  await picker.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove Deep pool' })).toBeVisible();
  await page.getByRole('button', { name: 'Generate cavern' }).click();
  await expect(page.locator('#map-summary')).toContainText('Crystal grotto');
  await expect(page.locator('#map-summary')).toContainText('Shallow pool');
  await expect(page.locator('#map-summary')).toContainText('Deep pool');
  const generated = generateCavern({
    seed: 'echoing-depths',
    density: 'Balanced',
    character: 'Limestone',
    crystalGrotto: true,
    shallowPool: true,
    deepPool: true,
  });
  if (!generated.ok) throw Error(generated.error);
  const pool = cavernGroups(generated.map).find((group) => group.id === 'shallow-pool');
  if (!pool) throw Error('Missing shallow pool');
  let target;
  for (let y = 0; y < 30 && !target; y++)
    for (let x = 0; x < 40; x++)
      if (
        applyEditorCommand(generated.map, {
          kind: 'move-group',
          id: pool.id,
          target: { x, y },
          rotation: 1,
        }).ok
      ) {
        target = { x, y };
        break;
      }
  if (!target) throw Error('No legal rotated shallow pool location');
  await page.getByRole('button', { name: 'Edit objects', exact: true }).click();
  const objects = page.getByRole('combobox', { name: 'Objects on this map', exact: true });
  await objects.selectOption('group-shallow-pool');
  await page.getByRole('button', { name: 'Rotate addition right', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Addition rotation' })).toContainText('90°');
  await page.getByRole('spinbutton', { name: 'Column', exact: true }).fill(String(target.x + 1));
  await page.getByRole('spinbutton', { name: 'Row', exact: true }).fill(String(target.y + 1));
  await expect(page.getByRole('button', { name: 'Place object', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Place object', exact: true }).click();
  await page
    .locator('forge-preview canvas')
    .screenshot({ path: 'artifacts/cavern-rotated-pool.png' });
  await page.locator('#save-name').fill('Pools and crystals');
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  const saved = page
    .locator('.saved-item')
    .filter({ has: page.getByText('Pools and crystals', { exact: true }) });
  await expect(saved).toBeVisible();
  await page.getByRole('radio', { name: 'Dungeon', exact: true }).check();
  await saved.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Deep pool');
  await page.getByRole('button', { name: 'Edit objects', exact: true }).click();
  await objects.selectOption('group-shallow-pool');
  await expect(page.getByRole('status', { name: 'Addition rotation' })).toContainText('90°');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Quick export PNG' }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toContain('shallow-pool-deep-pool');
  expect(await PNG.read(await download.path())).toEqual({ width: 2560, height: 1920 });
});
