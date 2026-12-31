import type { RoomLockRequest } from '../../engine/object-editor/room-locks';
import { RoomPurposeEditor } from '../room-purpose-editor/room-purpose-editor';
import type { RoomPurposeRequest } from '../../engine/object-editor/room-purpose-command';
import { contains } from '../../engine/model';
import { NativeSelect } from '../../native-select';
import {
  withObjectRotation,
  objectRotation,
  initialOrientation,
} from '../../engine/object-editor/object-rotation';
import type { ObjectShortcut } from '../../keyboard-shortcuts/shortcuts';
import { towerStairFootprint } from '../../engine/tower-connection-geometry';
import { editableTowerStairs, towerStairBounds } from '../../engine/object-editor/tower-stairs';
import { towerStairStyle } from '../../engine/tower';
import { towerFloorAt, towerFloorTitle } from '../../engine/tower';
import { mapDimensions } from '../../engine/model';
import type { CourtyardCharacter, ForestCharacter, DecorationPreset } from '../../engine/model';
import { describeObjectLayer } from '../../rendering/dungeon-layer-description';
import { doorIsOpen, dungeonDoorAt, dungeonDoors } from '../../engine/dungeon-doors';
import type { DoorToggleRequest } from '../../engine/dungeon-doors';
import type { ExploreClick, ExplorePoint } from '../../preview/preview';
import {
  editorInstances,
  editorSelections,
  editorVisibleSelections,
  editorVisibleObjects,
  editorOverlaps,
  editorOrderStep,
  editorObjectLabel,
  editorPalette,
  resolveEditorMap,
} from '../../engine/object-editor/editor-view';
import type { EditorSelection } from '../../engine/object-editor/editor-view';
import {
  afterNextRender,
  ElementRef,
  inject,
  Injector,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { isBlockingProp } from '../../engine/model';
import type { EditableMapDocument, MapDocument, Point, PropKind } from '../../engine/model';
import { quarterTurn } from '../../engine/object-editor/group-rotation';
import {
  applyEditorCommand,
  proposeEditorCommand,
} from '../../engine/object-editor/editor-commands';
import type { EditorCommand } from '../../engine/object-editor/editor-commands';
import { MAX_AUTHORED_OBJECTS } from '../../engine/object-editor/object-command';
import type { ObjectCommand } from '../../engine/object-editor/commands';
import { areaContains, shapeContains } from '../../engine/feature-reservation';
import { authoredObjectArea } from '../../engine/object-editor/object-geometry';
import { Preview } from '../../preview/preview';
import type { EditPointer } from '../../preview/preview';
import { ObjectArtwork } from './object-artwork';
import { MAP_OBJECT_EDITOR_GUIDANCE, MAP_TYPE_LABELS } from '../presentation';

export interface ObjectEditRequest {
  readonly source: MapDocument;
  readonly command: EditorCommand;
}
interface Placement {
  readonly source: EditableMapDocument;
  readonly command: Extract<ObjectCommand, { readonly target: Point }>;
}

@Component({
  selector: 'forge-object-editor',
  imports: [Preview, ObjectArtwork, RoomPurposeEditor, NativeSelect],
  templateUrl: './object-editor.html',
  styleUrl: './object-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.focused]': 'focused() && !editing()',
    '(document:pointermove)': 'paletteMove($event)',
    '(document:pointerup)': 'paletteEnd($event)',
    '(document:pointercancel)': 'paletteCancel($event)',
    '(keydown.escape)': 'escape($event)',
  },
})
export class ObjectEditor {
  readonly map = input.required<EditableMapDocument>();
  protected readonly catalogLabel = computed(
    () => `${MAP_TYPE_LABELS[this.map().type]} object catalog`,
  );
  protected readonly editorGuidance = computed(() => MAP_OBJECT_EDITOR_GUIDANCE[this.map().type]);
  readonly grid = input(true);
  readonly showSecrets = input(false);
  readonly roomPurposeRequested = output<RoomPurposeRequest>();
  readonly roomLockRequested = output<RoomLockRequest>();
  protected readonly lockedRoomBounds = computed(() => {
    const map = this.roomMap();
    return (
      map?.layout.rooms.filter((room) => map.objectEdits?.lockedRooms?.includes(room.id)) ?? []
    );
  });
  protected readonly roomEditing = signal(false);
  protected readonly selectedRoomId = signal(-1);
  protected readonly roomMap = computed(() => {
    const map = this.map();
    return map.type === 'dungeon' ? map : undefined;
  });
  protected readonly selectedRoom = computed(() =>
    this.roomMap()?.layout.rooms.find((room) => room.id === this.selectedRoomId()),
  );
  protected editRooms(): void {
    if (this.disabled() || this.readOnly() || this.map().type !== 'dungeon') return;
    this.setEditing(false);
    this.roomEditing.set(true);
  }
  protected readonly dimensions = computed(() => mapDimensions(this.map()));
  protected readonly towerHiddenConnections = computed(() => {
    const map = this.map();
    return map.type === 'tower' && map.layout.portalFloor !== null && !this.showSecrets();
  });
  protected readonly towerFloors = computed(() => {
    const map = this.map();
    return map.type === 'tower'
      ? map.layout.floors
          .filter((f) => !f.secret || this.showSecrets())
          .map((f) => ({ ...f, title: towerFloorTitle(map, f) }))
      : [];
  });
  private readonly floorNumber = signal(1);
  protected readonly towerFloor = computed(
    () => this.towerFloors().find((f) => f.number === this.floorNumber()) ?? this.towerFloors()[0],
  );
  protected readonly floorBounds = computed(() => (this.active() ? this.towerFloor() : undefined));
  protected changeFloor(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement) || !this.active()) return;
    const number = Number(event.target.value);
    const floor = this.towerFloors().find((f) => f.number === number);
    if (!floor) return;
    this.cancel();
    this.selected.set('');
    this.layerId.set('');
    this.revealedBounds.set(undefined);
    this.floorNumber.set(floor.number);
  }
  protected focusFloor(): void {
    const floor = this.towerFloor();
    if (floor && !this.disabled()) {
      this.cancel();
      this.preview().focusArea(floor);
    }
  }
  readonly focused = input(false);
  readonly disabled = input(false);
  readonly readOnly = input(false);
  readonly changed = output<ObjectEditRequest>();
  readonly doorToggleRequested = output<DoorToggleRequest>();
  readonly editingChanged = output<boolean>();
  readonly history = input({ undo: 0, redo: 0, limit: 20 });
  readonly historyRequested = output<'undo' | 'redo'>();
  private readonly doorMap = computed(() => {
    const map = this.map();
    return map.type === 'dungeon' ? map : undefined;
  });
  protected readonly doors = computed(() => {
    const map = this.doorMap();
    return map ? dungeonDoors(map.layout) : [];
  });
  protected readonly openDoorCount = computed(() => this.doorMap()?.doorStates?.open.length ?? 0);
  protected readonly chosenDoorId = signal('');
  protected readonly chosenDoor = computed(
    () => this.doors().find((door) => door.id === this.chosenDoorId()) ?? this.doors()[0],
  );
  protected readonly chosenDoorOpen = computed(() => {
    const door = this.chosenDoor(),
      map = this.doorMap();
    return !!door && !!map && doorIsOpen(map, door.id);
  });
  private readonly hoveredDoor = signal<{ source: MapDocument; id: string } | undefined>(undefined);
  protected readonly doorTarget = computed(() => {
    const hover = this.hoveredDoor(),
      map = this.doorMap();
    if (
      !map ||
      this.editing() ||
      this.roomEditing() ||
      this.disabled() ||
      this.readOnly() ||
      !hover ||
      hover.source.type !== 'dungeon' ||
      hover.source.layout !== map.layout
    )
      return undefined;
    const door = this.doors().find((d) => d.id === hover.id)?.threshold;
    if (!door) return undefined;
    return {
      label: doorIsOpen(map, hover.id) ? 'Close door' : 'Open door',
      bounds:
        door.axis === 'horizontal'
          ? { x: door.x, y: door.y - 0.3, width: door.span, height: 0.6 }
          : { x: door.x - 0.3, y: door.y, width: 0.6, height: door.span },
    };
  });
  protected doorHover(event: ExplorePoint): void {
    const map = this.doorMap();
    const id =
      map &&
      !this.editing() &&
      !this.roomEditing() &&
      !this.disabled() &&
      !this.readOnly() &&
      event.source === map &&
      event.point
        ? dungeonDoorAt(map.layout, event.point, event.padding)
        : undefined;
    this.hoveredDoor.set(id ? { source: event.source, id } : undefined);
  }
  protected doorClick(event: ExploreClick): void {
    const map = this.doorMap();
    if (map && this.roomEditing() && !this.disabled() && !this.readOnly() && event.source === map) {
      const room = map.layout.rooms.find(
        (room) => contains(room, event.point) && contains(room, event.start),
      );
      if (room) this.selectedRoomId.set(room.id);
      return;
    }
    if (!map || this.editing() || this.disabled() || this.readOnly() || event.source !== map)
      return;
    const id = dungeonDoorAt(map.layout, event.point, event.padding);
    if (id && id === dungeonDoorAt(map.layout, event.start, event.padding))
      this.doorToggleRequested.emit({ source: map, id });
  }
  protected toggleChosenDoor(): void {
    const door = this.chosenDoor(),
      map = this.doorMap();
    if (
      map &&
      door &&
      !this.editing() &&
      !this.roomEditing() &&
      !this.disabled() &&
      !this.readOnly() &&
      !this.towerHiddenConnections()
    )
      this.doorToggleRequested.emit({ source: map, id: door.id });
  }
  protected isDoorOpen(id: string): boolean {
    const map = this.doorMap();
    return !!map && doorIsOpen(map, id);
  }
  protected readonly editing = signal(false);
  readonly isEditing = computed(
    () =>
      (this.editing() || this.roomEditing()) && !this.readOnly() && !this.towerHiddenConnections(),
  );
  protected readonly active = computed(
    () => this.editing() && !this.disabled() && !this.readOnly(),
  );
  protected readonly paletteOpen = signal(false);
  protected readonly brushMode = signal(false);
  protected readonly brushKind = signal<PropKind | undefined>(undefined);
  protected readonly query = signal('');
  protected readonly selected = signal('');
  protected readonly placement = signal<Placement | undefined>(undefined);
  protected readonly message = signal('');
  protected readonly allInstances = computed(() =>
    editorVisibleSelections(this.map(), this.showSecrets()),
  );
  protected readonly instances = computed(() => {
    const map = this.map();
    return this.allInstances().filter(
      (item) =>
        map.type !== 'tower' ||
        towerFloorAt(map, item.position)?.number === this.towerFloor()?.number,
    );
  });
  protected readonly selection = computed(() =>
    this.allInstances().find((item) => item.id === this.selected()),
  );
  protected readonly ordered = computed(() => editorVisibleObjects(this.map(), this.showSecrets()));
  protected readonly overlaps = computed(() => editorOverlaps(this.map(), this.showSecrets()));
  protected readonly layerId = signal('');
  protected readonly layerInfo = computed(() => {
    const overlap = this.overlaps().find((item) => item.id === this.layerId());
    if (!overlap) return undefined;
    const ids = [overlap.id, ...[...overlap.underneath].reverse()];
    return ids.flatMap((id) => {
      const item = this.ordered().find((item) => item.id === id);
      const unit = this.allInstances().find((unit) => unit.members.includes(id));
      return item && unit
        ? [
            {
              id,
              selectionId: unit.id,
              label: editorObjectLabel(this.map(), item.prop.kind),
              position: item.prop,
              area: authoredObjectArea(item.prop),
              group: unit.groupId ? unit.label : undefined,
            },
          ]
        : [];
    });
  });
  protected readonly layerBadges = computed(() =>
    this.overlaps().flatMap((overlap) => {
      const item = this.ordered().find((item) => item.id === overlap.id);
      const names = describeObjectLayer(this.ordered(), overlap.underneath, (kind) =>
        editorObjectLabel(this.map(), kind),
      );
      return item
        ? [
            {
              id: overlap.id,
              text: names.text,
              bounds: authoredObjectArea(item.prop),
              label: `${editorObjectLabel(this.map(), item.prop.kind)}: ${names.description} · column ${item.prop.x + 1}, row ${item.prop.y + 1}`,
            },
          ]
        : [];
    }),
  );
  protected readonly revealedBounds = signal<ReturnType<typeof authoredObjectArea> | undefined>(
    undefined,
  );
  protected inspectLayers(id: string): void {
    this.cancel();
    this.layerId.set(id);
    this.revealedBounds.set(undefined);
    afterNextRender(() => this.layerDetails()?.nativeElement.focus(), { injector: this.injector });
  }
  protected revealLayer(id: string): void {
    const item = this.layerInfo()?.find((item) => item.id === id);
    if (!item || this.disabled()) return;
    this.cancel();
    this.selected.set(item.selectionId);
    const map = this.map();
    if (map.type === 'tower') {
      const floor = towerFloorAt(map, item.position);
      if (floor) this.floorNumber.set(floor.number);
    }
    this.revealedBounds.set(item.area);
    this.message.set(`${item.label} selected. Its outline shows its position beneath the artwork.`);
  }
  protected canOrder(direction: 'forward' | 'backward'): boolean {
    const item = this.selection();
    if (!item || item.lock || this.placement()) return false;
    // Pass the explicit current order: defaults would otherwise sort surfaces again.
    const current = this.ordered().map((item) => item.id);
    const step = editorOrderStep(this.map(), item.id, direction);
    return step.some((id, i) => id !== current[i]);
  }
  protected order(direction: 'forward' | 'backward'): void {
    if (!this.active() || !this.canOrder(direction)) return;
    const id = this.selected();
    this.keepSelection = true;
    this.changed.emit({ source: this.map(), command: { kind: 'order', id, direction } });
    this.message.set(
      'Drawing order changed. Movement blocking is unchanged. Undo restores the previous order.',
    );
  }
  protected readonly dungeonPreset = computed<DecorationPreset | undefined>(() => {
    const map = this.map();
    return map.type === 'dungeon' ? map.decoration.preset : undefined;
  });
  protected readonly forestCharacter = computed<ForestCharacter | undefined>(() => {
    const map = this.map();
    return map.type === 'forest' ? map.decoration.character : undefined;
  });
  protected readonly courtyardCharacter = computed<CourtyardCharacter | undefined>(() => {
    const map = this.map();
    return map.type === 'courtyard' ? map.decoration.character : undefined;
  });
  protected readonly palette = computed(() =>
    editorPalette(this.map()).filter((item) =>
      `${item.label} ${item.category}`.toLowerCase().includes(this.query().trim().toLowerCase()),
    ),
  );
  protected readonly verdict = computed(() => {
    const placement = this.placement();
    return placement ? applyEditorCommand(placement.source, placement.command) : undefined;
  });
  protected readonly ghost = computed(() => {
    const placement = this.placement(),
      verdict = this.verdict();
    if (!placement) return undefined;
    const command = placement.command;
    if (command.kind === 'move' && placement.source.type === 'tower') {
      const stair = editableTowerStairs(placement.source).find((s) => s.id === command.id);
      if (stair) {
        const moved = { ...stair, x: command.target.x, y: command.target.y };
        return {
          props: [],
          staircase: { landing: moved, style: towerStairStyle(placement.source) },
          bounds: towerStairBounds(placement.source, moved),
          footprint: towerStairFootprint(moved, towerStairStyle(placement.source)),
          valid: !!verdict?.ok,
          reason: verdict && !verdict.ok ? verdict.error : undefined,
        };
      }
    }
    if (command.kind === 'move-group') {
      const proposal = proposeEditorCommand(placement.source, command);
      if (!proposal.ok) return undefined;
      const group = editorSelections(proposal.document).find((item) => item.groupId === command.id);
      if (!group) return undefined;
      const drawing = resolveEditorMap(proposal.document);
      const items =
        drawing.objectEdits === 'resolved' ? drawing.instances : editorInstances(proposal.document);
      return {
        props: items.filter((item) => group.members.includes(item.id)).map((item) => item.prop),
        bounds: group.area,
        drawing,
        groupId: group.groupId,
        placementAction: this.grab ? ('drop' as const) : ('place' as const),
        valid: !!verdict?.ok,
        reason: verdict && !verdict.ok ? verdict.error : undefined,
      };
    }
    const prop =
      command.kind === 'move'
        ? editorInstances(placement.source).find((p) => p.id === command.id)?.prop
        : {
            kind: command.propKind,
            x: 0,
            y: 0,
            variation: 0.5,
            blocking: isBlockingProp(command.propKind),
            ...initialOrientation(command.propKind, command.rotation ?? 0),
          };
    if (!prop) return undefined;
    const moved = withObjectRotation(
      { ...prop, x: command.target.x, y: command.target.y },
      command.rotation ?? objectRotation(prop),
    );
    return {
      props: [moved],
      bounds: authoredObjectArea(moved),
      placementAction:
        command.rotation !== undefined && !this.grab ? ('place' as const) : ('drop' as const),
      valid: !!verdict?.ok,
      reason: verdict && !verdict.ok ? verdict.error : undefined,
    };
  });
  protected readonly rotation = computed(() => {
    const command = this.placement()?.command;
    return command && 'rotation' in command
      ? (command.rotation ?? this.selection()?.rotation ?? 0)
      : (this.selection()?.rotation ?? 0);
  });
  protected rotate(direction: -1 | 1): void {
    const item = this.selection();
    const pending = this.placement();
    if (!this.active() || (pending?.command.kind !== 'add' && (!item?.rotatable || item.lock)))
      return;
    this.grab = undefined;
    this.placement.set({
      source: this.map(),
      command: {
        ...(pending?.command ?? this.moveCommand(item, item?.position ?? { x: 0, y: 0 })),
        target: this.target() ?? item?.position ?? { x: 0, y: 0 },
        rotation: quarterTurn(this.rotation() + direction),
      },
    });
    this.message.set(
      item?.groupId
        ? 'Rotation preview. Place object to apply; Escape cancels. Column and Row keep the top-left anchor.'
        : 'Rotation preview. Place object to apply; Escape cancels. The object keeps its anchor.',
    );
  }

  protected shortcut(action: ObjectShortcut): void {
    if (!this.active() || this.towerHiddenConnections()) return;
    if (action === 'rotate-left' || action === 'rotate-right') {
      this.rotate(action === 'rotate-left' ? -1 : 1);
    } else if (action === 'remove') {
      this.remove();
    } else if (action === 'undo' || action === 'redo') {
      if (this.history()[action] > 0) {
        this.cancel();
        this.historyRequested.emit(action);
      }
    } else {
      const items = this.instances().filter((item) => !item.lock);
      if (!items.length) return;
      const index = items.findIndex((item) => item.id === this.selected());
      const next =
        index < 0
          ? action === 'next'
            ? 0
            : items.length - 1
          : (index + (action === 'next' ? 1 : -1) + items.length) % items.length;
      const item = items[next];
      if (item) this.select(item.id);
    }
  }
  private manipulationHint(): string {
    const item = this.selection();
    const canRotate = item?.rotatable || this.placement()?.command.kind === 'add';
    return `Arrows: move${canRotate ? ' · Q/E: rotate' : ''} · Enter: place · Esc: cancel`;
  }
  protected readonly target = computed(
    () => this.placement()?.command.target ?? this.selection()?.position,
  );
  protected readonly hint = computed(() => {
    const verdict = this.verdict();
    const selection = this.selection();
    if (this.towerHiddenConnections())
      return 'Enable Show secrets to edit Tower objects with every connection visible.';
    if (!verdict && selection) return selection.lock ? selection.lock : this.manipulationHint();
    return verdict && !verdict.ok
      ? verdict.error
      : this.placement()
        ? this.manipulationHint()
        : this.map().type === 'courtyard'
          ? 'Use [ / ] on the map to select an editable object, or choose one from the list. Use any open ground; standing walls stay fixed.'
          : this.map().type === 'cavern'
            ? 'Use [ / ] on the map to select an editable object, or choose one from the list. Rock walls stay fixed; keep both entrances open and all remaining cave floor reachable.'
            : this.map().type === 'forest'
              ? 'Use [ / ] on the map to select an editable object, or choose one from the list. Trees stay fixed; solid objects need walkable ground and connected path entrances.'
              : this.map().type === 'tower'
                ? 'Choose a floor and edit its objects. Select furniture, additions or staircases. Walls, portals and floor headings stay fixed.'
                : 'Use [ / ] on the map to select an editable object, or choose one from the list. Walls, doors and architectural markers stay fixed.';
  });
  private readonly preview = viewChild.required(Preview);
  private readonly layerDetails = viewChild<ElementRef<HTMLElement>>('layerDetails');
  private readonly injector = inject(Injector);
  private grab: { x: number; y: number } | undefined;
  private palettePointer:
    { id: number; x: number; y: number; kind: PropKind; dragging: boolean } | undefined;
  private suppressClick = false;
  private brushStroke?: { source: EditableMapDocument; targets: Point[]; last?: Point };
  private keepSelection = false;
  private previousMap?: EditableMapDocument;
  private selectionMap?: EditableMapDocument;
  private previousSecrets = false;

  constructor() {
    effect(() => this.editingChanged.emit(this.isEditing()));
    effect(() => {
      const map = this.map();
      this.readOnly();
      const secrets = this.showSecrets();
      untracked(() => {
        if (this.previousSecrets !== secrets) {
          this.layerId.set('');
          this.message.set('');
          this.paletteOpen.set(false);
        }
        this.previousSecrets = secrets;
        if (this.previousMap?.layout !== map.layout) {
          this.layerId.set('');
          this.selectedRoomId.set(-1);
          this.roomEditing.set(false);
        }
        if (this.previousMap && this.previousMap.type !== map.type) {
          this.editing.set(false);
          this.paletteOpen.set(false);
          this.query.set('');
          this.brushKind.set(undefined);
        }
        if (this.towerHiddenConnections()) this.editing.set(false);
        if (!this.towerFloors().some((f) => f.number === this.floorNumber()))
          this.floorNumber.set(this.towerFloors()[0]?.number ?? 1);
        // A selection made while an earlier edit is settling still belongs to this layout.
        const selectedOnCurrentLayout =
          this.previousMap !== map &&
          this.selectionMap?.type === map.type &&
          this.selectionMap.layout === map.layout;
        this.previousMap = map;
        this.cancel();
        if (
          (!this.keepSelection && !selectedOnCurrentLayout) ||
          !this.allInstances().some((item) => item.id === this.selected())
        )
          this.selected.set('');
        this.keepSelection = false;
        this.revealedBounds.set(undefined);
      });
    });
    effect(() => {
      if (this.disabled()) untracked(() => this.cancel());
    });
  }

  protected setEditing(value: boolean): void {
    if (this.disabled() || this.readOnly() || (value && this.towerHiddenConnections())) return;
    this.cancel();
    this.roomEditing.set(false);
    this.editing.set(value);
    this.paletteOpen.set(false);
    this.message.set('');
  }
  protected select(id: string): void {
    this.cancel();
    this.brushKind.set(undefined);
    this.revealedBounds.set(undefined);
    this.selectionMap = this.map();
    this.selected.set(id);
    const item = this.selection();
    const map = this.map();
    if (item && map.type === 'tower') {
      const floor = towerFloorAt(map, item.position);
      if (floor) this.floorNumber.set(floor.number);
    }
    this.message.set(item ? `${item.label} selected.` : '');
  }
  protected choose(kind: PropKind): void {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    if (!this.active()) return;
    this.brushKind.set(this.brushMode() ? kind : undefined);
    this.arm(kind);
    this.paletteOpen.set(false);
    this.message.set(
      this.brushMode()
        ? 'Drag across map squares to paint. Release to place valid objects as one Undo step.'
        : 'Click or tap a floor square, or set column and row, then place the object.',
    );
  }
  protected toggleBrush(): void {
    if (!this.active()) return;
    this.cancel();
    this.brushMode.update((value) => !value);
    this.brushKind.set(undefined);
    this.message.set(
      this.brushMode() ? 'Choose an object from Add object to paint.' : 'Brush off.',
    );
  }
  private arm(kind: PropKind): void {
    this.selected.set('');
    const floor = this.towerFloor();
    this.placement.set({
      source: this.map(),
      command: {
        kind: 'add',
        propKind: kind,
        target: floor ? { x: floor.x + 7, y: floor.y + 6 } : { x: 1, y: 1 },
        ...(floor ? { floor: floor.number } : {}),
      },
    });
  }
  protected pointer(event: EditPointer): void {
    if (!this.active()) return;
    if (event.phase === 'cancel') {
      this.cancel();
      return;
    }
    if (this.brushMode() && this.brushKind()) {
      if (event.phase === 'start') {
        this.arm(this.brushKind()!);
        this.brushStroke = { source: this.map(), targets: [] };
        this.paintPoint(event.point);
      } else if (this.brushStroke) {
        this.paintPoint(event.point);
        if (event.phase === 'end') this.finishStroke();
      }
      return;
    }
    if (event.phase === 'start') {
      if (this.placement()?.command.kind === 'add') {
        this.setTarget(event.point);
        return;
      }
      const hit = [...this.ordered()].reverse().find(({ prop }) => {
        const b = authoredObjectArea(prop);
        return (
          event.point.x >= b.x &&
          event.point.x < b.x + b.width &&
          event.point.y >= b.y &&
          event.point.y < b.y + b.height
        );
      });
      const stair = this.allInstances().find(
        (item) =>
          item.architecture === 'stairs' &&
          item.footprint?.some((shape) => shapeContains(shape, event.point)),
      );
      const unit =
        stair ??
        (hit
          ? this.allInstances().find((item) => item.members.includes(hit.id))
          : this.allInstances().find(
              (item) => item.groupId && areaContains(item.area, event.point),
            ));
      if (!unit) {
        this.select('');
        return;
      }
      const pending = this.placement()?.command;
      const rotation =
        pending && pending.kind !== 'add' && pending.id === (unit.groupId ?? unit.id)
          ? pending.rotation
          : undefined;
      this.select(unit.id);
      if (unit.lock) return;
      this.grab = { x: event.point.x - unit.position.x, y: event.point.y - unit.position.y };
      this.placement.set({
        source: this.map(),
        command: {
          ...this.moveCommand(unit, unit.position),
          ...(rotation !== undefined ? { rotation } : {}),
        },
      });
    } else if (this.placement()) {
      this.setTarget(event.point);
      if (event.phase === 'end') this.commit();
    }
  }
  private paintPoint(point: Point): void {
    const stroke = this.brushStroke;
    if (!stroke) return;
    const next = { x: Math.floor(point.x), y: Math.floor(point.y) };
    const start = stroke.last ?? next;
    let x = start.x;
    let y = start.y;
    const dx = Math.abs(next.x - x);
    const dy = -Math.abs(next.y - y);
    const sx = x < next.x ? 1 : -1;
    const sy = y < next.y ? 1 : -1;
    let error = dx + dy;
    const bounds = mapDimensions(stroke.source);
    while (stroke.targets.length < MAX_AUTHORED_OBJECTS) {
      if (
        x >= 0 &&
        x < bounds.width &&
        y >= 0 &&
        y < bounds.height &&
        !stroke.targets.some((target) => target.x === x && target.y === y)
      )
        stroke.targets.push({ x, y });
      if (x === next.x && y === next.y) break;
      const step = 2 * error;
      if (step >= dy) {
        error += dy;
        x += sx;
      }
      if (step <= dx) {
        error += dx;
        y += sy;
      }
    }
    stroke.last = next;
    this.setTarget(point);
  }
  private finishStroke(): void {
    const stroke = this.brushStroke;
    const kind = this.brushKind();
    if (!stroke || !kind || stroke.source !== this.map()) {
      this.cancel();
      return;
    }
    const floor = this.towerFloor();
    const command: EditorCommand = {
      kind: 'paint',
      propKind: kind,
      targets: stroke.targets,
      ...(floor ? { floor: floor.number } : {}),
    };
    const result = applyEditorCommand(stroke.source, command);
    if (result.ok) {
      const count = editorInstances(result.document).length - editorInstances(stroke.source).length;
      this.changed.emit({ source: stroke.source, command });
      this.message.set(
        `Painted ${count} object${count === 1 ? '' : 's'}; skipped ${stroke.targets.length - count} square${stroke.targets.length - count === 1 ? '' : 's'}. Undo removes the stroke.`,
      );
    } else this.message.set(result.error);
    this.cancel();
  }
  private setTarget(point: Point): void {
    const placement = this.placement();
    if (!placement) return;
    const target = this.grab
      ? { x: Math.round(point.x - this.grab.x), y: Math.round(point.y - this.grab.y) }
      : { x: Math.floor(point.x), y: Math.floor(point.y) };
    this.placement.set({ ...placement, command: { ...placement.command, target } });
  }
  private moveCommand(item: EditorSelection | undefined, target: Point): Placement['command'] {
    return item?.groupId
      ? { kind: 'move-group', id: item.groupId, target: { x: target.x, y: target.y } }
      : { kind: 'move', id: item?.id ?? '', target: { x: target.x, y: target.y } };
  }
  protected nudge(delta: Point): void {
    if (!this.active()) return;
    const item = this.selection(),
      placement = this.placement();
    if (!placement && (!item || item.lock)) return;
    const target = this.target();
    if (!target) return;
    const command = placement?.command ?? this.moveCommand(item, target);
    this.placement.set({
      source: placement?.source ?? this.map(),
      command: { ...command, target: { x: target.x + delta.x, y: target.y + delta.y } },
    });
  }
  protected coordinate(axis: 'x' | 'y', event: Event): void {
    if (!(event.target instanceof HTMLInputElement) || !this.active()) return;
    const number = event.target.valueAsNumber,
      target = this.target() ?? { x: 0, y: 0 };
    const item = this.selection(),
      placement = this.placement();
    if (!placement && (!item || item.lock)) return;
    const command = placement?.command ?? this.moveCommand(item, target);
    this.placement.set({
      source: placement?.source ?? this.map(),
      command: { ...command, target: { x: target.x, y: target.y, [axis]: number - 1 } },
    });
  }
  protected commit(): void {
    const placement = this.placement();
    if (!placement || !this.active()) return;
    if (placement.source !== this.map()) {
      this.cancel();
      this.message.set('The map changed. Select the object again.');
      return;
    }
    const verdict = this.verdict();
    if (!verdict?.ok) {
      this.grab = undefined;
      this.message.set(verdict && !verdict.ok ? verdict.error : 'Choose a position.');
      return;
    }
    if (verdict.document === placement.source) {
      this.cancel();
      this.message.set('Selection unchanged. Drag it or choose a new position.');
      return;
    }
    this.changed.emit({ source: placement.source, command: placement.command });
    this.cancel();
    this.message.set(
      'Object placed. Undo restores the previous arrangement. Save to keep it after refresh.',
    );
  }
  protected remove(): void {
    const item = this.selection();
    if (!this.active() || !item || !item.removable || item.lock) return;
    this.changed.emit({ source: this.map(), command: { kind: 'remove', id: item.id } });
    this.cancel();
    this.selected.set('');
    this.message.set('Object removed. Undo restores it.');
  }
  protected reset(): void {
    if (!this.active() || !this.map().objectEdits) return;
    this.changed.emit({ source: this.map(), command: { kind: 'reset' } });
    this.cancel();
    this.message.set('Original generated objects restored. This action can be undone.');
  }
  protected cancel(): void {
    this.placement.set(undefined);
    this.brushStroke = undefined;
    this.grab = undefined;
    this.palettePointer = undefined;
  }
  protected escape(event: Event): void {
    if (!this.editing()) return;
    event.preventDefault();
    event.stopPropagation();
    this.cancel();
    this.brushKind.set(undefined);
    this.paletteOpen.set(false);
    this.message.set('Placement canceled. Accepted objects are unchanged.');
  }
  protected paletteStart(kind: PropKind, event: PointerEvent): void {
    if (!this.active() || event.button !== 0) return;
    this.suppressClick = false;
    this.palettePointer = {
      id: event.pointerId,
      kind,
      x: event.clientX,
      y: event.clientY,
      dragging: false,
    };
    if (event.currentTarget instanceof HTMLElement)
      event.currentTarget.setPointerCapture(event.pointerId);
  }
  protected paletteMove(event: PointerEvent): void {
    const pointer = this.palettePointer;
    if (!pointer || pointer.id !== event.pointerId || !this.active()) return;
    if (!pointer.dragging && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 5)
      return;
    if (!pointer.dragging) {
      this.arm(pointer.kind);
      pointer.dragging = true;
    }
    const point = this.preview().clientMapPoint(event.clientX, event.clientY);
    if (point) this.setTarget(point);
  }
  protected paletteEnd(event: PointerEvent): void {
    const pointer = this.palettePointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    this.palettePointer = undefined;
    if (!pointer.dragging) return;
    this.suppressClick = true;
    const point = this.preview().clientMapPoint(event.clientX, event.clientY);
    if (point) {
      this.setTarget(point);
      this.commit();
    } else this.cancel();
  }
  protected paletteCancel(event: PointerEvent): void {
    if (this.palettePointer?.id === event.pointerId) {
      this.cancel();
      this.suppressClick = true;
    }
  }
}
