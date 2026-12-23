import { SHARED_PROP_KINDS, sharedPropDefinition } from './shared-props';
import type { SharedPropKind } from './shared-props';
import type { MapDocument } from './object-editor/document';
import type { Tower, TowerSettings } from './tower';
import { landmarkIdsFor } from './landmark-catalog';
import type { LandmarkIdFor } from './landmark-catalog';

export const WIDTH = 40;
export const HEIGHT = 30;
export const ROOM_MIN = 4;
export const ROOM_MAX = 8;
export const GENERATOR_VERSION = '4.0.0';
/** Dungeon furnishing vocabulary; layout/surface streams retain their existing seed salt. */
export const DUNGEON_GENERATOR_VERSION = '5.0.0';
/**
 * Courtyard decoration rules changed when the abandoned brazier became an
 * ordinary spawned object; the Tower keeps its own version for the same
 * reason. Dungeon and Forest streams continue on GENERATOR_VERSION.
 */
export const COURTYARD_GENERATOR_VERSION = '5.0.0';
export const CAVERN_GENERATOR_VERSION = '1.0.0';

export const ALL_MAP_TYPES = ['dungeon', 'forest', 'courtyard', 'tower', 'cavern'] as const;
export type MapType = (typeof ALL_MAP_TYPES)[number];

export function assertNever(value: never): never {
  throw new Error(`Unsupported map type: ${String(value)}`);
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Room extends Point {
  readonly id: number;
  readonly width: number;
  readonly height: number;
}

export interface Connection {
  readonly from: number;
  readonly to: number;
  readonly bend: 'horizontal' | 'vertical';
}

export interface Threshold extends Point {
  readonly axis: 'horizontal' | 'vertical';
  readonly span: 2;
  readonly roomId: number;
}

export interface Landmark extends Point {
  readonly roomId: number;
}

export interface Layout {
  readonly tiles: readonly boolean[];
  readonly rooms: readonly Room[];
  readonly connections: readonly Connection[];
  readonly thresholds: readonly Threshold[];
  readonly entrance: Landmark;
  readonly objective: Landmark;
}

export type Density = 'Sparse' | 'Balanced' | 'Cluttered';

export const ALL_DENSITIES: readonly Density[] = ['Sparse', 'Balanced', 'Cluttered'];

export const DENSITY_BUDGETS: Readonly<Record<Density, number>> = {
  Sparse: 0.05,
  Balanced: 0.1,
  Cluttered: 0.15,
};

export type DecorationPreset = 'Mosslit' | 'Crypt' | 'Storehouse' | 'Sanctuary';

export const DEFAULT_PRESET: DecorationPreset = 'Mosslit';

export const ALL_PRESETS: readonly DecorationPreset[] = [
  'Mosslit',
  'Crypt',
  'Storehouse',
  'Sanctuary',
];

export type ForestCharacter = 'Verdant' | 'Autumn' | 'Pines' | 'Fey';
export type DungeonFurniture = 'None' | 'dining-table';
export const ALL_DUNGEON_FURNITURE: readonly DungeonFurniture[] = ['None', 'dining-table'];
export type QuarterTurn = 0 | 1 | 2 | 3;

export type DungeonScene = 'None' | 'Forgotten study';
export const ALL_DUNGEON_SCENES: readonly DungeonScene[] = ['None', 'Forgotten study'];
export type DungeonLandmark = 'None' | LandmarkIdFor<'dungeon'>;
export const ALL_DUNGEON_LANDMARKS: readonly DungeonLandmark[] = [
  'None',
  ...landmarkIdsFor('dungeon'),
];
export type ForestLandmark = 'None' | LandmarkIdFor<'forest'>;
export const ALL_FOREST_LANDMARKS: readonly ForestLandmark[] = [
  'None',
  ...landmarkIdsFor('forest'),
];

export type ForestScene = 'None' | 'Abandoned camp';
export const ALL_FOREST_SCENES: readonly ForestScene[] = ['None', 'Abandoned camp'];

export const DEFAULT_FOREST_CHARACTER: ForestCharacter = 'Verdant';
export type CavernCharacter = 'Limestone' | 'Fungal';
export const ALL_CAVERN_CHARACTERS: readonly CavernCharacter[] = ['Limestone', 'Fungal'];
export const DEFAULT_CAVERN_CHARACTER: CavernCharacter = 'Limestone';

export const ALL_FOREST_CHARACTERS: readonly ForestCharacter[] = [
  'Verdant',
  'Autumn',
  'Pines',
  'Fey',
];

export type CourtyardCharacter = 'Overgrown' | 'Sunbleached' | 'Frostbound' | 'Desecrated';
export const DEFAULT_COURTYARD_CHARACTER: CourtyardCharacter = 'Overgrown';
export const ALL_COURTYARD_CHARACTERS: readonly CourtyardCharacter[] = [
  'Overgrown',
  'Sunbleached',
  'Frostbound',
  'Desecrated',
];

export const ALL_ROOM_THEMES = ['General rooms', 'Mixed rooms', 'Barracks', 'Storerooms'] as const;
export type DungeonRoomTheme = (typeof ALL_ROOM_THEMES)[number];
export interface RoomPurpose {
  readonly roomId: number;
  readonly purpose: 'Barracks' | 'Storeroom';
}

export interface DungeonSettings {
  readonly roomTheme?: DungeonRoomTheme;
  readonly ritual?: boolean;
  readonly seed: string;
  readonly roomCount: number;
  readonly density: Density;
  readonly preset: DecorationPreset;
  readonly scene?: DungeonScene;
  readonly landmark?: DungeonLandmark;
  readonly furniture?: DungeonFurniture;
}

export interface ForestSettings {
  readonly fallenTree?: boolean;
  readonly seed: string;
  readonly density: Density;
  readonly character: ForestCharacter;
  readonly scene?: ForestScene;
  readonly landmark?: ForestLandmark;
}

export interface CavernSettings {
  readonly seed: string;
  readonly density: Density;
  readonly character: CavernCharacter;
  readonly crystalGrotto?: boolean;
  readonly shallowPool?: boolean;
  readonly deepPool?: boolean;
}

export interface CourtyardSettings {
  readonly wagon?: boolean;
  readonly well?: boolean;
  readonly market?: boolean;
  readonly seed: string;
  readonly density: Density;
  readonly character: CourtyardCharacter;
  readonly fountain: boolean;
}

export interface TileArea extends Point {
  readonly width: number;
  readonly height: number;
}

export interface CourtyardLayout {
  // All grass and paving are walkable; false tiles are standing masonry.
  readonly tiles: readonly boolean[];
  readonly bounds: TileArea;
  // Centers of three-tile openings, in north/east/south/west order.
  readonly approaches: readonly Point[];
  readonly encounter: TileArea;
}

export interface RuinedCourtyard {
  readonly objectEdits?: never;
  readonly type: 'courtyard';
  readonly version: string;
  readonly seed: string;
  readonly layout: CourtyardLayout;
  readonly surfaceSeed: number;
  readonly decoration: {
    readonly props: readonly Prop[];
    readonly density: Density;
    readonly character: CourtyardCharacter;
    readonly fountain: boolean;
    readonly wagon?: true;
    readonly well?: true;
    readonly market?: true;
    readonly revision: number;
  };
}

export type MapSettings =
  | (DungeonSettings & { readonly mapType: 'dungeon' })
  | (ForestSettings & { readonly mapType: 'forest' })
  | (CourtyardSettings & { readonly mapType: 'courtyard' })
  | (CavernSettings & { readonly mapType: 'cavern' })
  | (TowerSettings & { readonly mapType: 'tower' });

export const DUNGEON_PROP_KINDS = [
  'ritual_altar',
  'ritual_candles',
  'ritual_offering',
  'crate',
  'barrel',
  'rubble',
  'rug',
  'sconce',
  'moss',
  'sarcophagus',
  'vine',
  'broken_column',
  'desk',
  'bookshelf',
  'scroll_case',
  'weathered_statue',
  'dining_table',
] as const;

export const FALLEN_TREE_PROP_KINDS = [
  'fallen_trunk',
  'fallen_roots',
  'fallen_branch',
  'fallen_fungi',
] as const;

export const FOREST_PROP_KINDS = [
  'tree',
  'boulder',
  'fern',
  'mushroom',
  'bush',
  'log',
  'stump',
  'flower',
  'tent',
  'bedroll',
  'fire_ring',
  'supply_bundle',
  'standing_stone',
  ...FALLEN_TREE_PROP_KINDS,
] as const;

export const CAVERN_PROP_KINDS = [
  'stalagmite',
  'boulder',
  'rubble',
  'mushroom',
  'moss',
  'crystal_grotto',
  'shallow_pool',
  'deep_pool',
] as const;
export type CavernPropKind = (typeof CAVERN_PROP_KINDS)[number];

export type DungeonPropKind = (typeof DUNGEON_PROP_KINDS)[number];
export type ForestPropKind = (typeof FOREST_PROP_KINDS)[number];
export const WAGON_PROP_KINDS = [
  'collapsed_wagon',
  'wagon_wheel',
  'spilled_crate',
  'spilled_goods',
] as const;

export const WELL_PROP_KINDS = ['stone_well'] as const;
export const MARKET_PROP_KINDS = [
  'market_stall',
  'market_crate',
  'market_barrel',
  'market_goods',
] as const;

export const COURTYARD_PROP_KINDS = [
  ...WAGON_PROP_KINDS,
  ...MARKET_PROP_KINDS,
  'stone_well',
  'abandoned_brazier',
  'broken_column',
  'moss',
  'fern',
  'vine',
  'low_rubble',
  'dry_fountain',
] as const;
export type PropKind =
  | SharedPropKind
  | DungeonPropKind
  | ForestPropKind
  | CavernPropKind
  | 'low_rubble'
  | 'dry_fountain'
  | 'stone_well'
  | 'abandoned_brazier'
  | 'cauldron'
  | 'telescope'
  | 'star_chart_table'
  | 'instrument_cabinet'
  | 'star_charts'
  | (typeof WAGON_PROP_KINDS)[number]
  | (typeof WELL_PROP_KINDS)[number]
  | (typeof MARKET_PROP_KINDS)[number];

export const ALL_PROP_KINDS: readonly PropKind[] = [
  ...new Set<PropKind>([
    ...DUNGEON_PROP_KINDS,
    ...FOREST_PROP_KINDS,
    ...CAVERN_PROP_KINDS,
    'low_rubble',
    'dry_fountain',
    'cauldron',
    'telescope',
    'star_chart_table',
    'instrument_cabinet',
    'star_charts',
    ...WAGON_PROP_KINDS,
    ...WELL_PROP_KINDS,
    ...MARKET_PROP_KINDS,
    'abandoned_brazier',
    ...SHARED_PROP_KINDS,
  ]),
];

export function isDungeonPropKind(kind: PropKind): kind is DungeonPropKind {
  return DUNGEON_PROP_KINDS.some((candidate) => candidate === kind);
}

export function isForestPropKind(kind: PropKind): kind is ForestPropKind {
  return FOREST_PROP_KINDS.some((candidate) => candidate === kind);
}

export function isCavernPropKind(kind: PropKind): kind is CavernPropKind {
  return CAVERN_PROP_KINDS.some((candidate) => candidate === kind);
}

export interface Prop extends Point {
  readonly kind: PropKind;
  readonly blocking: boolean;
  readonly variation: number;
  readonly footprint?: { readonly width: number; readonly height: number };
  readonly rotation?: QuarterTurn;
  /** Authored artwork orientation; movement footprints remain unchanged. */
  readonly artRotation?: QuarterTurn;
}

export interface Decoration {
  readonly roomTheme?: DungeonRoomTheme;
  readonly roomPurposes?: readonly RoomPurpose[];
  readonly ritual?: boolean;
  readonly props: readonly Prop[];
  readonly density: Density;
  readonly preset: DecorationPreset;
  readonly scene?: DungeonScene;
  /** Present when the map includes a study. */
  readonly studySurface?: 1;
  readonly landmark?: DungeonLandmark;
  readonly furniture?: DungeonFurniture;
  readonly revision: number;
}

export interface ForestDecoration {
  readonly fallenTree?: true;
  /** Current forest surface artwork. */
  readonly forestSurface?: 1;
  readonly props: readonly Prop[];
  readonly density: Density;
  readonly character: ForestCharacter;
  readonly scene?: ForestScene;
  readonly landmark?: ForestLandmark;
  readonly revision: number;
}

export interface ForestLayout {
  readonly tiles: readonly boolean[];
  readonly route: readonly number[];
  readonly pathStart: Point;
  readonly pathEnd: Point;
}

export interface CavernLayout extends ForestLayout {
  readonly encounter: TileArea;
}

export interface Cavern {
  readonly objectEdits?: never;
  readonly type: 'cavern';
  readonly version: string;
  readonly seed: string;
  readonly layout: CavernLayout;
  readonly decoration: {
    readonly props: readonly Prop[];
    readonly density: Density;
    readonly character: CavernCharacter;
    readonly revision: number;
    readonly crystalGrotto?: true;
    readonly shallowPool?: true;
    readonly deepPool?: true;
  };
  readonly surfaceSeed: number;
}

export interface Dungeon {
  /** Authored documents are deliberately excluded from generator inputs. */
  readonly objectEdits?: never;
  readonly doorStates?: never;
  readonly type: 'dungeon';
  readonly version: string;
  readonly seed: string;
  readonly layout: Layout;
  readonly decoration: Decoration;
  readonly surfaceSeed: number;
}

export interface ForestClearing {
  /** Authored documents are deliberately excluded from generator inputs. */
  readonly objectEdits?: never;
  readonly type: 'forest';
  readonly version: string;
  readonly seed: string;
  readonly layout: ForestLayout;
  readonly decoration: ForestDecoration;
  readonly surfaceSeed: number;
}

export type GeneratedMap = Dungeon | ForestClearing | RuinedCourtyard | Tower | Cavern;

export type { MapDocument, DungeonDocument, EditableMapDocument } from './object-editor/document';

export type GenerationResult =
  { readonly ok: true; readonly map: Dungeon } | { readonly ok: false; readonly error: string };

export type ForestGenerationResult =
  | { readonly ok: true; readonly map: ForestClearing }
  | { readonly ok: false; readonly error: string };

export type CavernGenerationResult =
  { readonly ok: true; readonly map: Cavern } | { readonly ok: false; readonly error: string };

export const indexOf = (x: number, y: number): number => y * WIDTH + x;

export function isTilePosition(x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT;
}

export function isFloor(layout: Pick<Layout, 'tiles'>, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT && layout.tiles[indexOf(x, y)] === true;
}

export function isWalkable(layout: Pick<ForestLayout, 'tiles'>, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT && layout.tiles[indexOf(x, y)] === true;
}

export function contains(room: Room, point: Point): boolean {
  return (
    point.x >= room.x &&
    point.y >= room.y &&
    point.x < room.x + room.width &&
    point.y < room.y + room.height
  );
}

export function isBlockingProp(kind: PropKind): boolean {
  const shared = sharedPropDefinition(kind);
  if (shared) return shared.blocking;
  return (
    kind === 'ritual_altar' ||
    kind === 'rubble' ||
    kind === 'sarcophagus' ||
    kind === 'broken_column' ||
    kind === 'abandoned_brazier' ||
    kind === 'boulder' ||
    kind === 'stalagmite' ||
    kind === 'crystal_grotto' ||
    kind === 'deep_pool' ||
    kind === 'tent' ||
    kind === 'supply_bundle' ||
    kind === 'dining_table' ||
    kind === 'weathered_statue' ||
    kind === 'standing_stone' ||
    kind === 'dry_fountain' ||
    kind === 'telescope' ||
    kind === 'star_chart_table' ||
    kind === 'instrument_cabinet' ||
    kind === 'fallen_trunk' ||
    kind === 'fallen_roots' ||
    kind === 'collapsed_wagon' ||
    kind === 'spilled_crate' ||
    kind === 'stone_well' ||
    kind === 'market_stall' ||
    kind === 'market_crate' ||
    kind === 'market_barrel' ||
    kind === 'cauldron'
  );
}

export function center(room: Room): Point {
  return { x: room.x + Math.floor(room.width / 2), y: room.y + Math.floor(room.height / 2) };
}

export function mapDimensions(map: MapDocument): { width: number; height: number } {
  switch (map.type) {
    case 'tower':
      return { width: map.layout.width, height: map.layout.height };
    case 'dungeon':
    case 'forest':
    case 'courtyard':
    case 'cavern':
      return { width: WIDTH, height: HEIGHT };
    default:
      return assertNever(map);
  }
}
