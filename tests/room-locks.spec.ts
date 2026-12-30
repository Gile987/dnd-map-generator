import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { SAVE_STORAGE_KEY, parseSavedMap } from '../src/app/save/save-format';
import { dungeonShuffleRooms } from '../src/app/engine/object-editor/room-locks';
import { shuffleDungeonRooms } from '../src/app/engine/object-editor/room-shuffle';

async function ready(page: Page) {
  await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
}
async function save(page: Page, name: string) {
  await ready(page);
  await page.locator('#save-name').fill(name);
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await expect(page.locator('.library-message .notice')).toHaveText(`Saved “${name}”.`);
  const raw: unknown = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? '[]'),
    SAVE_STORAGE_KEY,
  );
  if (!Array.isArray(raw)) throw Error('Missing library');
  const record = raw.map(parseSavedMap).find((record) => record?.name === name);
  if (!record || record.map.type !== 'dungeon') throw Error('Missing Dungeon save');
  return record.map;
}
async function png(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Quick export PNG', exact: true }).click();
  const download = await pending;
  return createHash('sha256')
    .update(await readFile(await download.path()))
    .digest('hex');
}

for (const width of [1440, 320])
  test(`${width}px: room locks, selective shuffle confirmation, history, pins and exact saved PNG`, async ({
    page,
  }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/');
    const base = await save(page, 'Lock source');
    const room = dungeonShuffleRooms(base)[0];
    if (!room) throw Error('Missing ordinary room');
    const originalPng = await png(page);
    await page.getByRole('button', { name: 'Edit rooms', exact: true }).click();
    const picker = page.getByRole('combobox', { name: 'Dungeon room', exact: true });
    await picker.selectOption(String(base.layout.entrance.roomId));
    await expect(
      page.getByRole('button', { name: 'Lock room for Shuffle', exact: true }),
    ).toBeDisabled();
    await picker.selectOption(String(room.id));
    const lock = page.getByRole('button', { name: 'Lock room for Shuffle', exact: true });
    await lock.focus();
    await page.keyboard.press('Enter');
    const unlock = page.getByRole('button', { name: 'Unlock room', exact: true });
    await expect(unlock).toHaveAttribute('aria-pressed', 'true');
    await expect(picker.locator('option:checked')).toContainText('locked');
    const locked = await save(page, 'Locked before shuffle');
    await page
      .locator('forge-object-editor')
      .screenshot({ path: `artifacts/room-locks/${width}-locked-map.png` });
    expect(locked.objectEdits?.lockedRooms).toEqual([room.id]);
    expect(await png(page)).toBe(originalPng);
    await page.locator('#seed').fill('pending-locked-layout');
    await page.getByRole('button', { name: 'Pin this map', exact: true }).click();
    const shuffle = page.getByRole('button', { name: 'Shuffle unlocked rooms', exact: true });
    await shuffle.click();
    await ready(page);
    const first = await save(page, 'First locked shuffle');
    const expected = shuffleDungeonRooms(locked);
    if (!expected.ok) throw Error(expected.error);
    expect(first).toEqual(expected.document);
    await expect(page.locator('#seed')).toHaveValue('pending-locked-layout');
    await shuffle.click();
    const dialog = page.getByRole('dialog', { name: 'Replace unlocked room customizations?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
    await dialog.screenshot({ path: `artifacts/room-locks/${width}-confirmation.png` });
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(shuffle).toBeFocused();
    expect(await save(page, 'Canceled room shuffle')).toEqual(first);
    await shuffle.click();
    await dialog.getByRole('button', { name: 'Replace and shuffle rooms', exact: true }).click();
    await ready(page);
    const second = await save(page, 'Second locked shuffle');
    expect(second).not.toEqual(first);
    expect(second.objectEdits?.lockedRooms).toEqual([room.id]);
    await page.getByRole('button', { name: 'Undo map change', exact: true }).click();
    expect(await save(page, 'Undo selective shuffle')).toEqual(first);
    await page.getByRole('button', { name: 'Redo map change', exact: true }).click();
    expect(await save(page, 'Redo selective shuffle')).toEqual(second);
    await page
      .locator('forge-room-purpose-editor')
      .screenshot({ path: `artifacts/room-locks/${width}-controls.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const secondPng = await png(page);
    await page.getByRole('button', { name: 'Pinned', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Edit rooms', exact: true })).toBeDisabled();
    expect(await png(page)).toBe(originalPng);
    // Current controls drive the confirmation even while the older pin is displayed.
    await shuffle.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await page.reload();
    await page
      .locator('.saved-item')
      .filter({ has: page.getByText('Second locked shuffle', { exact: true }) })
      .getByRole('button', { name: 'Open', exact: true })
      .click();
    await ready(page);
    expect(await png(page)).toBe(secondPng);
    await page.getByRole('button', { name: 'Edit rooms', exact: true }).click();
    await picker.selectOption(String(room.id));
    await expect(unlock).toHaveAttribute('aria-pressed', 'true');
    await unlock.click();
    await expect(
      page.getByRole('button', { name: 'Lock room for Shuffle', exact: true }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect((await save(page, 'Unlocked saved room')).objectEdits?.lockedRooms).toBeUndefined();
    await page.getByRole('button', { name: 'Undo map change', exact: true }).click();
    await expect(unlock).toHaveAttribute('aria-pressed', 'true');
  });
