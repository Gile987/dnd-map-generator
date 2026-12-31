import { isEditableMap } from '../../engine/object-editor/editor-view';
import { TOWER_STAIR_STYLES } from '../../engine/tower';
import { LANDMARK_CATALOG, landmarkIdsFor } from '../../engine/landmark-catalog';
import { NativeSelect } from '../../native-select';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import {
  ALL_DENSITIES,
  ALL_MAP_TYPES,
  ALL_ROOM_THEMES,
  ROOM_MAX,
  ROOM_MIN,
} from '../../engine/model';
import type { MapDocument, MapType } from '../../engine/model';
import { Icon } from '../../icon';
import {
  DENSITY_DESCRIPTIONS,
  MAP_TYPE_LABELS,
  MAP_TYPE_ICONS,
  MAP_HEADINGS,
  TOWER_STAIR_LABELS,
} from '../presentation';
import { normalizeRoomCount, stepRoomCount } from '../room-count';
import { roomsDraftError, seedDraftError } from '../settings-draft';
import type { DraftChange, SettingsDraft } from '../settings-draft';
import { AdditionPicker } from '../addition-picker/addition-picker';
import type { MapAddition } from '../addition-picker/addition-picker';
import type { GenerationEffect } from '../workbench-session';
import { pendingSettingChanges } from '../pending-changes';
import { CharacterPicker } from '../character-picker/character-picker';
import { CharacterPreview } from '../character-picker/character-preview';
import { CHARACTER_OPTIONS } from '../character-picker/character-options';

function laboratoryFloorOf(draft: SettingsDraft): number | null {
  return draft.type === 'tower' &&
    draft.laboratoryFloor !== 'none' &&
    /^\d+$/.test(draft.laboratoryFloor)
    ? Number(draft.laboratoryFloor)
    : null;
}

function observatoryFloorOf(draft: SettingsDraft): number | null {
  return draft.type === 'tower' && /^\d+$/.test(draft.observatoryFloor)
    ? Number(draft.observatoryFloor)
    : null;
}

@Component({
  selector: 'aside[forge-settings-panel]',
  imports: [Icon, AdditionPicker, CharacterPicker, CharacterPreview, NativeSelect],
  templateUrl: './settings-panel.html',
  styleUrl: './settings-panel.scss',
  host: { class: 'settings-panel', 'aria-label': 'Map settings' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPanel {
  readonly map = input.required<MapDocument>();
  protected readonly customized = computed(() => {
    const map = this.map();
    return isEditableMap(map) && !!map.objectEdits;
  });
  readonly draft = input.required<SettingsDraft>();
  readonly pending = input.required<boolean>();
  readonly generationEffect = input.required<GenerationEffect>();
  readonly disabled = input(false);
  readonly viewingPinned = input(false);
  readonly generating = input(false);
  readonly attempted = input(false);
  readonly draftChanged = output<DraftChange>();
  readonly mapTypeChanged = output<MapType>();
  readonly generateRequested = output<void>();
  readonly randomizeRequested = output<void>();
  readonly resetRequested = output<void>();

  private readonly characterPicker = viewChild(CharacterPicker);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected openCharacterPicker(): void {
    if (!this.disabled()) this.characterPicker()?.show();
  }

  protected readonly changes = computed(() => pendingSettingChanges(this.map(), this.draft()));
  protected readonly generationMessages: Readonly<Record<GenerationEffect, string>> = {
    layout: 'Generate creates a new layout.',
    appearance: 'Generate updates appearance and keeps the layout.',
    invalid: 'Correct the settings before generating.',
  };

  protected readonly additions = computed<readonly MapAddition[]>(() => {
    const draft = this.draft();
    if (draft.type === 'tower') {
      const enabled = laboratoryFloorOf(draft) !== null;
      return [
        {
          id: 'alchemist-laboratory',
          label: 'Alchemist’s laboratory',
          description:
            'A bubbling cauldron, workbench, bookshelf, scrolls, and candles on one floor.',
          checked: enabled,
          change: {
            type: 'tower',
            changes: {
              laboratoryFloor: enabled ? 'none' : observatoryFloorOf(draft) === 2 ? '1' : '2',
            },
          },
        },
        {
          id: 'tower-observatory',
          label: 'Tower observatory',
          description:
            'A brass telescope, star-chart table, instrument cabinet, and scattered charts on one floor.',
          checked: observatoryFloorOf(draft) !== null,
          change: {
            type: 'tower',
            changes: {
              observatoryFloor:
                observatoryFloorOf(draft) !== null
                  ? 'none'
                  : String(
                      laboratoryFloorOf(draft) === Number(draft.floors)
                        ? Number(draft.floors) - 1
                        : Number(draft.floors),
                    ),
            },
          },
        },
      ];
    }
    if (draft.type === 'courtyard')
      return [
        {
          id: 'dry-fountain',
          label: 'Dry fountain',
          description:
            'An empty stone basin that blocks three by three tiles, with a clear rim of space.',
          checked: draft.fountain,
          change: { type: 'courtyard', changes: { fountain: !draft.fountain } },
        },
        {
          id: 'collapsed-wagon',
          label: 'Collapsed wagon',
          description:
            'A broken wagon, detached wheel, spilled crate, and scattered goods. The wagon blocks three by two squares; the crate blocks one.',
          checked: Boolean(draft.wagon),
          change: { type: 'courtyard', changes: { wagon: !draft.wagon } },
        },
        {
          id: 'stone-well',
          label: 'Stone well',
          description:
            'A free-standing stone well with a bucket on a rope. The body blocks four squares with a clear ring of space around its rim.',
          checked: Boolean(draft.well),
          change: { type: 'courtyard', changes: { well: !draft.well } },
        },
        {
          id: 'ruined-market',
          label: 'Ruined market',
          description:
            'A torn stall, scattered goods, crate, and barrel in one of two arrangements. The stall and storage block eight squares.',
          checked: Boolean(draft.market),
          change: { type: 'courtyard', changes: { market: !draft.market } },
        },
      ];
    if (draft.type === 'dungeon') {
      return [
        {
          id: 'forgotten-study',
          label: 'Forgotten study',
          description: 'A desk, bookshelves, scroll cases, and a rug in one room.',
          checked: draft.scene === 'Forgotten study',
          change: {
            type: 'dungeon',
            changes: { scene: draft.scene === 'Forgotten study' ? 'None' : 'Forgotten study' },
          },
        },
        ...landmarkIdsFor('dungeon').map((id): MapAddition => ({
          id,
          label: LANDMARK_CATALOG[id].label,
          description: LANDMARK_CATALOG[id].description,
          checked: draft.landmark === id,
          change: {
            type: 'dungeon',
            changes: { landmark: draft.landmark === id ? 'None' : id },
          },
        })),
        {
          id: 'dining-table',
          label: 'Dining table',
          description: 'A wooden table that blocks two tiles, with clear space around it.',
          checked: draft.furniture === 'dining-table',
          change: {
            type: 'dungeon',
            changes: { furniture: draft.furniture === 'dining-table' ? 'None' : 'dining-table' },
          },
        },
        {
          id: 'ritual-site',
          label: 'Ritual site',
          description:
            'A stone altar, candle clusters, faded floor markings, and offerings in a clear ritual space.',
          checked: Boolean(draft.ritual),
          change: { type: 'dungeon', changes: { ritual: !draft.ritual } },
        },
      ];
    }
    if (draft.type === 'cavern')
      return [
        {
          id: 'crystal-grotto',
          label: 'Crystal grotto',
          description: 'A bright cluster of large crystals that blocks a two-by-two area.',
          checked: Boolean(draft.crystalGrotto),
          change: { type: 'cavern', changes: { crystalGrotto: !draft.crystalGrotto } },
        },
        {
          id: 'shallow-pool',
          label: 'Shallow pool',
          description: 'An irregular pool of clear, walkable water in varying sizes.',
          checked: Boolean(draft.shallowPool),
          change: { type: 'cavern', changes: { shallowPool: !draft.shallowPool } },
        },
        {
          id: 'deep-pool',
          label: 'Deep pool',
          description: 'An irregular dark pool in varying sizes that blocks movement.',
          checked: Boolean(draft.deepPool),
          change: { type: 'cavern', changes: { deepPool: !draft.deepPool } },
        },
      ];
    return [
      {
        id: 'abandoned-camp',
        label: 'Abandoned camp',
        description: 'Two tents, bedrolls, a cold fire ring, and supplies beside the path.',
        checked: draft.scene === 'Abandoned camp',
        change: {
          type: 'forest',
          changes: { scene: draft.scene === 'Abandoned camp' ? 'None' : 'Abandoned camp' },
        },
      },
      ...landmarkIdsFor('forest').map((id): MapAddition => ({
        id,
        label: LANDMARK_CATALOG[id].label,
        description: LANDMARK_CATALOG[id].description,
        checked: draft.landmark === id,
        change: {
          type: 'forest',
          changes: { landmark: draft.landmark === id ? 'None' : id },
        },
      })),
      {
        id: 'fallen-ancient-tree',
        label: 'Fallen ancient tree',
        description:
          'A four-square fallen trunk and one blocking root mass, with passable branches and mushrooms. Keeps the path open.',
        checked: Boolean(draft.fallenTree),
        change: { type: 'forest', changes: { fallenTree: !draft.fallenTree } },
      },
    ];
  });
  protected readonly selectedAdditions = computed(() =>
    this.additions().filter((item) => item.checked),
  );
  protected readonly densities = ALL_DENSITIES;
  protected readonly mapTypes: readonly MapType[] = ALL_MAP_TYPES;
  protected readonly mapTypeLabels = MAP_TYPE_LABELS;
  protected readonly mapTypeIcons = MAP_TYPE_ICONS;
  protected readonly mapHeadings = MAP_HEADINGS;
  protected readonly generateLabel = computed(() =>
    this.generating()
      ? {
          tower: 'Raising your tower…',
          dungeon: 'Forging your dungeon…',
          forest: 'Growing your clearing…',
          courtyard: 'Revealing your courtyard…',
          cavern: 'Carving your cavern…',
        }[this.map().type]
      : this.customized()
        ? 'Replace customizations and generate'
        : `Generate ${this.map().type}`,
  );
  protected readonly roomThemes = ALL_ROOM_THEMES;
  protected editRoomTheme(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const roomTheme = ALL_ROOM_THEMES.find((theme) => theme === value);
    if (roomTheme) this.draftChanged.emit({ type: 'dungeon', changes: { roomTheme } });
  }
  protected readonly furnishedRoomSummary = computed(() => {
    const map = this.map();
    if (map.type !== 'dungeon' || !map.decoration.roomPurposes) return '';
    const rooms = map.decoration.roomPurposes;
    const barracks = rooms.filter((room) => room.purpose === 'Barracks').length;
    const stores = rooms.filter((room) => room.purpose === 'Storeroom').length;
    return `Current: ${barracks} barracks, ${stores} ${stores === 1 ? 'storeroom' : 'storerooms'}. Other rooms keep their existing roles.`;
  });
  protected readonly roomMin = ROOM_MIN;
  protected readonly roomMax = ROOM_MAX;
  protected readonly invalidSeed = computed(
    () => this.attempted() && !!seedDraftError(this.draft()),
  );
  protected readonly invalidRooms = computed(
    () => this.attempted() && !!roomsDraftError(this.draft()),
  );
  protected readonly seedErrorMessage = computed(() => seedDraftError(this.draft()) ?? '');
  protected readonly roomsErrorMessage = computed(() => roomsDraftError(this.draft()) ?? '');
  private readonly roomDraft = computed(() => {
    const draft = this.draft();
    return draft.type === 'dungeon' ? normalizeRoomCount(draft.rooms) : undefined;
  });
  protected readonly atMinRooms = computed(() => {
    const rooms = this.roomDraft();
    return rooms !== undefined && rooms <= ROOM_MIN;
  });
  protected readonly atMaxRooms = computed(() => {
    const rooms = this.roomDraft();
    return rooms !== undefined && rooms >= ROOM_MAX;
  });
  protected readonly densityDescription = computed(
    () => DENSITY_DESCRIPTIONS[this.draft().density],
  );
  protected readonly characterOptions = computed(() => {
    const type = this.draft().type;
    return type === 'tower' ? [] : CHARACTER_OPTIONS[type];
  });
  protected readonly selectedCharacter = computed(() => {
    const draft = this.draft();
    const id =
      draft.type === 'dungeon'
        ? draft.preset
        : draft.type === 'forest'
          ? draft.character
          : draft.type === 'courtyard'
            ? draft.character
            : draft.type === 'cavern'
              ? draft.character
              : undefined;
    return this.characterOptions().find((choice) => choice.id === id);
  });
  protected readonly characterPending = computed(() => {
    const choice = this.selectedCharacter(),
      map = this.map();
    if (choice?.type === 'dungeon' && map.type === 'dungeon')
      return choice.id !== map.decoration.preset;
    if (choice?.type === 'forest' && map.type === 'forest')
      return choice.id !== map.decoration.character;
    if (choice?.type === 'courtyard' && map.type === 'courtyard')
      return choice.id !== map.decoration.character;
    if (choice?.type === 'cavern' && map.type === 'cavern')
      return choice.id !== map.decoration.character;
    return false;
  });
  private readonly layoutSection =
    viewChild.required<ElementRef<HTMLDetailsElement>>('layoutSection');
  protected readonly layoutSummary = computed(() => {
    const draft = this.draft();
    return draft.type === 'dungeon'
      ? `${draft.rooms || '—'} rooms · ${draft.seed || 'Seed not set'}`
      : draft.type === 'tower'
        ? `${draft.floors} floors · ${this.stairLabels[draft.stairStyle ?? 'spiral']}`
        : draft.seed || 'Seed not set';
  });
  protected readonly appearanceSummary = computed(() => {
    const draft = this.draft(),
      count = this.selectedAdditions().length;
    return [
      this.selectedCharacter()?.label ?? 'Weathered stone',
      draft.density,
      draft.type === 'dungeon' ? (draft.roomTheme ?? 'General rooms') : '',
      `${count} ${count === 1 ? 'addition' : 'additions'}`,
    ]
      .filter(Boolean)
      .join(' · ');
  });

  protected editSeed(event: Event): void {
    if (event.target instanceof HTMLInputElement)
      this.draftChanged.emit({ type: this.draft().type, changes: { seed: event.target.value } });
  }

  protected removeAddition(change: DraftChange, chooser: HTMLButtonElement): void {
    this.draftChanged.emit(change);
    chooser.focus();
  }

  protected editRooms(event: Event): void {
    if (this.draft().type === 'dungeon' && event.target instanceof HTMLInputElement)
      this.draftChanged.emit({ type: 'dungeon', changes: { rooms: event.target.value } });
  }

  protected stepRooms(delta: number): void {
    const draft = this.draft();
    if (draft.type === 'dungeon')
      this.draftChanged.emit({
        type: 'dungeon',
        changes: { rooms: stepRoomCount(draft.rooms, delta) },
      });
  }

  protected readonly stairStyles = TOWER_STAIR_STYLES;
  protected readonly stairLabels = TOWER_STAIR_LABELS;
  protected editStairStyle(event: Event): void {
    if (
      this.disabled() ||
      this.draft().type !== 'tower' ||
      !(event.target instanceof HTMLSelectElement)
    )
      return;
    const value = event.target.value;
    const style = TOWER_STAIR_STYLES.find((style) => style === value);
    if (style) this.draftChanged.emit({ type: 'tower', changes: { stairStyle: style } });
  }
  protected readonly floorCounts = [3, 4, 5, 6, 7, 8];
  protected readonly observatoryEnabled = computed(() => observatoryFloorOf(this.draft()) !== null);
  protected readonly laboratoryEnabled = computed(() => laboratoryFloorOf(this.draft()) !== null);
  protected readonly additionFloors = computed(() => {
    const draft = this.draft();
    const count = draft.type === 'tower' ? Number(draft.floors) : 0;
    return Number.isInteger(count) && count >= 3 && count <= 8
      ? Array.from({ length: count }, (_, i) => i + 1)
      : [];
  });
  protected readonly portalSources = computed(() => {
    const draft = this.draft();
    const count = draft.type === 'tower' ? Number(draft.floors) : 0;
    return Number.isInteger(count) && count >= 3 && count <= 8
      ? Array.from({ length: count }, (_, i) => i + 1)
      : [];
  });
  protected editFloors(event: Event): void {
    const draft = this.draft();
    if (this.disabled() || draft.type !== 'tower' || !(event.target instanceof HTMLSelectElement))
      return;
    const floors = event.target.value;
    this.draftChanged.emit({
      type: 'tower',
      changes: {
        floors,
        portalFloor:
          draft.portalFloor !== 'none' && Number(draft.portalFloor) > Number(floors)
            ? 'none'
            : draft.portalFloor,
        observatoryFloor:
          observatoryFloorOf(draft) !== null && Number(draft.observatoryFloor) > Number(floors)
            ? 'none'
            : draft.observatoryFloor,
        laboratoryFloor:
          laboratoryFloorOf(draft) !== null && Number(draft.laboratoryFloor) > Number(floors)
            ? 'none'
            : draft.laboratoryFloor,
      },
    });
  }
  protected editPortal(event: Event): void {
    if (
      !this.disabled() &&
      this.draft().type === 'tower' &&
      event.target instanceof HTMLSelectElement
    )
      this.draftChanged.emit({ type: 'tower', changes: { portalFloor: event.target.value } });
  }
  protected editObservatory(event: Event): void {
    if (
      !this.disabled() &&
      this.draft().type === 'tower' &&
      event.target instanceof HTMLSelectElement
    )
      this.draftChanged.emit({ type: 'tower', changes: { observatoryFloor: event.target.value } });
  }
  protected editLaboratory(event: Event): void {
    if (
      !this.disabled() &&
      this.draft().type === 'tower' &&
      event.target instanceof HTMLSelectElement
    )
      this.draftChanged.emit({ type: 'tower', changes: { laboratoryFloor: event.target.value } });
  }

  protected submit(event: SubmitEvent): void {
    event.preventDefault();
    const draft = this.draft();
    const seedInvalid = !!seedDraftError(draft);
    const roomsInvalid = !!roomsDraftError(draft);
    this.generateRequested.emit();
    if (seedInvalid || roomsInvalid) {
      this.layoutSection().nativeElement.open = true;
      const targetId = seedInvalid ? 'seed' : 'rooms';
      afterNextRender(
        {
          write: () => {
            const target = this.host.nativeElement.querySelector<HTMLElement>(`#${targetId}`);
            target?.focus({ preventScroll: true });
            target?.scrollIntoView({ block: 'center', behavior: 'instant' });
          },
        },
        { injector: this.injector },
      );
    } else if (this.generationEffect() === 'invalid') {
      // Non-field validation errors stay in the operation message row.
      this.layoutSection().nativeElement.open = true;
    }
  }
}
