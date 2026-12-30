import type { DungeonDocument } from './document';
import type { EditResult } from './commands';
import { applyRoomPurpose } from './room-purpose-command';
import { currentRoomPurpose } from './room-purpose-state';
import { dungeonShuffleRooms, roomShuffleNeedsConfirmation } from './room-locks';

/** Build the whole candidate locally. The session accepts it once, or accepts nothing. */
export function shuffleDungeonRooms(
  map: DungeonDocument,
  replaceCustomizations = false,
): EditResult {
  const rooms = dungeonShuffleRooms(map);
  if (!rooms.length)
    return { ok: false, error: 'No unlocked ordinary rooms remain. Unlock a room to shuffle.' };
  if (!replaceCustomizations && roomShuffleNeedsConfirmation(map))
    return {
      ok: false,
      error: 'Confirm replacement of unlocked rooms’ customizations before shuffling.',
    };
  let candidate = map;
  for (const room of rooms) {
    const result = applyRoomPurpose(
      candidate,
      room.id,
      currentRoomPurpose(map, room.id),
      true,
      true,
    );
    if (!result.ok)
      return { ok: false, error: `Room ${room.id + 1}: ${result.error} No rooms were changed.` };
    candidate = result.document;
  }
  return { ok: true, document: candidate };
}
