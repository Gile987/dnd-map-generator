import type { Room, Prop } from '../model';
import { areasOverlap, areaContains } from '../feature-reservation';
import { authoredObjectArea } from './object-geometry';
import { dungeonBase, dungeonInstances } from './document';
import type { DungeonDocument, RoomPurposeChoice } from './document';
import { fixedRoomRole } from './dungeon-groups';
import { currentDungeonGroups } from './dungeon-authoring-rules';

export function currentRoomPurpose(map: DungeonDocument, roomId: number): RoomPurposeChoice {
  return (
    map.objectEdits?.roomPurposes?.find((entry) => entry.roomId === roomId)?.purpose ??
    map.decoration.roomPurposes?.find((entry) => entry.roomId === roomId)?.purpose ??
    'General'
  );
}

export function roomProtection(
  map: DungeonDocument,
  room: Room,
  baseOnly = false,
): string | undefined {
  const base = dungeonBase(map),
    role = fixedRoomRole(base, room);
  if (role === 'Entrance') return 'The entrance room keeps its architectural role.';
  if (role === 'Objective') return 'The objective room keeps its architectural role.';
  const addition =
    role ??
    (baseOnly
      ? undefined
      : currentDungeonGroups(base, map).find((group) => areasOverlap(room, group.area)));
  return addition
    ? `${addition.label} occupies this room. Its complete arrangement is protected.`
    : undefined;
}

/** A room command may replace customizations here, never a visible object in another room. */
export function roomHasCustomizations(map: DungeonDocument, room: Room): boolean {
  const edits = map.objectEdits;
  if (!edits) return false;
  const items = dungeonInstances(map),
    inside = new Set(
      items
        .filter((item) => areasOverlap(room, authoredObjectArea(item.prop)))
        .map((item) => item.id),
    );
  return (
    !!edits.roomPurposes?.some((entry) => entry.roomId === room.id) ||
    edits.added.some((item) => inside.has(item.id)) ||
    edits.moves.some((move) => inside.has(move.id)) ||
    edits.removed.some((id) => {
      const source = map.decoration.props[Number(id.slice(5))];
      return source && areasOverlap(room, authoredObjectArea(source));
    }) ||
    (edits.version === 5 && edits.order.length > 0 && inside.size > 0)
  );
}

export function objectFitsRoom(room: Room, prop: Prop): boolean {
  const area = authoredObjectArea(prop);
  return (
    areaContains(room, area) &&
    area.x + area.width <= room.x + room.width &&
    area.y + area.height <= room.y + room.height
  );
}
