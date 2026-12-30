import type { MapDocument } from '../model';
import { withDoorStates } from '../dungeon-doors';
import { dungeonBase } from './document';
import type { DungeonDocument, ObjectEditsV5 } from './document';
import type { EditResult } from './commands';
import { roomHasCustomizations, roomProtection } from './room-purpose-state';

export interface RoomLockRequest {
  readonly source: MapDocument;
  readonly roomId: number;
  readonly locked: boolean;
}

export interface RoomShuffleRequest {
  readonly source: MapDocument;
  readonly replaceCustomizations: boolean;
}

/** Locks protect from Shuffle; explicit individual room/object edits remain available. */
export function setRoomLock(map: DungeonDocument, roomId: number, locked: boolean): EditResult {
  const room = map.layout.rooms.find((room) => room.id === roomId);
  if (!room || typeof locked !== 'boolean')
    return { ok: false, error: 'Choose a Dungeon room to lock or unlock.' };
  const existing = map.objectEdits?.lockedRooms ?? [];
  if (existing.includes(roomId) === locked) return { ok: true, document: map };
  const protection = roomProtection(map, room);
  if (locked && protection) return { ok: false, error: protection };
  const lockedRooms = (locked ? [...existing, roomId] : existing.filter((id) => id !== roomId))
    .slice()
    .sort((a, b) => a - b);
  const { lockedRooms: _locks, ...previous } = map.objectEdits ?? {};
  const edits: ObjectEditsV5 = {
    nextId: 1,
    moves: [],
    added: [],
    removed: [],
    groups: [],
    order: [],
    ...previous,
    version: 5,
    ...(lockedRooms.length ? { lockedRooms } : {}),
  };
  const hasEdits =
    lockedRooms.length ||
    edits.moves.length ||
    edits.added.length ||
    edits.removed.length ||
    edits.groups.length ||
    edits.order.length ||
    edits.roomPurposes?.length;
  return {
    ok: true,
    document: hasEdits
      ? { ...map, objectEdits: edits }
      : withDoorStates(dungeonBase(map), map.doorStates),
  };
}

export function dungeonShuffleRooms(map: DungeonDocument) {
  const locked = new Set(map.objectEdits?.lockedRooms);
  return map.layout.rooms.filter((room) => !locked.has(room.id) && !roomProtection(map, room));
}

export function roomShuffleNeedsConfirmation(map: DungeonDocument): boolean {
  return dungeonShuffleRooms(map).some((room) => roomHasCustomizations(map, room));
}
