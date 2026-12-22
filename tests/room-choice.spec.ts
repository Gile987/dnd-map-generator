import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { SAVE_STORAGE_KEY, parseSavedMap } from '../src/app/save/save-format';
import { roomProtection } from '../src/app/engine/object-editor/room-purpose-state';
import { applyRoomPurpose } from '../src/app/engine/object-editor/room-purpose-command';

async function ready(page: Page) {
  await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
}
async function save(page: Page, name: string) {
  await ready(page);
  await page.locator('#save-name').fill(name);
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await expect(page.locator('.library-message .notice')).toHaveText(`Saved “${name}”.`);
  const data: unknown = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? '[]'),
    SAVE_STORAGE_KEY,
  );
  if (!Array.isArray(data)) throw Error('Missing library');
  const record = data.map(parseSavedMap).find((entry) => entry?.name === name);
  if (!record || record.map.type !== 'dungeon') throw Error('Missing Dungeon record');
  return record.map;
}
async function pngHash(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Quick export PNG', exact: true }).click();
  const download = await pending;
  return createHash('sha256')
    .update(await readFile(await download.path()))
    .digest('hex');
}
for (const width of [1440, 320])
  test(`${width}px: choose a room on the map, apply its purpose, confirm replacement, undo and reopen`, async ({
    page,
  }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/');
    await ready(page);
    const base = await save(page, 'Room source'),
      room = base.layout.rooms.find((room) => !roomProtection(base, room));
    if (!room) throw Error('Missing ordinary room');
    await page.locator('#seed').fill('pending-room-choice');
    await page.getByRole('button', { name: 'Edit rooms', exact: true }).click();
    const picker = page.getByRole('combobox', { name: 'Dungeon room', exact: true });
    const purpose = page.getByRole('combobox', { name: 'Purpose for selected room', exact: true });
    const apply = page.getByRole('button', { name: 'Apply room purpose', exact: true });
    await picker.selectOption(String(base.layout.entrance.roomId));
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: 'The entrance room keeps its architectural role.' }),
    ).toBeVisible();
    await expect(apply).toBeDisabled();
    await expect(purpose).toBeDisabled();
    const canvas = page.locator('forge-preview canvas');
    await canvas.scrollIntoViewIfNeeded();
    const rect = await canvas.boundingBox();
    if (!rect) throw Error('Missing canvas');
    const scale = Math.min(rect.width / 40, rect.height / 30) * 0.94;
    await page.mouse.click(
      rect.x + (rect.width - 40 * scale) / 2 + (room.x + room.width / 2) * scale,
      rect.y + (rect.height - 30 * scale) / 2 + (room.y + room.height / 2) * scale,
    );
    await expect(picker).toHaveValue(String(room.id));
    await purpose.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(purpose).toHaveValue('Barracks');
    expect(await save(page, 'Before applying room')).toEqual(base);
    await apply.click();
    await expect(
      page.getByRole('button', { name: 'Undo map change', exact: true }),
    ).toHaveAttribute('title', 'Undo change (1 available)');
    await ready(page);
    const chosen = await save(page, 'Chosen barracks'),
      expected = applyRoomPurpose(base, room.id, 'Barracks');
    if (!expected.ok) throw Error(expected.error);
    expect(chosen).toEqual(expected.document);
    await expect(page.locator('#seed')).toHaveValue('pending-room-choice');
    await expect(page.locator('forge-room-purpose-editor')).toBeVisible();
    await page.getByRole('button', { name: 'Undo map change', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Undo map change', exact: true }),
    ).toHaveAttribute('title', 'Undo change (0 available)');
    expect(await save(page, 'Undo room choice')).toEqual(base);
    await page.getByRole('button', { name: 'Redo map change', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Undo map change', exact: true }),
    ).toHaveAttribute('title', 'Undo change (1 available)');
    expect(await save(page, 'Redo room choice')).toEqual(chosen);
    await purpose.selectOption('Storeroom');
    await expect(apply).toBeDisabled();
    expect(await save(page, 'Unconfirmed room')).toEqual(chosen);
    await page
      .getByRole('checkbox', { name: 'Replace this room’s object customizations', exact: true })
      .check();
    await apply.click();
    await expect(
      page.getByRole('button', { name: 'Undo map change', exact: true }),
    ).toHaveAttribute('title', 'Undo change (2 available)');
    await ready(page);
    const stores = await save(page, 'Chosen storeroom');
    expect(stores.objectEdits?.roomPurposes).toContainEqual({
      roomId: room.id,
      purpose: 'Storeroom',
    });
    await page.screenshot({
      path: `artifacts/room-choice/${width}-room-editor.png`,
      fullPage: true,
    });
    const png = await pngHash(page);
    await page.reload();
    await page
      .locator('.saved-item')
      .filter({ has: page.getByText('Chosen storeroom', { exact: true }) })
      .getByRole('button', { name: 'Open', exact: true })
      .click();
    await ready(page);
    expect(await pngHash(page)).toBe(png);
    await page.getByRole('button', { name: 'Edit rooms', exact: true }).click();
    await picker.selectOption(String(room.id));
    await expect(purpose).toHaveValue('Storeroom');
    await page
      .locator('forge-room-purpose-editor')
      .screenshot({ path: `artifacts/room-choice/${width}-controls.png` });
  });

test('reroll one room, confirm a second reroll, undo, and reopen the saved result', async ({
  page,
}) => {
  await page.goto('/');
  await ready(page);
  const base = await save(page, 'Before reroll');
  const room = base.layout.rooms.find((item) => !roomProtection(base, item));
  if (!room) throw Error('Missing ordinary room');
  await page.getByRole('button', { name: 'Edit rooms', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Dungeon room', exact: true })
    .selectOption(String(room.id));
  const reroll = page.getByRole('button', { name: 'Reroll this room', exact: true });
  await reroll.click();
  await expect(page.getByRole('button', { name: 'Undo map change', exact: true })).toHaveAttribute(
    'title',
    'Undo change (1 available)',
  );
  await ready(page);
  const first = await save(page, 'First reroll');
  const expected = applyRoomPurpose(base, room.id, 'General', false, true);
  if (!expected.ok) throw Error(expected.error);
  expect(first).toEqual(expected.document);
  await expect(reroll).toBeDisabled();
  await page
    .getByRole('checkbox', { name: 'Replace this room’s object customizations', exact: true })
    .check();
  await reroll.click();
  await expect(page.getByRole('button', { name: 'Undo map change', exact: true })).toHaveAttribute(
    'title',
    'Undo change (2 available)',
  );
  await ready(page);
  const second = await save(page, 'Second reroll');
  expect(second).not.toEqual(first);
  await page.getByRole('button', { name: 'Undo map change', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Undo map change', exact: true })).toHaveAttribute(
    'title',
    'Undo change (1 available)',
  );
  expect(await save(page, 'Undo second reroll')).toEqual(first);
  await page.reload();
  await page
    .locator('.saved-item')
    .filter({ has: page.getByText('Second reroll', { exact: true }) })
    .getByRole('button', { name: 'Open', exact: true })
    .click();
  expect(await save(page, 'Reopened reroll')).toEqual(second);
});
