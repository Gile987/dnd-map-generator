import {
  dungeonShuffleRooms,
  roomShuffleNeedsConfirmation,
} from '../../engine/object-editor/room-locks';
import type { RoomLockRequest, RoomShuffleRequest } from '../../engine/object-editor/room-locks';
import type { RoomPurposeRequest } from '../../engine/object-editor/room-purpose-command';
import { isEditableMap } from '../../engine/object-editor/editor-view';
import type { DoorToggleRequest } from '../../engine/dungeon-doors';
import { ObjectEditor } from '../object-editor/object-editor';
import type { ObjectEditRequest } from '../object-editor/object-editor';
import { towerStairStyle } from '../../engine/tower';
import {
  MAP_DISPLAY_TITLES,
  MAP_STAT_LABELS,
  MAP_TYPE_ICONS,
  TOWER_STAIR_LABELS,
} from '../presentation';
import { assertNever, mapDimensions } from '../../engine/model';
import { LANDMARK_CATALOG } from '../../engine/landmark-catalog';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { MapDocument } from '../../engine/model';
import { Icon } from '../../icon';
import { Preview } from '../../preview/preview';
import type { Candidate } from '../workbench-session';

@Component({
  selector: 'section[forge-map-panel]',
  imports: [Icon, Preview, ObjectEditor],
  templateUrl: './map-panel.html',
  styleUrl: './map-panel.scss',
  host: {
    class: 'map-panel',
    'aria-labelledby': 'map-title',
    '[class.focused]': 'focused()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapPanel {
  protected readonly editorMode = signal(false);
  protected readonly pinHovered = signal(false);
  protected readonly pinFocused = signal(false);
  protected readonly pinHintDismissed = signal(false);
  protected readonly pinHintVisible = computed(
    () => (this.pinHovered() || this.pinFocused()) && !this.pinHintDismissed(),
  );
  protected dismissPinHint(event: Event): void {
    if (!this.pinHintVisible()) return;
    event.preventDefault();
    event.stopPropagation();
    this.pinHintDismissed.set(true);
  }

  // The parent reads this from a host binding before required inputs are bound.
  // Check the default mode first; map() is safe once editing can be enabled.
  readonly objectEditing = computed(
    () => this.editorMode() && isEditableMap(this.map()) && this.candidate() === 'current',
  );
  readonly shuffleBlocked = input(false);
  readonly currentMap = input.required<MapDocument>();
  readonly shuffleRequested = output<RoomShuffleRequest>();
  readonly roomLockRequested = output<RoomLockRequest>();
  protected readonly selectiveShuffle = computed(
    () => this.currentMap().type === 'dungeon' && !!this.currentMap().objectEdits,
  );
  protected readonly shuffleRooms = computed(() => {
    const map = this.currentMap();
    return map.type === 'dungeon' && map.objectEdits ? dungeonShuffleRooms(map) : undefined;
  });
  protected readonly shuffleUnavailable = computed(
    () => this.shuffleBlocked() || this.shuffleRooms()?.length === 0,
  );
  protected readonly lockedRoomCount = computed(() => {
    const map = this.currentMap();
    return map.type === 'dungeon' ? (map.objectEdits?.lockedRooms?.length ?? 0) : 0;
  });
  private readonly shuffleDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('shuffleDialog');
  protected readonly shuffleSnapshot = signal<MapDocument | null>(null);
  protected requestShuffle(): void {
    if (this.disabled() || this.shuffleUnavailable()) return;
    const source = this.currentMap();
    if (source.type === 'dungeon' && source.objectEdits && roomShuffleNeedsConfirmation(source)) {
      this.shuffleSnapshot.set(source);
      this.shuffleDialog().nativeElement.showModal();
    } else this.shuffleRequested.emit({ source, replaceCustomizations: false });
  }
  protected closeShuffle(): void {
    this.shuffleDialog().nativeElement.close();
  }
  protected shuffleClosed(): void {
    if (!this.shuffleDialog().nativeElement.open) this.shuffleSnapshot.set(null);
  }
  protected confirmShuffle(): void {
    const source = this.shuffleSnapshot();
    if (!source || this.disabled()) return;
    this.closeShuffle();
    this.shuffleRequested.emit({ source, replaceCustomizations: true });
  }
  readonly history = input({ undo: 0, redo: 0, limit: 20 });
  readonly historyRequested = output<'undo' | 'redo'>();
  readonly roomPurposeRequested = output<RoomPurposeRequest>();
  readonly objectEditRequested = output<ObjectEditRequest>();
  readonly doorToggleRequested = output<DoorToggleRequest>();
  protected readonly editable = computed(() => {
    const map = this.map();
    return isEditableMap(map) ? map : undefined;
  });
  readonly map = input.required<MapDocument>();
  protected readonly mapIcon = computed(() => MAP_TYPE_ICONS[this.map().type]);
  protected readonly mapStatLabel = computed(() => MAP_STAT_LABELS[this.map().type]);
  readonly grid = input(true);
  readonly showSecrets = input(false);
  readonly secretsChanged = output<boolean>();
  protected readonly dimensions = computed(() => mapDimensions(this.map()));
  protected readonly tower = computed(() => {
    const map = this.map();
    return map.type === 'tower' ? map : null;
  });
  protected readonly stairLabel = computed(() => {
    const map = this.tower();
    return map ? TOWER_STAIR_LABELS[towerStairStyle(map)] : '';
  });
  protected readonly towerConnections = computed(
    () =>
      this.tower()?.layout.connections.filter((c) => c.kind !== 'portal' || this.showSecrets()) ??
      [],
  );
  readonly disabled = input(false);
  readonly focused = input(false);
  readonly hasPin = input(false);
  readonly candidate = input<Candidate>('current');
  readonly pinRequested = output<void>();
  readonly candidateChanged = output<Candidate>();
  readonly clearPinRequested = output<void>();
  private readonly pinButton = viewChild.required<ElementRef<HTMLButtonElement>>('pinButton');
  private readonly mapTitle = viewChild.required<ElementRef<HTMLHeadingElement>>('mapTitle');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly gridChanged = output<boolean>();
  readonly focusChanged = output<boolean>();
  private readonly focusButton = viewChild.required<ElementRef<HTMLButtonElement>>('focusButton');

  focusMap(): void {
    const title = this.mapTitle().nativeElement;
    title.focus({ preventScroll: true });
    if (window.matchMedia('(max-width: 800px)').matches)
      this.host.nativeElement.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  protected changeSecrets(event: Event): void {
    if (!this.disabled() && event.target instanceof HTMLInputElement)
      this.secretsChanged.emit(event.target.checked);
  }

  focusViewControl(): void {
    this.focusButton().nativeElement.focus({ preventScroll: true });
  }

  focusPinControl(): void {
    this.pinButton().nativeElement.focus({ preventScroll: true });
  }

  protected readonly mapTypeLabel = computed(() => MAP_DISPLAY_TITLES[this.map().type]);
  protected readonly mapSummary = computed(() => {
    const map = this.map();
    if (map.type === 'tower')
      return {
        seed: map.seed,
        rooms: `${map.layout.floors.length} floors`,
        details: `${map.objectEdits ? 'Customized · ' : ''}Ruined wizard’s tower · ${TOWER_STAIR_LABELS[towerStairStyle(map)]}${map.decoration.laboratoryFloor !== undefined ? ' · Laboratory on floor ' + map.decoration.laboratoryFloor : ''}${map.decoration.observatoryFloor !== undefined ? ' · Observatory on floor ' + map.decoration.observatoryFloor : ''} · ${map.decoration.density} r${map.decoration.revision}`,
        type: 'WIZARD’S TOWER',
      };
    if (map.type === 'courtyard')
      return {
        seed: map.seed,
        rooms: '4 open approaches',
        details: `${map.objectEdits ? 'Customized · ' : ''}${map.decoration.character} ruin${map.decoration.fountain ? ' · Dry fountain' : ''}${map.decoration.wagon ? ' · Collapsed wagon' : ''}${map.decoration.well ? ' · Stone well' : ''}${map.decoration.market ? ' · Ruined market' : ''} · ${map.decoration.density} r${map.decoration.revision}`,
        type: 'RUINED COURTYARD',
      };
    if (map.type === 'dungeon') {
      return {
        seed: map.seed,
        rooms: `${map.layout.rooms.length} connected`,
        details: `${map.objectEdits ? 'Customized · ' : ''}${map.decoration.preset}${map.decoration.roomTheme ? ' · ' + map.decoration.roomTheme : ''}${map.decoration.ritual ? ' · Ritual site' : ''}${map.decoration.furniture === 'dining-table' ? ' · Dining table' : ''}${map.decoration.landmark && map.decoration.landmark !== 'None' ? ' · ' + LANDMARK_CATALOG[map.decoration.landmark].label : ''}${map.decoration.scene === 'Forgotten study' ? ' · Forgotten study' : ''} · ${map.decoration.density} r${map.decoration.revision}`,
        type: 'STONE DUNGEON',
      };
    }
    if (map.type === 'cavern')
      return {
        seed: map.seed,
        rooms: 'Connected chambers',
        details: `${map.objectEdits ? 'Customized · ' : ''}${map.decoration.character} cavern${map.decoration.crystalGrotto ? ' · Crystal grotto' : ''}${map.decoration.shallowPool ? ' · Shallow pool' : ''}${map.decoration.deepPool ? ' · Deep pool' : ''} · ${map.decoration.density} r${map.decoration.revision}`,
        type: 'ECHOING CAVERN',
      };
    if (map.type === 'forest')
      return {
        seed: map.seed,
        rooms: map.decoration.scene === 'Abandoned camp' ? 'Abandoned camp' : 'Open clearing',
        details: `${map.objectEdits ? 'Customized · ' : ''}${map.decoration.character}${map.decoration.fallenTree ? ' · Fallen ancient tree' : ''}${map.decoration.landmark && map.decoration.landmark !== 'None' ? ' · ' + LANDMARK_CATALOG[map.decoration.landmark].label : ''} · ${map.decoration.density} r${map.decoration.revision}`,
        type: 'FOREST CLEARING',
      };
    return assertNever(map);
  });
}
