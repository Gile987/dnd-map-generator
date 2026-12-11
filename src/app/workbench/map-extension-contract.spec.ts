import { createCanvas } from '@napi-rs/canvas';
import { expect, test } from 'vitest';
import { ALL_MAP_TYPES, assertNever, mapDimensions } from '../engine/model';
import { editorPalette, isEditableMap } from '../engine/object-editor/editor-view';
import { renderMap } from '../rendering/render-map';
import { exportFilename } from '../rendering/export';
import { makeSavedMap, parseSavedMap } from '../save/save-format';
import { WorkbenchSession } from './workbench-session';

test.each(ALL_MAP_TYPES)('%s participates in the shared map lifecycle', (type) => {
  const session = new WorkbenchSession();
  session.selectMapType(type);
  const original = session.currentMap();
  expect(original.type).toBe(type);
  expect(session.map()).toBe(original);
  expect(session.draft().type).toBe(type);

  const { width, height } = mapDimensions(original);
  const canvas = createCanvas(width * 8, height * 8);
  renderMap(canvas.getContext('2d'), original, { grid: false, pixelsPerTile: 8 });
  expect(canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3]).toBeGreaterThan(0);
  expect(exportFilename(original)).toMatch(/\.png$/);
  if (isEditableMap(original)) expect(editorPalette(original).length).toBeGreaterThan(0);

  const saved = makeSavedMap(
    original,
    `Contract ${type}`,
    'data:image/png;base64,AAAA',
    `contract-${type}`,
    '2026-12-10T00:00:00.000Z',
  );
  expect(parseSavedMap(saved)?.map).toEqual(original);
  expect(session.shuffle()).toBe(true);
  const shuffled = session.currentMap();
  expect(session.shuffleHistory().undo).toBe(1);
  session.undoShuffle();
  expect(session.currentMap()).toBe(original);
  session.redoShuffle();
  expect(session.currentMap()).toBe(shuffled);
  session.undoShuffle();
  expect(session.currentMap()).toBe(original);
  session.openSaved(saved.map);
  expect(session.currentMap()).toEqual(original);
  expect(session.draft().type).toBe(type);
  const seed = `contract-${type}-next`;
  switch (type) {
    case 'dungeon':
      session.updateDraft({ type, changes: { seed } });
      break;
    case 'forest':
      session.updateDraft({ type, changes: { seed } });
      break;
    case 'courtyard':
      session.updateDraft({ type, changes: { seed } });
      break;
    case 'tower':
      session.updateDraft({ type, changes: { seed } });
      break;
    default:
      assertNever(type);
  }
  expect(session.pending()).toBe(true);
  expect(session.generationEffect()).toBe('layout');
  expect(session.generate()).toEqual({ ok: true, layoutChanged: true });
  expect(session.currentMap().seed).toBe(seed);
  expect(session.currentMap().type).toBe(type);
});
