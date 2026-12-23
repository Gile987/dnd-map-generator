import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { generateDungeon } from '../src/app/engine/generate';
import { applyEditorCommand } from '../src/app/engine/object-editor/editor-commands';
import { parseSavedMap, SAVE_STORAGE_KEY } from '../src/app/save/save-format';

async function screenPoint(page: Page, x: number, y: number) {
  const canvas = page.locator('forge-preview canvas');
  await canvas.scrollIntoViewIfNeeded();
  const rect = await canvas.boundingBox();
  if (!rect) throw Error('Missing canvas');
  const scale = Math.min(rect.width / 40, rect.height / 30) * 0.94;
  return {
    x: rect.x + (rect.width - 40 * scale) / 2 + (x + 0.5) * scale,
    y: rect.y + (rect.height - 30 * scale) / 2 + (y + 0.5) * scale,
  };
}

test('paint brush drags across squares, saves the result, and undoes the stroke at once', async ({
  page,
}) => {
  const generated = generateDungeon({
    seed: 'mosslit-sanctum',
    roomCount: 6,
    density: 'Balanced',
    preset: 'Mosslit',
  });
  if (!generated.ok) throw Error(generated.error);
  const base = generated.map;
  let pair;
  for (let y = 1; y < 29 && !pair; y++)
    for (let x = 1; x < 38; x++) {
      const first = applyEditorCommand(base, { kind: 'add', propKind: 'moss', target: { x, y } });
      if (!first.ok) continue;
      const second = applyEditorCommand(first.document, {
        kind: 'add',
        propKind: 'moss',
        target: { x: x + 1, y },
      });
      if (second.ok) {
        pair = { x, y, expected: second.document };
        break;
      }
    }
  if (!pair) throw Error('Missing adjacent legal moss squares');
  await page.goto('/');
  await page.getByRole('button', { name: 'Edit objects', exact: true }).click();
  await page.getByRole('button', { name: 'Paint brush', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Paint brush', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Add object', exact: true }).click();
  await page.getByRole('button', { name: 'Add Moss', exact: true }).click();
  const start = await screenPoint(page, pair.x, pair.y);
  const end = await screenPoint(page, pair.x + 1, pair.y);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.editor-message')).toContainText('Painted 2 objects');
  await page.locator('#save-name').fill('Painted map');
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await expect(page.locator('.library-message .notice')).toContainText('Saved “Painted map”.');
  const raw: unknown = JSON.parse(
    (await page.evaluate((key) => localStorage.getItem(key), SAVE_STORAGE_KEY)) ?? '[]',
  );
  if (!Array.isArray(raw)) throw Error('Missing saved library');
  const saved = raw.map(parseSavedMap).find((record) => record?.name === 'Painted map');
  expect(saved?.map).toEqual(pair.expected);
  await page.getByRole('button', { name: 'Undo map change', exact: true }).click();
  await expect(page.locator('#map-summary')).not.toContainText('Customized');
  await page.getByRole('button', { name: 'Redo map change', exact: true }).click();
  await expect(page.locator('#map-summary')).toContainText('Customized');
});
