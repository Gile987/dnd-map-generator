import { setRoomLock } from '../engine/object-editor/room-locks';
import type { RoomLockRequest, RoomShuffleRequest } from '../engine/object-editor/room-locks';
import type { RoomPurposeRequest } from '../engine/object-editor/room-purpose-command';
import { isEditableMap } from '../engine/object-editor/editor-view';
import { applyEditorCommand } from '../engine/object-editor/editor-commands';
import type { EditorCommand } from '../engine/object-editor/editor-commands';
import type { MapEditResult } from '../engine/object-editor/editor-commands';
import { toggleDungeonDoor } from '../engine/dungeon-doors';
import type { EditResult } from '../engine/object-editor/commands';
import { Injectable, computed, signal } from '@angular/core';
import { assertNever } from '../engine/model';
import type { MapDocument, MapType } from '../engine/model';
import { parseDraft, updateDrafts } from './settings-draft';
import type { DraftChange, SettingsDrafts } from './settings-draft';
import { mapSettingsState } from './map-settings';
import type { MapCollection } from './map-settings';
import { generateForDraft } from './map-generation';
import { draftsForMap, initialDrafts, initialMaps, shuffleMap } from './map-lifecycle';

const SHUFFLE_HISTORY_LIMIT = 20;

interface ShuffleHistory<T extends MapDocument> {
  readonly past: readonly T[];
  readonly future: readonly T[];
}

type Histories = { readonly [K in MapType]: ShuffleHistory<MapCollection[K]> };

export interface ShuffleHistoryStatus {
  readonly undo: number;
  readonly redo: number;
  readonly limit: number;
}

export type GenerationEffect = 'layout' | 'appearance' | 'invalid';
export type Candidate = 'current' | 'pinned';

interface Comparison {
  readonly pinned?: MapDocument;
  readonly selected: Candidate;
}

type Comparisons = Readonly<Record<MapType, Comparison>>;

function showCurrent(comparisons: Comparisons, type: MapType): Comparisons {
  return { ...comparisons, [type]: { ...comparisons[type], selected: 'current' } };
}

interface SessionState {
  readonly comparisons: Comparisons;
  readonly type: MapType;
  readonly maps: MapCollection;
  readonly drafts: SettingsDrafts;
  readonly histories: Histories;
}

export type ApplySettingsResult =
  | { readonly ok: true; readonly layoutChanged: boolean }
  | { readonly ok: false; readonly error: string };

function mapsWith(maps: SessionState['maps'], map: MapDocument): SessionState['maps'] {
  switch (map.type) {
    case 'dungeon':
      return { ...maps, dungeon: map };
    case 'forest':
      return { ...maps, forest: map };
    case 'courtyard':
      return { ...maps, courtyard: map };
    case 'tower':
      return { ...maps, tower: map };
    case 'cavern':
      return { ...maps, cavern: map };
    default:
      return assertNever(map);
  }
}

function historiesWith(
  state: SessionState,
  map: MapDocument,
  resetDraft: boolean,
  preserveHistory: boolean,
): SessionState['histories'] {
  const history =
    resetDraft && !preserveHistory
      ? { past: [], future: [] }
      : recordShuffle(state.histories[map.type], state.maps[map.type]);
  return { ...state.histories, [map.type]: history };
}

function recordShuffle<T extends MapDocument>(
  history: ShuffleHistory<T>,
  current: T,
): ShuffleHistory<T> {
  return { past: [...history.past, current].slice(-SHUFFLE_HISTORY_LIMIT), future: [] };
}

function moveShuffle<T extends MapDocument>(
  current: T,
  history: ShuffleHistory<T>,
  direction: 'undo' | 'redo',
): { map: T; history: ShuffleHistory<T> } | undefined {
  const source = direction === 'undo' ? history.past : history.future;
  const next = source.at(-1);
  if (!next) return undefined;
  return {
    map: next,
    history:
      direction === 'undo'
        ? { past: source.slice(0, -1), future: [...history.future, current] }
        : { past: [...history.past, current], future: source.slice(0, -1) },
  };
}

function initialState(): SessionState {
  const maps = initialMaps();
  return {
    type: 'dungeon',
    comparisons: {
      dungeon: { selected: 'current' },
      forest: { selected: 'current' },
      courtyard: { selected: 'current' },
      tower: { selected: 'current' },
      cavern: { selected: 'current' },
    },
    maps,
    drafts: initialDrafts(maps),
    histories: {
      dungeon: { past: [], future: [] },
      forest: { past: [], future: [] },
      courtyard: { past: [], future: [] },
      tower: { past: [], future: [] },
      cavern: { past: [], future: [] },
    },
  };
}

@Injectable()
export class WorkbenchSession {
  private readonly state = signal<SessionState>(initialState());
  readonly mapType = computed(() => this.state().type);
  readonly currentMap = computed(() => {
    const state = this.state();
    return state.maps[state.type];
  });
  readonly comparison = computed(() => {
    const state = this.state();
    return state.comparisons[state.type];
  });
  readonly map = computed(() => {
    const comparison = this.comparison();
    return comparison.selected === 'pinned' && comparison.pinned
      ? comparison.pinned
      : this.currentMap();
  });

  readonly draft = computed(() => {
    const state = this.state();
    return state.drafts[state.type];
  });
  readonly shuffleHistory = computed<ShuffleHistoryStatus>(() => {
    const state = this.state();
    const history = state.histories[state.type];
    return { undo: history.past.length, redo: history.future.length, limit: SHUFFLE_HISTORY_LIMIT };
  });
  private readonly settingsState = computed(() => {
    const state = this.state();
    return mapSettingsState(state.type, state.drafts, state.maps);
  });
  private readonly layoutPending = computed(() => this.settingsState().layoutPending);
  readonly pending = computed(() => this.settingsState().pending);
  private readonly parsedDraft = computed(() => parseDraft(this.draft()));
  readonly validationError = computed(() => {
    const result = this.parsedDraft();
    return result.ok ? undefined : result.error;
  });
  readonly generationEffect = computed<GenerationEffect>(() =>
    this.validationError() ? 'invalid' : this.layoutPending() ? 'layout' : 'appearance',
  );

  pinCurrent(): void {
    this.state.update((state) =>
      state.comparisons[state.type].selected === 'pinned'
        ? state
        : {
            ...state,
            comparisons: {
              ...state.comparisons,
              [state.type]: { pinned: state.maps[state.type], selected: 'current' },
            },
          },
    );
  }

  selectCandidate(selected: Candidate): void {
    this.state.update((state) => {
      const comparison = state.comparisons[state.type];
      if (selected === comparison.selected || (selected === 'pinned' && !comparison.pinned))
        return state;
      return {
        ...state,
        comparisons: { ...state.comparisons, [state.type]: { ...comparison, selected } },
      };
    });
  }

  clearPin(): void {
    this.state.update((state) => ({
      ...state,
      comparisons: { ...state.comparisons, [state.type]: { selected: 'current' } },
    }));
  }

  selectMapType(type: MapType): void {
    this.state.update((state) => (state.type === type ? state : { ...state, type }));
  }

  updateDraft(change: DraftChange): void {
    this.state.update((state) => {
      if (change.type !== state.type) return state;
      return { ...state, drafts: updateDrafts(state.drafts, change) };
    });
  }

  resetChanges(): void {
    this.state.update((state) => ({
      ...state,
      drafts: draftsForMap(state.drafts, state.maps[state.type]),
    }));
  }

  openSaved(map: MapDocument): void {
    this.state.update((state) => ({
      ...state,
      type: map.type,
      comparisons: showCurrent(state.comparisons, map.type),
      maps: mapsWith(state.maps, map),
      drafts: draftsForMap(state.drafts, map),
      histories: { ...state.histories, [map.type]: { past: [], future: [] } },
    }));
  }

  editObjects(source: MapDocument, command: EditorCommand): MapEditResult {
    const current = this.currentMap();
    if (!isEditableMap(current) || current !== source || this.comparison().selected !== 'current')
      return { ok: false, error: 'The displayed map changed. Select the object again.' };
    const result = applyEditorCommand(current, command);
    if (result.ok && result.document !== current) this.accept(result.document, false);
    return result;
  }

  async assignRoomPurpose(request: RoomPurposeRequest): Promise<EditResult> {
    const { applyRoomPurpose } = await import('../engine/object-editor/room-purpose-command');
    const current = this.currentMap();
    if (
      current.type !== 'dungeon' ||
      current !== request.source ||
      this.comparison().selected !== 'current'
    )
      return { ok: false, error: 'The displayed map changed. Select the room again.' };
    const result = applyRoomPurpose(
      current,
      request.roomId,
      request.purpose,
      request.replaceCustomizations,
      request.reroll,
    );
    if (result.ok && result.document !== current) this.accept(result.document, false);
    return result;
  }

  lockRoom(request: RoomLockRequest): EditResult {
    const current = this.currentMap();
    if (
      current.type !== 'dungeon' ||
      current !== request.source ||
      this.comparison().selected !== 'current'
    )
      return { ok: false, error: 'The displayed map changed. Select the room again.' };
    const result = setRoomLock(current, request.roomId, request.locked);
    if (result.ok && result.document !== current) this.accept(result.document, false);
    return result;
  }

  async shuffleRooms(request: RoomShuffleRequest): Promise<EditResult> {
    const { shuffleDungeonRooms } = await import('../engine/object-editor/room-shuffle');
    const current = this.currentMap();
    // Like global Shuffle, operate on Current even while a pin is displayed.
    if (current.type !== 'dungeon' || current !== request.source)
      return { ok: false, error: 'Current changed. Choose Shuffle again.' };
    const result = shuffleDungeonRooms(current, request.replaceCustomizations);
    if (result.ok && result.document !== current) this.accept(result.document, false);
    return result;
  }

  toggleDoor(source: MapDocument, id: string): EditResult {
    const current = this.currentMap();
    if (
      current.type !== 'dungeon' ||
      current !== source ||
      this.comparison().selected !== 'current'
    )
      return { ok: false, error: 'The displayed map changed. Choose the door again.' };
    const result = toggleDungeonDoor(current, id);
    if (result.ok) this.accept(result.document, false);
    return result;
  }

  shuffle(): boolean {
    const current = this.currentMap();
    if (isEditableMap(current) && current.objectEdits) return false;
    const next = shuffleMap(current);
    if (next === current) return false;
    this.accept(next, false);
    return true;
  }

  undoShuffle(): void {
    this.restoreShuffle('undo');
  }

  redoShuffle(): void {
    this.restoreShuffle('redo');
  }

  private restoreShuffle(direction: 'undo' | 'redo'): void {
    this.state.update((state) => {
      const next = moveShuffle(state.maps[state.type], state.histories[state.type], direction);
      return next
        ? {
            ...state,
            maps: mapsWith(state.maps, next.map),
            comparisons: showCurrent(state.comparisons, state.type),
            histories: { ...state.histories, [state.type]: next.history },
          }
        : state;
    });
  }

  generate(replaceCustomizations = false): ApplySettingsResult {
    const current = this.currentMap();
    if (!this.pending()) return { ok: true, layoutChanged: false };
    if (isEditableMap(current) && current.objectEdits && !replaceCustomizations)
      return {
        ok: false,
        error:
          'Choose Replace customizations and generate to replace this arrangement. Undo can restore it.',
      };
    const parsed = this.parsedDraft();
    if (!parsed.ok) return parsed;
    const state = this.state();
    const layoutChanged = this.layoutPending();
    const generated = generateForDraft(state.maps, parsed, layoutChanged);
    if (!generated.ok) return generated;
    const next = generated.map;
    const preserveHistory =
      (isEditableMap(current) && !!current.objectEdits) ||
      (current.type === 'dungeon' && !!current.doorStates);
    this.accept(next, true, preserveHistory);
    return { ok: true, layoutChanged };
  }

  private accept(map: MapDocument, resetDraft: boolean, preserveHistory = false): void {
    this.state.update((state) => ({
      ...state,
      comparisons: showCurrent(state.comparisons, map.type),
      maps: mapsWith(state.maps, map),
      drafts: resetDraft ? draftsForMap(state.drafts, map) : state.drafts,
      histories: historiesWith(state, map, resetDraft, preserveHistory),
    }));
  }
}
