import { expect, test } from 'vitest';
import { generateDungeon } from '../generate';
import type { Dungeon, DungeonSettings, Room } from '../model';
import { contains } from '../model';
import { applyRoomPurpose } from './room-purpose-command';
import { currentRoomPurpose, roomProtection, objectFitsRoom } from './room-purpose-state';
import { dungeonInstances } from './document';
import type { DungeonDocument, RoomPurposeChoice } from './document';
import { applyObjectCommand } from './commands';
import { dungeonCapability } from './catalog';
import { makeSavedMap, parseSavedMap, parseBundle, serializeBundle } from '../../save/save-format';

function fixture(settings: Partial<DungeonSettings> = {}): Dungeon {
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
function roomFor(map: DungeonDocument): Room {
  const room = map.layout.rooms.find(
    (room) =>
      !roomProtection(map, room) &&
      dungeonInstances(map).some(
        (item) => objectFitsRoom(room, item.prop) && dungeonCapability(item.prop.kind)?.editable,
      ),
  );
  if (!room) throw Error('Missing ordinary furnished room');
  return room;
}
function assign(map: DungeonDocument, room: Room, purpose: RoomPurposeChoice): DungeonDocument {
  const result = applyRoomPurpose(map, room.id, purpose, true);
  if (!result.ok) throw Error(result.error);
  return result.document;
}
function saved(map: DungeonDocument) {
  return makeSavedMap(
    map,
    'Room choice',
    'data:image/png;base64,AAAA',
    'room-choice',
    '2026-12-01T12:00:00Z',
  );
}

test('one-room purpose changes preserve the base, unrelated objects and exact saves', () => {
  const base = fixture(),
    room = roomFor(base),
    before = structuredClone(base);
  let map: DungeonDocument = base;
  const outside = dungeonInstances(base).filter((item) => !contains(room, item.prop));
  for (const purpose of ['Barracks', 'Storeroom', 'General'] as const) {
    map = assign(map, room, purpose);
    expect(currentRoomPurpose(map, room.id)).toBe(purpose);
    expect(map.layout).toBe(base.layout);
    expect(map.decoration).toBe(base.decoration);
    expect(map.surfaceSeed).toBe(base.surfaceSeed);
    expect(dungeonInstances(map).filter((item) => !contains(room, item.prop))).toEqual(outside);
    const record = saved(map);
    expect(parseSavedMap(record)?.map).toEqual(map);
    expect(parseBundle(serializeBundle([record]))).toEqual({
      ok: true,
      maps: [record],
      skipped: 0,
    });
  }
  expect(base).toEqual(before);
  expect(applyObjectCommand(map, { kind: 'reset' })).toEqual({ ok: true, document: base });
});

test('reroll changes only the selected room, can repeat, and survives saving', () => {
  const base = fixture({ roomTheme: 'Barracks' });
  const room = roomFor(base);
  const purpose = currentRoomPurpose(base, room.id);
  const outside = dungeonInstances(base).filter((item) => !contains(room, item.prop));
  const first = applyRoomPurpose(base, room.id, purpose, false, true);
  if (!first.ok) throw Error(first.error);
  expect(first.document).not.toEqual(base);
  expect(first.document.layout).toBe(base.layout);
  expect(first.document.decoration).toBe(base.decoration);
  expect(dungeonInstances(first.document).filter((item) => !contains(room, item.prop))).toEqual(
    outside,
  );
  expect(parseSavedMap(saved(first.document))?.map).toEqual(first.document);
  expect(applyRoomPurpose(base, room.id, purpose, false, true)).toEqual(first);
  expect(applyRoomPurpose(first.document, room.id, purpose, false, true)).toMatchObject({
    ok: false,
    error: expect.stringContaining('Confirm Replace'),
  });
  const second = applyRoomPurpose(first.document, room.id, purpose, true, true);
  if (!second.ok) throw Error(second.error);
  expect(second.document).not.toEqual(first.document);
  expect(dungeonInstances(second.document).filter((item) => !contains(room, item.prop))).toEqual(
    outside,
  );
  expect(parseSavedMap(saved(second.document))?.map).toEqual(second.document);
});

test('a repeated reroll retries a generated arrangement that overlaps existing objects', () => {
  const base = fixture({ seed: 'mosslit-sanctum', roomCount: 6 });
  const room = base.layout.rooms.find((item) => !roomProtection(base, item));
  if (!room) throw Error('Missing ordinary room');
  const first = applyRoomPurpose(base, room.id, 'General', false, true);
  if (!first.ok) throw Error(first.error);
  const second = applyRoomPurpose(first.document, room.id, 'General', true, true);
  if (!second.ok) throw Error(second.error);
  expect(second.document).not.toEqual(first.document);
  expect(second.document.layout).toBe(base.layout);
  expect(parseSavedMap(saved(second.document))?.map).toEqual(second.document);
});

test('room customizations require confirmation and outside edits remain untouched', () => {
  const base = fixture(),
    room = roomFor(base),
    items = dungeonInstances(base);
  const inside = items.find(
    (item) => objectFitsRoom(room, item.prop) && dungeonCapability(item.prop.kind)?.editable,
  );
  const outside = items.find(
    (item) => !contains(room, item.prop) && dungeonCapability(item.prop.kind)?.editable,
  );
  if (!inside || !outside) throw Error('Missing editable props');
  const first = applyObjectCommand(base, { kind: 'remove', id: inside.id });
  if (!first.ok) throw Error(first.error);
  const second = applyObjectCommand(first.document, { kind: 'remove', id: outside.id });
  if (!second.ok) throw Error(second.error);
  const map = second.document,
    snapshot = structuredClone(map),
    retained = dungeonInstances(map).filter((item) => !contains(room, item.prop));
  expect(applyRoomPurpose(map, room.id, 'Barracks')).toMatchObject({
    ok: false,
    error: expect.stringContaining('Confirm Replace'),
  });
  expect(map).toEqual(snapshot);
  const next = assign(map, room, 'Barracks');
  expect(next.objectEdits?.removed).toContain(outside.id);
  expect(dungeonInstances(next).filter((item) => !contains(room, item.prop))).toEqual(retained);
  expect(applyRoomPurpose(next, room.id, 'Storeroom')).toMatchObject({ ok: false });
  expect(parseSavedMap(saved(next))?.map).toEqual(next);
});

test('an override changes the chosen generated room without changing the map-wide theme', () => {
  const base = fixture({ roomTheme: 'Mixed rooms' }),
    room = roomFor(base);
  const purpose = currentRoomPurpose(base, room.id) === 'Barracks' ? 'Storeroom' : 'Barracks';
  const next = assign(base, room, purpose);
  expect(currentRoomPurpose(next, room.id)).toBe(purpose);
  expect(next.decoration.roomTheme).toBe('Mixed rooms');
  expect(next.decoration.roomPurposes).toEqual(base.decoration.roomPurposes);
  expect(parseSavedMap(saved(next))?.map).toEqual(next);
  expect(applyRoomPurpose(next, room.id, purpose, true)).toEqual({ ok: true, document: next });
});

test('entrance, objective and selected-addition rooms explain their protection', () => {
  const base = fixture({
    density: 'Cluttered',
    scene: 'Forgotten study',
    furniture: 'dining-table',
    landmark: 'weathered-statue',
    ritual: true,
  });
  const protectedRooms = base.layout.rooms.filter((room) => roomProtection(base, room));
  expect(protectedRooms.length).toBeGreaterThanOrEqual(6);
  for (const room of protectedRooms)
    expect(applyRoomPurpose(base, room.id, 'Barracks', true)).toEqual({
      ok: false,
      error: roomProtection(base, room),
    });
});

test('an impossible fit refuses atomically instead of deleting protected wall attachments', () => {
  const source = fixture(),
    room = roomFor(source);
  const props = source.decoration.props.filter((prop) => !contains(room, prop));
  for (let y = room.y; y < room.y + room.height; y++)
    for (let x = room.x; x < room.x + room.width; x++)
      props.push({ kind: 'vine', x, y, variation: 0.5, blocking: false });
  const base: Dungeon = { ...source, decoration: { ...source.decoration, props } },
    snapshot = structuredClone(base);
  expect(applyRoomPurpose(base, room.id, 'Barracks')).toMatchObject({
    ok: false,
    error: expect.stringContaining('cannot fit'),
  });
  expect(base).toEqual(snapshot);
});

test('unknown, duplicate and protected room assignments are rejected by save parsing', () => {
  const base = fixture(),
    room = roomFor(base),
    next = assign(base, room, 'Barracks'),
    record = saved(next);
  expect(parseSavedMap(record)).toBeDefined();
  const protectedRoom = base.layout.rooms.find((room) => roomProtection(base, room));
  if (!protectedRoom) throw Error('Missing protected room');
  for (const roomPurposes of [
    [],
    null,
    [{ roomId: 999, purpose: 'Barracks' }],
    [{ roomId: room.id, purpose: 'Future' }],
    [
      { roomId: room.id, purpose: 'Barracks' },
      { roomId: room.id, purpose: 'Storeroom' },
    ],
    [{ roomId: protectedRoom.id, purpose: 'Barracks' }],
    [{ roomId: room.id, purpose: 'Barracks', extra: true }],
  ]) {
    const bad = structuredClone(record);
    Object.assign(bad.map.objectEdits ?? {}, { roomPurposes });
    expect(parseSavedMap(bad)).toBeUndefined();
  }
  expect(applyRoomPurpose(base, -1, 'Barracks')).toMatchObject({ ok: false });
  expect(applyRoomPurpose(base, room.id, 'bad' as RoomPurposeChoice)).toMatchObject({ ok: false });
});

test('an object crossing the room boundary refuses replacement without changing either side', () => {
  const source = fixture(),
    room = roomFor(source);
  const map: DungeonDocument = {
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
  const snapshot = structuredClone(map);
  expect(applyRoomPurpose(map, room.id, 'Barracks', true)).toMatchObject({
    ok: false,
    error: expect.stringContaining('crosses this room'),
  });
  expect(map).toEqual(snapshot);
});
