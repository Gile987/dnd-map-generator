import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { NativeSelect } from '../../native-select';
import type { RoomLockRequest } from '../../engine/object-editor/room-locks';
import { ROOM_PURPOSE_CHOICES } from '../../engine/object-editor/document';
import type { DungeonDocument, RoomPurposeChoice } from '../../engine/object-editor/document';
import {
  currentRoomPurpose,
  roomProtection,
  roomHasCustomizations,
} from '../../engine/object-editor/room-purpose-state';
import { applyRoomPurpose } from '../../engine/object-editor/room-purpose-command';
import type { RoomPurposeRequest } from '../../engine/object-editor/room-purpose-command';

interface RoomDraft {
  readonly source: DungeonDocument;
  readonly roomId: number;
  readonly purpose: RoomPurposeChoice;
  readonly replaceCustomizations: boolean;
}
@Component({
  selector: 'forge-room-purpose-editor',
  imports: [NativeSelect],
  templateUrl: './room-purpose-editor.html',
  styleUrl: './room-purpose-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomPurposeEditor {
  readonly map = input.required<DungeonDocument>();
  readonly selectedRoomId = input(-1);
  readonly disabled = input(false);
  readonly selectedRoomChanged = output<number>();
  readonly requested = output<RoomPurposeRequest>();
  readonly lockRequested = output<RoomLockRequest>();
  protected readonly locked = computed(
    () => this.map().objectEdits?.lockedRooms?.includes(this.selectedRoomId()) ?? false,
  );
  protected toggleLock(): void {
    if (this.disabled() || !this.selected() || (!this.locked() && this.protection())) return;
    this.lockRequested.emit({
      source: this.map(),
      roomId: this.selectedRoomId(),
      locked: !this.locked(),
    });
  }
  protected readonly purposes = ROOM_PURPOSE_CHOICES;
  protected readonly rooms = computed(() =>
    this.map().layout.rooms.map((room) => ({
      ...room,
      purpose: currentRoomPurpose(this.map(), room.id),
      locked: this.map().objectEdits?.lockedRooms?.includes(room.id) ?? false,
      protected: !!roomProtection(this.map(), room),
    })),
  );
  protected readonly selected = computed(() =>
    this.map().layout.rooms.find((room) => room.id === this.selectedRoomId()),
  );
  protected readonly protection = computed(() => {
    const room = this.selected();
    return room ? roomProtection(this.map(), room) : undefined;
  });
  protected readonly customized = computed(() => {
    const room = this.selected();
    return !!room && roomHasCustomizations(this.map(), room);
  });
  private readonly pending = signal<RoomDraft | undefined>(undefined);
  protected readonly draft = computed<RoomDraft>(() => {
    const pending = this.pending(),
      source = this.map(),
      roomId = this.selectedRoomId();
    return pending?.source === source && pending.roomId === roomId
      ? pending
      : {
          source,
          roomId,
          purpose: currentRoomPurpose(source, roomId),
          replaceCustomizations: false,
        };
  });
  protected readonly changed = computed(
    () => this.draft().purpose !== currentRoomPurpose(this.map(), this.selectedRoomId()),
  );
  protected readonly problem = computed(() => {
    if (
      !this.selected() ||
      this.protection() ||
      !this.changed() ||
      (this.customized() && !this.draft().replaceCustomizations)
    )
      return '';
    const draft = this.draft(),
      result = applyRoomPurpose(
        draft.source,
        draft.roomId,
        draft.purpose,
        draft.replaceCustomizations,
      );
    return result.ok ? '' : result.error;
  });
  protected selectRoom(event: Event): void {
    if (this.disabled()) return;
    const id = Number((event.target as HTMLSelectElement).value);
    this.selectedRoomChanged.emit(this.rooms().some((room) => room.id === id) ? id : -1);
  }
  protected selectPurpose(event: Event): void {
    if (this.disabled()) return;
    const purpose = ROOM_PURPOSE_CHOICES.find(
      (purpose) => purpose === (event.target as HTMLSelectElement).value,
    );
    if (purpose) this.pending.set({ ...this.draft(), purpose });
  }
  protected confirm(event: Event): void {
    if (!this.disabled())
      this.pending.set({
        ...this.draft(),
        replaceCustomizations: (event.target as HTMLInputElement).checked,
      });
  }
  protected apply(): void {
    if (
      this.disabled() ||
      !this.selected() ||
      this.protection() ||
      !this.changed() ||
      this.problem() ||
      (this.customized() && !this.draft().replaceCustomizations)
    )
      return;
    this.requested.emit(this.draft());
  }
  protected reroll(): void {
    if (
      this.disabled() ||
      !this.selected() ||
      this.protection() ||
      this.changed() ||
      (this.customized() && !this.draft().replaceCustomizations)
    )
      return;
    this.requested.emit({ ...this.draft(), reroll: true });
  }
}
