import type { TowerDocument } from '../engine/object-editor/tower-document';
import type { ForestDocument } from '../engine/object-editor/forest-document';
import type { CourtyardDocument } from '../engine/object-editor/courtyard-document';
import type { CavernDocument } from '../engine/object-editor/cavern-document';
import type { TowerSettings, TowerStairStyle } from '../engine/tower';
import { validateTowerSettings, towerStairStyle } from '../engine/tower';
import type {
  DecorationPreset,
  DungeonRoomTheme,
  Density,
  DungeonDocument,
  DungeonSettings,
  DungeonScene,
  DungeonLandmark,
  DungeonFurniture,
  ForestCharacter,
  ForestSettings,
  ForestScene,
  ForestLandmark,
  CourtyardCharacter,
  CourtyardSettings,
  CavernSettings,
  CavernCharacter,
  MapType,
} from '../engine/model';
import { ROOM_MAX, ROOM_MIN } from '../engine/model';
import { validateForestSettings } from '../engine/forest-validation';
import { validateSettings } from '../engine/validation';
import { validateCourtyardSettings } from '../engine/courtyard-validation';
import { validateCavernSettings } from '../engine/cavern-validation';

interface CommonDraft {
  readonly seed: string;
  readonly density: Density;
}

export interface DungeonDraft extends CommonDraft {
  readonly roomTheme?: DungeonRoomTheme;
  readonly ritual?: boolean;
  readonly type: 'dungeon';
  readonly rooms: string;
  readonly preset: DecorationPreset;
  readonly scene?: DungeonScene;
  readonly landmark?: DungeonLandmark;
  readonly furniture?: DungeonFurniture;
}

export interface ForestDraft extends CommonDraft {
  readonly fallenTree?: boolean;
  readonly type: 'forest';
  readonly character: ForestCharacter;
  readonly scene?: ForestScene;
  readonly landmark?: ForestLandmark;
}

export interface SettingsDrafts {
  readonly dungeon: DungeonDraft;
  readonly forest: ForestDraft;
  readonly courtyard: CourtyardDraft;
  readonly tower: TowerDraft;
  readonly cavern: CavernDraft;
}

export interface CavernDraft extends CommonDraft {
  readonly type: 'cavern';
  readonly character: CavernCharacter;
  readonly crystalGrotto?: boolean;
  readonly shallowPool?: boolean;
  readonly deepPool?: boolean;
}

export function cavernDraftForMap(map: CavernDocument): CavernDraft {
  return {
    type: 'cavern',
    seed: map.seed,
    density: map.decoration.density,
    character: map.decoration.character,
    crystalGrotto: Boolean(map.decoration.crystalGrotto),
    shallowPool: Boolean(map.decoration.shallowPool),
    deepPool: Boolean(map.decoration.deepPool),
  };
}

export interface CourtyardDraft extends CommonDraft {
  readonly wagon?: boolean;
  readonly well?: boolean;
  readonly market?: boolean;
  readonly type: 'courtyard';
  readonly character: CourtyardCharacter;
  readonly fountain: boolean;
}

export interface TowerDraft extends CommonDraft {
  readonly type: 'tower';
  readonly stairStyle?: TowerStairStyle;
  readonly floors: string;
  readonly portalFloor: string;
  readonly laboratoryFloor: string;
  readonly observatoryFloor: string;
}
export function towerDraftForMap(map: TowerDocument): TowerDraft {
  return {
    type: 'tower',
    stairStyle: towerStairStyle(map),
    seed: map.seed,
    density: map.decoration.density,
    floors: String(map.layout.floors.length),
    portalFloor: map.layout.portalFloor === null ? 'none' : String(map.layout.portalFloor),
    observatoryFloor:
      map.decoration.observatoryFloor === undefined
        ? 'none'
        : String(map.decoration.observatoryFloor),
    laboratoryFloor:
      map.decoration.laboratoryFloor === undefined
        ? 'none'
        : String(map.decoration.laboratoryFloor),
  };
}
export type SettingsDraft = DungeonDraft | ForestDraft | CourtyardDraft | TowerDraft | CavernDraft;

export type DraftChange = {
  [K in MapType]: {
    readonly type: K;
    readonly changes: Partial<Omit<SettingsDrafts[K], 'type'>>;
  };
}[MapType];

export function updateDrafts(drafts: SettingsDrafts, change: DraftChange): SettingsDrafts {
  return {
    ...drafts,
    [change.type]: { ...drafts[change.type], ...change.changes },
  };
}

export type ParsedDraft =
  | { readonly ok: true; readonly type: 'tower'; readonly settings: TowerSettings }
  | { readonly ok: true; readonly type: 'dungeon'; readonly settings: DungeonSettings }
  | { readonly ok: true; readonly type: 'forest'; readonly settings: ForestSettings }
  | { readonly ok: true; readonly type: 'courtyard'; readonly settings: CourtyardSettings }
  | { readonly ok: true; readonly type: 'cavern'; readonly settings: CavernSettings }
  | { readonly ok: false; readonly error: string };

export function dungeonDraftForMap(map: DungeonDocument): DungeonDraft {
  return {
    type: 'dungeon',
    seed: map.seed,
    rooms: String(map.layout.rooms.length),
    density: map.decoration.density,
    preset: map.decoration.preset,
    ...(map.decoration.roomTheme ? { roomTheme: map.decoration.roomTheme } : {}),
    ...(map.decoration.ritual !== undefined ? { ritual: map.decoration.ritual } : {}),
    ...(map.decoration.furniture ? { furniture: map.decoration.furniture } : {}),
    ...(map.decoration.landmark ? { landmark: map.decoration.landmark } : {}),
    ...(map.decoration.scene ? { scene: map.decoration.scene } : {}),
  };
}

export function forestDraftForMap(map: ForestDocument): ForestDraft {
  return {
    type: 'forest',
    ...(map.decoration.fallenTree ? { fallenTree: true } : {}),
    seed: map.seed,
    density: map.decoration.density,
    character: map.decoration.character,
    ...(map.decoration.landmark ? { landmark: map.decoration.landmark } : {}),
    ...(map.decoration.scene ? { scene: map.decoration.scene } : {}),
  };
}

/** Field-level validation messages shown next to the setting that caused them. */
export function seedDraftError(draft: SettingsDraft): string | undefined {
  if (!draft.seed.trim() || draft.seed.trim().length > 64)
    return draft.type === 'tower'
      ? 'Enter a world seed from 1 to 64 characters.'
      : 'Enter a seed between 1 and 64 characters.';
  return undefined;
}

export function roomsDraftError(draft: SettingsDraft): string | undefined {
  if (draft.type !== 'dungeon') return undefined;
  if (
    !/^\d+$/.test(draft.rooms) ||
    Number(draft.rooms) < ROOM_MIN ||
    Number(draft.rooms) > ROOM_MAX
  )
    return `Choose a whole number of rooms from ${ROOM_MIN} to ${ROOM_MAX}.`;
  return undefined;
}

export function parseDraft(draft: SettingsDraft): ParsedDraft {
  if (draft.type === 'cavern') {
    const settings: CavernSettings = {
      seed: draft.seed,
      density: draft.density,
      character: draft.character,
      crystalGrotto: draft.crystalGrotto,
      shallowPool: draft.shallowPool,
      deepPool: draft.deepPool,
    };
    const error = validateCavernSettings(settings);
    return error ? { ok: false, error } : { ok: true, type: 'cavern', settings };
  }
  if (draft.type === 'tower') {
    const settings: TowerSettings = {
      seed: draft.seed,
      density: draft.density,
      stairStyle: draft.stairStyle,
      floorCount: /^\d+$/.test(draft.floors) ? Number(draft.floors) : NaN,
      portalFloor:
        draft.portalFloor === 'none'
          ? null
          : /^\d+$/.test(draft.portalFloor)
            ? Number(draft.portalFloor)
            : NaN,
      observatoryFloor:
        draft.observatoryFloor === 'none'
          ? null
          : /^\d+$/.test(draft.observatoryFloor)
            ? Number(draft.observatoryFloor)
            : NaN,
      laboratoryFloor:
        draft.laboratoryFloor === 'none'
          ? null
          : /^\d+$/.test(draft.laboratoryFloor)
            ? Number(draft.laboratoryFloor)
            : NaN,
    };
    const error = validateTowerSettings(settings);
    return error ? { ok: false, error } : { ok: true, type: 'tower', settings };
  }
  if (draft.type === 'courtyard') {
    const settings: CourtyardSettings = {
      wagon: draft.wagon,
      well: draft.well,
      market: draft.market,
      seed: draft.seed,
      density: draft.density,
      character: draft.character,
      fountain: draft.fountain,
    };
    const error = validateCourtyardSettings(settings);
    return error ? { ok: false, error } : { ok: true, type: 'courtyard', settings };
  }
  if (draft.type === 'forest') {
    const settings: ForestSettings = {
      fallenTree: draft.fallenTree,
      seed: draft.seed,
      density: draft.density,
      character: draft.character,
      ...(draft.landmark ? { landmark: draft.landmark } : {}),
      ...(draft.scene ? { scene: draft.scene } : {}),
    };
    const error = validateForestSettings(settings);
    return error ? { ok: false, error } : { ok: true, type: 'forest', settings };
  }
  const settings: DungeonSettings = {
    seed: draft.seed,
    roomCount: Number(draft.rooms),
    density: draft.density,
    preset: draft.preset,
    ...(draft.roomTheme ? { roomTheme: draft.roomTheme } : {}),
    ...(draft.ritual !== undefined ? { ritual: draft.ritual } : {}),
    ...(draft.furniture ? { furniture: draft.furniture } : {}),
    ...(draft.landmark ? { landmark: draft.landmark } : {}),
    ...(draft.scene ? { scene: draft.scene } : {}),
  };
  const error =
    validateSettings(settings) ||
    (!/^\d+$/.test(draft.rooms)
      ? `Choose a whole number of rooms from ${ROOM_MIN} to ${ROOM_MAX}.`
      : undefined);
  return error ? { ok: false, error } : { ok: true, type: 'dungeon', settings };
}

export function courtyardDraftForMap(map: CourtyardDocument): CourtyardDraft {
  return {
    type: 'courtyard',
    wagon: Boolean(map.decoration.wagon),
    well: Boolean(map.decoration.well),
    market: Boolean(map.decoration.market),
    seed: map.seed,
    density: map.decoration.density,
    character: map.decoration.character,
    fountain: map.decoration.fountain,
  };
}
