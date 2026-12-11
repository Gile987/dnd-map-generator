import { createCanvas } from '@napi-rs/canvas';
import { expect, expectTypeOf, test } from 'vitest';
import { ALL_MAP_TYPES, mapDimensions } from '../engine/model';
import type { MapDocument, MapType } from '../engine/model';
import type { EditableMapDocument } from '../engine/object-editor/document';
import { applyEditorCommand, proposeEditorCommand } from '../engine/object-editor/editor-commands';
import { editorPalette, isEditableMap } from '../engine/object-editor/editor-view';
import { renderMap } from '../rendering/render-map';
import { exportFilename } from '../rendering/export';
import { makeSavedMap, parseSavedMap } from '../save/save-format';
import { WorkbenchSession } from './workbench-session';
import type { MapCollection } from './map-settings';
import type { DraftChange, ParsedDraft, SettingsDrafts } from './settings-draft';

test('map type contracts cover the same types', () => {
  expectTypeOf<keyof MapCollection>().toEqualTypeOf<MapType>();
  expectTypeOf<keyof SettingsDrafts>().toEqualTypeOf<MapType>();
  expectTypeOf<MapDocument['type']>().toEqualTypeOf<MapType>();
  expectTypeOf<EditableMapDocument['type']>().toEqualTypeOf<MapType>();
  expectTypeOf<DraftChange['type']>().toEqualTypeOf<MapType>();
  expectTypeOf<Extract<ParsedDraft, { ok: true }>['type']>().toEqualTypeOf<MapType>();
});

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
  if (!isEditableMap(original)) throw new Error(`${type} does not support object editing`);
  const firstObject = editorPalette(original)[0];
  if (!firstObject) throw new Error(`${type} has no editable object palette`);
  const invalidPlacement = {
    kind: 'add',
    propKind: firstObject.kind,
    target: { x: -1, y: -1 },
  } as const;
  expect(proposeEditorCommand(original, invalidPlacement).ok).toBe(false);
  expect(applyEditorCommand(original, invalidPlacement).ok).toBe(false);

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
  session.updateDraft({ type, changes: { seed } });
  expect(session.pending()).toBe(true);
  expect(session.generationEffect()).toBe('layout');
  expect(session.generate()).toEqual({ ok: true, layoutChanged: true });
  expect(session.currentMap().seed).toBe(seed);
  expect(session.currentMap().type).toBe(type);
});
