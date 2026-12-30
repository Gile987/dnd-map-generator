import { decorate } from '../decoration';
import { furnishRooms } from '../dungeon-room-purpose';
import { areasOverlap } from '../feature-reservation';
import { propCells } from '../prop-footprint';
import { contains, DENSITY_BUDGETS } from '../model';
import { dungeonCapability } from './catalog';
import { authoredObjectArea } from './object-geometry';
import { dungeonBase, dungeonInstances, ROOM_PURPOSE_CHOICES } from './document';
import type { DungeonDocument, RoomPurposeChoice, ObjectEditsV5 } from './document';
import type { MapDocument, Prop } from '../model';
import {
  roomProtection,
  roomHasCustomizations,
  currentRoomPurpose,
  objectFitsRoom,
} from './room-purpose-state';
import { authoredPlacementError, MAX_AUTHORED_OBJECTS } from './commands';
import type { EditResult } from './commands';
import { isDungeonSurface } from './dungeon-occupancy';

export interface RoomPurposeRequest {
  readonly source: MapDocument;
  readonly roomId: number;
  readonly purpose: RoomPurposeChoice;
  readonly replaceCustomizations: boolean;
  readonly reroll?: boolean;
}

/** One atomic customization; base indices and unrelated edits retain their identities. */
export function applyRoomPurpose(
  map: DungeonDocument,
  roomId: number,
  purpose: RoomPurposeChoice,
  replaceCustomizations = false,
  reroll = false,
  attempt = 0,
): EditResult {
  const room = map.layout.rooms.find((room) => room.id === roomId);
  if (!room || !ROOM_PURPOSE_CHOICES.includes(purpose))
    return { ok: false, error: 'Choose a room and a supported purpose.' };
  const protection = roomProtection(map, room);
  if (protection) return { ok: false, error: protection };
  if (currentRoomPurpose(map, roomId) === purpose && !reroll) return { ok: true, document: map };
  if (roomHasCustomizations(map, room) && replaceCustomizations !== true)
    return {
      ok: false,
      error: 'Confirm Replace this room’s object customizations before applying its purpose.',
    };
  const base = dungeonBase(map),
    items = dungeonInstances(map);
  const rerollSeed = reroll
    ? `${base.seed}:room-reroll:${roomId}:${map.objectEdits?.nextId ?? 1}:${attempt}`
    : base.seed;
  const touching = items.filter((item) => areasOverlap(room, authoredObjectArea(item.prop)));
  if (touching.some((item) => !objectFitsRoom(room, item.prop)))
    return {
      ok: false,
      error: 'An object crosses this room’s boundary. Move it fully into or out of the room first.',
    };
  const affected = new Set(
    touching.filter((item) => dungeonCapability(item.prop.kind)?.editable).map((item) => item.id),
  );
  const retained = items.filter((item) => !affected.has(item.id));
  let props: readonly Prop[];
  if (purpose === 'General') {
    const general = decorate(
      base.layout,
      rerollSeed,
      base.decoration.density,
      base.decoration.preset,
      base.decoration.revision,
    );
    props = general.props.filter(
      (prop) => objectFitsRoom(room, prop) && dungeonCapability(prop.kind)?.editable,
    );
  } else {
    const sourceProps = retained.map((item) => item.prop),
      sourceSet = new Set(sourceProps);
    const furnished = furnishRooms(
      base.layout,
      rerollSeed,
      { ...base.decoration, props: sourceProps },
      purpose === 'Barracks' ? 'Barracks' : 'Storerooms',
      roomId,
    );
    if (!furnished.roomPurposes?.some((entry) => entry.roomId === roomId))
      return { ok: false, error: 'That purpose cannot fit in this room. Your map is unchanged.' };
    props = furnished.props.filter((prop) => !sourceSet.has(prop));
  }
  if (props.some((prop) => !objectFitsRoom(room, prop)))
    return { ok: false, error: 'That arrangement cannot fit entirely inside this room.' };
  if (reroll) {
    const current = touching
      .filter((item) => affected.has(item.id))
      .map((item) => ({ ...item.prop, variation: 0.5 }));
    const proposed = props.map((prop) => ({ ...prop, variation: 0.5 }));
    if (JSON.stringify(current) === JSON.stringify(proposed))
      return attempt < 7
        ? applyRoomPurpose(map, roomId, purpose, replaceCustomizations, true, attempt + 1)
        : { ok: false, error: 'No different arrangement fits this room. Your map is unchanged.' };
  }
  const previous = map.objectEdits,
    nextId = previous?.nextId ?? 1;
  const added = [
    ...(previous?.added ?? []).filter((item) => !affected.has(item.id)),
    ...props.map((prop, index) => ({
      id: `added-${nextId + index}`,
      prop: { ...prop, variation: 0.5 },
    })),
  ];
  const nextSequence = nextId + (reroll ? Math.max(1, props.length) : props.length);
  if (added.length > MAX_AUTHORED_OBJECTS || nextSequence >= Number.MAX_SAFE_INTEGER)
    return {
      ok: false,
      error: 'The custom object limit has been reached. Remove an object first.',
    };
  const entries = [
    ...(previous?.roomPurposes ?? []).filter((entry) => entry.roomId !== roomId),
    { roomId, purpose },
  ].sort((a, b) => a.roomId - b.roomId);
  const existingOrder =
    previous?.version === 5 ? previous.order.filter((id) => !affected.has(id)) : [];
  const inserted = added.filter((item) => !retained.some((other) => other.id === item.id));
  const edits: ObjectEditsV5 = {
    version: 5,
    nextId: nextSequence,
    moves: (previous?.moves ?? []).filter((move) => !affected.has(move.id)),
    removed: [
      ...new Set([
        ...(previous?.removed ?? []),
        ...[...affected].filter((id) => id.startsWith('base-')),
      ]),
    ].sort(),
    added,
    groups: previous?.groups ?? [],
    roomPurposes: entries,
    ...(previous?.lockedRooms ? { lockedRooms: previous.lockedRooms } : {}),
    order: existingOrder.length
      ? [
          ...inserted.filter((item) => isDungeonSurface(item.prop.kind)).map((item) => item.id),
          ...existingOrder,
          ...inserted.filter((item) => !isDungeonSurface(item.prop.kind)).map((item) => item.id),
        ]
      : [],
  };
  const candidate: DungeonDocument = { ...map, objectEdits: edits };
  const tryAnotherReroll = (): EditResult | undefined =>
    reroll && attempt < 7
      ? applyRoomPurpose(map, roomId, purpose, replaceCustomizations, true, attempt + 1)
      : undefined;
  const blocked = dungeonInstances(candidate)
    .filter(
      (item) => item.prop.blocking && propCells(item.prop).some((cell) => contains(room, cell)),
    )
    .flatMap((item) => propCells(item.prop));
  if (
    blocked.length > Math.floor(room.width * room.height * DENSITY_BUDGETS[base.decoration.density])
  )
    return (
      tryAnotherReroll() ?? {
        ok: false,
        error: 'That purpose exceeds this room’s blocking budget. Your map is unchanged.',
      }
    );
  const error = authoredPlacementError(candidate);
  return error
    ? (tryAnotherReroll() ?? { ok: false, error: `${error} Your map is unchanged.` })
    : { ok: true, document: candidate };
}
