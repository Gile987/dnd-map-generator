import '@angular/compiler';
import { expect, test } from 'vitest';
import { ALL_MAP_TYPES, mapDimensions } from '../model';
import type { EditableMapDocument, Point } from '../model';
import { initialMaps } from '../../workbench/map-lifecycle';
import { WorkbenchSession } from '../../workbench/workbench-session';
import { makeSavedMap, parseSavedMap } from '../../save/save-format';
import { applyEditorCommand } from './editor-commands';
import { editorInstances, editorPalette } from './editor-view';

function legalAdd(map: EditableMapDocument): { point: Point; document: EditableMapDocument } {
  const { width, height } = mapDimensions(map);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const result = applyEditorCommand(map, {
        kind: 'add',
        propKind: 'moss',
        target: { x, y },
      });
      if (result.ok && result.document !== map)
        return { point: { x, y }, document: result.document };
    }
  throw Error(`No legal moss placement on ${map.type}`);
}

test.each(ALL_MAP_TYPES)(
  '%s brush uses domain validation and commits one saved, undoable stroke',
  (type) => {
    const base = initialMaps()[type];
    expect(editorPalette(base).some((item) => item.kind === 'moss')).toBe(true);
    const first = legalAdd(base);
    const second = legalAdd(first.document);
    const command = {
      kind: 'paint' as const,
      propKind: 'moss' as const,
      targets: [first.point, { x: -1, y: -1 }, first.point, second.point],
    };
    const result = applyEditorCommand(base, command);
    if (!result.ok) throw Error(result.error);
    expect(result.document).toEqual(second.document);
    expect(editorInstances(result.document).length - editorInstances(base).length).toBe(2);
    expect(
      parseSavedMap(
        makeSavedMap(
          result.document,
          'Painted',
          'data:image/png;base64,AAAA',
          `paint-${type}`,
          '2026-12-23T00:00:00Z',
        ),
      )?.map,
    ).toEqual(result.document);
    const session = new WorkbenchSession();
    session.openSaved(base);
    expect(session.editObjects(base, command)).toEqual(result);
    expect(session.shuffleHistory().undo).toBe(1);
    session.undoShuffle();
    expect(session.map()).toEqual(base);
    session.redoShuffle();
    expect(session.map()).toEqual(result.document);
    expect(applyEditorCommand(base, { ...command, targets: [{ x: -1, y: -1 }] }).ok).toBe(false);
  },
);
