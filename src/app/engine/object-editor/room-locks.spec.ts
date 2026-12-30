import '@angular/compiler';
import { createHash } from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';
import { afterEach, expect, test, vi } from 'vitest';
import { generateDungeon } from '../generate';
import type { DungeonSettings, Room } from '../model';
import { areasOverlap } from '../feature-reservation';
import { toggleDungeonDoor, dungeonDoors } from '../dungeon-doors';
import { renderMap } from '../../rendering/render-map';
import { makeSavedMap, parseSavedMap, parseBundle, serializeBundle } from '../../save/save-format';
import { WorkbenchSession } from '../../workbench/workbench-session';
import { dungeonBase, dungeonInstances } from './document';
import type { DungeonDocument } from './document';
import { applyObjectCommand } from './commands';
import { orderedDungeonObjects } from './dungeon-drawing-order';
import { authoredObjectArea } from './object-geometry';
import { roomProtection } from './room-purpose-state';
import * as roomCommands from './room-purpose-command';
import { setRoomLock, dungeonShuffleRooms, roomShuffleNeedsConfirmation } from './room-locks';
import { shuffleDungeonRooms } from './room-shuffle';

afterEach(() => vi.restoreAllMocks());

function fixture(settings: Partial<DungeonSettings> = {}): DungeonDocument {
  const result = generateDungeon({
    seed: 'watch-house',
    roomCount: 8,
    density: 'Balanced',
    preset: 'Mosslit',
    ...settings,
  });
  if (!result.ok) throw Error(result.error);
  return result.map;
}
function lock(map: DungeonDocument, id: number, locked = true): DungeonDocument {
  const result = setRoomLock(map, id, locked);
  if (!result.ok) throw Error(result.error);
  return result.document;
}
function ordinary(map: DungeonDocument): Room {
  const room = dungeonShuffleRooms(map)[0];
  if (!room) throw Error('Missing ordinary room');
  return room;
}
function itemsIn(map: DungeonDocument, room: Room) {
  return orderedDungeonObjects(
    dungeonInstances(map),
    map.objectEdits?.version === 5 ? map.objectEdits.order : [],
  ).filter((item) => areasOverlap(room, authoredObjectArea(item.prop)));
}
function saved(map: DungeonDocument) {
  return makeSavedMap(
    map,
    'Locked rooms',
    'data:image/png;base64,AAAA',
    'locks',
    '2026-12-30T00:00:00Z',
  );
}
function pixels(map: DungeonDocument, room?: Room): string {
  const ctx = createCanvas(1280, 960).getContext('2d');
  renderMap(ctx, map, { grid: true, pixelsPerTile: 32 });
  const bounds = room ?? { x: 0, y: 0, width: 40, height: 30 };
  return createHash('sha256')
    .update(
      ctx.getImageData(bounds.x * 32, bounds.y * 32, bounds.width * 32, bounds.height * 32).data,
    )
    .digest('hex');
}

test('locking is a pixel-neutral saved customization; the final unlock restores the original document', () => {
  const base = fixture(),
    room = ordinary(base),
    before = structuredClone(base);
  const next = lock(base, room.id);
  expect(next.decoration).toBe(base.decoration);
  expect(pixels(next)).toBe(pixels(base));
  expect(setRoomLock(next, room.id, true)).toEqual({ ok: true, document: next });
  expect(parseSavedMap(saved(next))?.map).toEqual(next);
  expect(parseBundle(serializeBundle([saved(next)]))).toMatchObject({
    ok: true,
    maps: [saved(next)],
  });
  expect(lock(next, room.id, false)).toEqual(base);
  expect(base).toEqual(before);
  expect(setRoomLock(base, 999, true).ok).toBe(false);
  expect(setRoomLock(base, base.layout.entrance.roomId, true).ok).toBe(false);
});

test('selective Shuffle preserves locked artwork, architecture, complete additions, order and open doors', () => {
  const base = fixture({
    density: 'Cluttered',
    scene: 'Forgotten study',
    furniture: 'dining-table',
    landmark: 'weathered-statue',
    ritual: true,
  });
  const room = ordinary(base);
  const door = dungeonDoors(base.layout)[0];
  if (!door) throw Error('Missing door');
  const opened = toggleDungeonDoor(base, door.id);
  if (!opened.ok) throw Error(opened.error);
  const map = lock(opened.document, room.id);
  const before = structuredClone(map);
  const protectedRooms = map.layout.rooms.filter(
    (item) => item.id === room.id || roomProtection(map, item),
  );
  const result = shuffleDungeonRooms(map);
  if (!result.ok) throw Error(result.error);
  expect(result.document).not.toEqual(map);
  expect(result.document.decoration).toBe(map.decoration);
  expect(result.document.doorStates).toBe(map.doorStates);
  expect(result.document.objectEdits?.lockedRooms).toEqual([room.id]);
  for (const protectedRoom of protectedRooms)
    expect(itemsIn(result.document, protectedRoom)).toEqual(itemsIn(map, protectedRoom));
  expect(pixels(result.document, room)).toBe(pixels(map, room));
  expect(shuffleDungeonRooms(map)).toEqual(result);
  expect(parseSavedMap(saved(result.document))?.map).toEqual(result.document);
  expect(map).toEqual(before);
});

test('locked rooms allow explicit edits; room and object commands retain the lock', () => {
  const base = fixture(),
    room = ordinary(base);
  const locked = lock(base, room.id);
  const assigned = roomCommands.applyRoomPurpose(locked, room.id, 'Barracks');
  if (!assigned.ok) throw Error(assigned.error);
  expect(assigned.document.objectEdits?.lockedRooms).toEqual([room.id]);
  const removable = itemsIn(assigned.document, room).find((item) => item.id.startsWith('added-'));
  if (!removable) throw Error('Missing room furnishings');
  const removed = applyObjectCommand(assigned.document, { kind: 'remove', id: removable.id });
  if (!removed.ok) throw Error(removed.error);
  expect(removed.document.objectEdits?.lockedRooms).toEqual([room.id]);
  const edits = removed.document.objectEdits;
  if (!edits || edits.version !== 5) throw Error('Missing room edits');
  const reordered: DungeonDocument = {
    ...removed.document,
    objectEdits: {
      ...edits,
      order: dungeonInstances(removed.document)
        .map((item) => item.id)
        .reverse(),
    },
  };
  expect(parseSavedMap(saved(reordered))?.map).toEqual(reordered);
  const shuffled = shuffleDungeonRooms(reordered, true);
  if (!shuffled.ok) throw Error(shuffled.error);
  expect(itemsIn(shuffled.document, room)).toEqual(itemsIn(reordered, room));
  expect(pixels(shuffled.document, room)).toBe(pixels(reordered, room));
  expect(applyObjectCommand(shuffled.document, { kind: 'reset' })).toEqual({
    ok: true,
    document: base,
  });
});

test('unlocked customizations require confirmation and repeated shuffles preserve locks', () => {
  const base = fixture(),
    lockedRoom = ordinary(base),
    map = lock(base, lockedRoom.id);
  const first = shuffleDungeonRooms(map);
  if (!first.ok) throw Error(first.error);
  expect(roomShuffleNeedsConfirmation(map)).toBe(false);
  expect(roomShuffleNeedsConfirmation(first.document)).toBe(true);
  expect(shuffleDungeonRooms(first.document)).toMatchObject({
    ok: false,
    error: expect.stringContaining('Confirm'),
  });
  const second = shuffleDungeonRooms(first.document, true);
  if (!second.ok) throw Error(second.error);
  expect(second.document).not.toEqual(first.document);
  expect(itemsIn(second.document, lockedRoom)).toEqual(itemsIn(map, lockedRoom));
  expect(second.document.objectEdits?.lockedRooms).toEqual(map.objectEdits?.lockedRooms);
});

test('all locked and boundary-crossing rooms refuse without changing the source', () => {
  let map = fixture();
  for (const room of dungeonShuffleRooms(map)) map = lock(map, room.id);
  const before = structuredClone(map);
  expect(shuffleDungeonRooms(map, true)).toMatchObject({
    ok: false,
    error: expect.stringContaining('No unlocked'),
  });
  expect(map).toEqual(before);
  const source = fixture(),
    room = ordinary(source);
  const crossing: DungeonDocument = {
    ...source,
    objectEdits: {
      version: 5,
      nextId: 2,
      moves: [],
      removed: [],
      groups: [],
      order: [],
      added: [
        {
          id: 'added-1',
          prop: {
            kind: 'wooden_bench',
            blocking: true,
            variation: 0.5,
            x: room.x + room.width - 1,
            y: room.y + 1,
            footprint: { width: 2, height: 1 },
            rotation: 0,
          },
        },
      ],
    },
  };
  const snapshot = structuredClone(crossing);
  expect(shuffleDungeonRooms(crossing, true)).toMatchObject({
    ok: false,
    error: expect.stringContaining('crosses this room'),
  });
  expect(crossing).toEqual(snapshot);
});

test('a late failed room fit never commits a partially shuffled candidate or history entry', async () => {
  const session = new WorkbenchSession();
  const base = fixture();
  session.openSaved(base);
  const rooms = dungeonShuffleRooms(base);
  const first = roomCommands.applyRoomPurpose(base, rooms[0]!.id, 'General', true, true);
  if (!first.ok) throw Error(first.error);
  const spy = vi
    .spyOn(roomCommands, 'applyRoomPurpose')
    .mockReturnValueOnce(first)
    .mockReturnValueOnce({ ok: false, error: 'That arrangement cannot fit.' });
  expect(await session.shuffleRooms({ source: base, replaceCustomizations: true })).toMatchObject({
    ok: false,
    error: expect.stringContaining('No rooms were changed'),
  });
  expect(spy).toHaveBeenCalledTimes(2);
  expect(session.currentMap()).toBe(base);
  expect(session.shuffleHistory()).toEqual({ undo: 0, redo: 0, limit: 20 });
});

test('lock parsing rejects empty, duplicate, unknown, protected and unsupported lock metadata', () => {
  const base = fixture(),
    room = ordinary(base),
    map = lock(base, room.id),
    record = saved(map);
  for (const lockedRooms of [
    [],
    null,
    [999],
    [room.id, room.id],
    [base.layout.entrance.roomId],
    [String(room.id)],
    [room.id + 0.5],
  ]) {
    const bad = structuredClone(record);
    Object.assign(bad.map.objectEdits ?? {}, { lockedRooms });
    expect(parseSavedMap(bad)).toBeUndefined();
  }
  expect(parseSavedMap({ ...record, saveFormatVersion: '41.0.0' })).toBeUndefined();
  expect(
    parseSavedMap({ ...record, map: { ...map, objectEdits: { ...map.objectEdits, version: 4 } } }),
  ).toBeUndefined();
  expect(dungeonBase(map)).toEqual(base);
});

test('locks and selective Shuffle share one-step history, preserve drafts/pins and reject stale requests', async () => {
  const session = new WorkbenchSession();
  const base = fixture(),
    room = ordinary(base);
  session.openSaved(base);
  session.pinCurrent();
  session.updateDraft({ type: 'dungeon', changes: { seed: 'keep-pending' } });
  const draft = session.draft();
  expect(session.lockRoom({ source: base, roomId: room.id, locked: true }).ok).toBe(true);
  const locked = session.currentMap();
  expect(session.shuffleHistory().undo).toBe(1);
  expect(session.lockRoom({ source: base, roomId: room.id, locked: false }).ok).toBe(false);
  expect((await session.shuffleRooms({ source: base, replaceCustomizations: true })).ok).toBe(
    false,
  );
  session.selectCandidate('pinned');
  expect(session.lockRoom({ source: locked, roomId: room.id, locked: false }).ok).toBe(false);
  expect((await session.shuffleRooms({ source: locked, replaceCustomizations: false })).ok).toBe(
    true,
  );
  const shuffled = session.currentMap();
  expect(session.comparison().selected).toBe('current');
  expect(session.comparison().pinned).toBe(base);
  expect(session.shuffleHistory().undo).toBe(2);
  expect(session.draft()).toBe(draft);
  session.undoShuffle();
  expect(session.map()).toBe(locked);
  session.undoShuffle();
  expect(session.map()).toBe(base);
  session.redoShuffle();
  expect(session.map()).toBe(locked);
  session.redoShuffle();
  expect(session.map()).toBe(shuffled);
  session.openSaved(shuffled);
  expect(session.map()).toBe(shuffled);
  expect(session.shuffleHistory().undo).toBe(0);
  expect(session.pending()).toBe(false);
});

test('selective Shuffle rejects a source replaced while its command module loads', async () => {
  const session = new WorkbenchSession();
  const source = fixture();
  session.openSaved(source);
  const pending = session.shuffleRooms({ source, replaceCustomizations: true });
  const replacement = fixture({ seed: 'another-layout' });
  session.openSaved(replacement);
  expect((await pending).ok).toBe(false);
  expect(session.currentMap()).toBe(replacement);
  expect(session.shuffleHistory().undo).toBe(0);
});
