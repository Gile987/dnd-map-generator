import { parseTowerEdits } from '../engine/object-editor/parse-tower-edits';
import { parseForestEdits } from '../engine/object-editor/parse-forest-edits';
import { parseCourtyardEdits } from '../engine/object-editor/parse-courtyard-edits';
import { parseCavernEdits } from '../engine/object-editor/parse-cavern-edits';
import { parseDoorStates, withDoorStates } from '../engine/dungeon-doors';
import { parseDungeonEdits } from '../engine/object-editor/parse-edits';
import type { MapDocument } from '../engine/model';
import { isUsableTower } from '../engine/tower';
import {
  ALL_DENSITIES,
  GENERATOR_VERSION,
  DUNGEON_GENERATOR_VERSION,
  ALL_ROOM_THEMES,
  COURTYARD_GENERATOR_VERSION,
  ALL_COURTYARD_CHARACTERS,
  ALL_CAVERN_CHARACTERS,
  CAVERN_GENERATOR_VERSION,
  ALL_DUNGEON_SCENES,
  ALL_DUNGEON_FURNITURE,
  ALL_DUNGEON_LANDMARKS,
  ALL_FOREST_CHARACTERS,
  ALL_FOREST_SCENES,
  ALL_FOREST_LANDMARKS,
  ALL_PRESETS,
  ALL_PROP_KINDS,
  HEIGHT,
  ROOM_MAX,
  ROOM_MIN,
  WIDTH,
  isTilePosition,
} from '../engine/model';
import type { GeneratedMap } from '../engine/model';
import { validateDungeon } from '../engine/validation';
import { validateForest } from '../engine/forest-validation';
import { validateCourtyard } from '../engine/courtyard-validation';
import { validateCavern } from '../engine/cavern-validation';
import { isDetailRevision } from '../engine/decoration-revision';

export interface SaveVocabulary {
  readonly dungeonRoomLocks?: boolean;
  readonly cavernEditVersions?: readonly number[];
  readonly cavernCharacters?: readonly string[];
  readonly cavernCrystalGrottos?: readonly boolean[];
  readonly cavernShallowPools?: readonly boolean[];
  readonly cavernDeepPools?: readonly boolean[];
  readonly towerEditVersions?: readonly number[];
  readonly forestEditVersions?: readonly number[];
  readonly courtyardEditVersions?: readonly number[];
  readonly doorStateVersions?: readonly number[];
  readonly objectEditVersions?: readonly number[];
  readonly towerStairStyles?: readonly string[];
  readonly towerObservatoryFloors?: readonly number[];
  readonly towerLaboratoryFloors?: readonly number[];
  readonly forestFallenTrees?: readonly boolean[];
  readonly forestSurfaces?: readonly number[];
  readonly mapTypes: readonly string[];
  readonly densities: readonly string[];
  readonly presets: readonly string[];
  readonly forestCharacters: readonly string[];
  readonly forestLandmarks?: readonly string[];
  readonly forestScenes?: readonly string[];
  readonly dungeonRoomThemes?: readonly string[];
  readonly dungeonFurniture?: readonly string[];
  readonly propFootprints?: Readonly<
    Record<
      string,
      {
        readonly width: number;
        readonly height: number;
        readonly rotations: readonly number[];
        readonly sizes?: readonly { readonly width: number; readonly height: number }[];
      }
    >
  >;
  readonly dungeonLandmarks?: readonly string[];
  readonly dungeonRituals?: readonly boolean[];
  readonly dungeonScenes?: readonly string[];
  readonly studySurfaces?: readonly number[];
  readonly courtyardWagons?: readonly boolean[];
  readonly courtyardWells?: readonly boolean[];
  readonly courtyardMarkets?: readonly boolean[];
  readonly courtyardFountains?: readonly boolean[];
  readonly courtyardCharacters?: readonly string[];
  readonly propKinds: readonly string[];
}

export function mapUsesVocabulary(map: unknown, vocabulary: SaveVocabulary): boolean {
  if (!isObject(map) || !isObject(map['decoration'])) return false;
  if ('objectEdits' in map || 'doorStates' in map) return false;
  const decoration = map['decoration'];
  const type = map['type'];
  if (typeof type !== 'string' || !vocabulary.mapTypes.includes(type)) return false;
  if (
    decoration['wagon'] !== undefined &&
    (type !== 'courtyard' ||
      typeof decoration['wagon'] !== 'boolean' ||
      !vocabulary.courtyardWagons?.includes(decoration['wagon']))
  )
    return false;
  if (
    decoration['well'] !== undefined &&
    (type !== 'courtyard' ||
      typeof decoration['well'] !== 'boolean' ||
      !vocabulary.courtyardWells?.includes(decoration['well']))
  )
    return false;
  if (
    decoration['market'] !== undefined &&
    (type !== 'courtyard' ||
      typeof decoration['market'] !== 'boolean' ||
      !vocabulary.courtyardMarkets?.includes(decoration['market']))
  )
    return false;
  if ('brazier' in decoration) return false;
  if (
    decoration['fallenTree'] !== undefined &&
    (type !== 'forest' ||
      typeof decoration['fallenTree'] !== 'boolean' ||
      !vocabulary.forestFallenTrees?.includes(decoration['fallenTree']))
  )
    return false;
  const layout = map['layout'];
  if (
    isObject(layout) &&
    layout['stairStyle'] !== undefined &&
    (type !== 'tower' ||
      typeof layout['stairStyle'] !== 'string' ||
      !vocabulary.towerStairStyles?.includes(layout['stairStyle']))
  )
    return false;
  if (
    decoration['observatoryFloor'] !== undefined &&
    (type !== 'tower' ||
      typeof decoration['observatoryFloor'] !== 'number' ||
      !vocabulary.towerObservatoryFloors?.includes(decoration['observatoryFloor']))
  )
    return false;
  if (
    decoration['laboratoryFloor'] !== undefined &&
    (type !== 'tower' ||
      typeof decoration['laboratoryFloor'] !== 'number' ||
      !vocabulary.towerLaboratoryFloors?.includes(decoration['laboratoryFloor']))
  )
    return false;
  if (
    decoration['forestSurface'] !== undefined &&
    (type !== 'forest' ||
      typeof decoration['forestSurface'] !== 'number' ||
      !vocabulary.forestSurfaces?.includes(decoration['forestSurface']))
  )
    return false;
  if (
    decoration['ritual'] !== undefined &&
    (type !== 'dungeon' ||
      typeof decoration['ritual'] !== 'boolean' ||
      !vocabulary.dungeonRituals?.includes(decoration['ritual']))
  )
    return false;
  if (
    decoration['studySurface'] !== undefined &&
    (type !== 'dungeon' ||
      decoration['scene'] !== 'Forgotten study' ||
      typeof decoration['studySurface'] !== 'number' ||
      !vocabulary.studySurfaces?.includes(decoration['studySurface']))
  )
    return false;
  if (
    typeof decoration['density'] !== 'string' ||
    !vocabulary.densities.includes(decoration['density'])
  )
    return false;
  if (
    type !== 'dungeon' &&
    (decoration['roomTheme'] !== undefined || decoration['roomPurposes'] !== undefined)
  )
    return false;
  if (type === 'dungeon') {
    if (
      decoration['roomTheme'] !== undefined &&
      (typeof decoration['roomTheme'] !== 'string' ||
        !vocabulary.dungeonRoomThemes?.includes(decoration['roomTheme']))
    )
      return false;
    if (
      decoration['furniture'] !== undefined &&
      (typeof decoration['furniture'] !== 'string' ||
        !vocabulary.dungeonFurniture?.includes(decoration['furniture']))
    )
      return false;
    if (
      decoration['landmark'] !== undefined &&
      (typeof decoration['landmark'] !== 'string' ||
        !vocabulary.dungeonLandmarks?.includes(decoration['landmark']))
    )
      return false;
    if (
      decoration['scene'] !== undefined &&
      (typeof decoration['scene'] !== 'string' ||
        !vocabulary.dungeonScenes?.includes(decoration['scene']))
    )
      return false;
    if (
      typeof decoration['preset'] !== 'string' ||
      !vocabulary.presets.includes(decoration['preset'])
    )
      return false;
  }
  if (type === 'forest') {
    if (
      decoration['landmark'] !== undefined &&
      (typeof decoration['landmark'] !== 'string' ||
        !vocabulary.forestLandmarks?.includes(decoration['landmark']))
    )
      return false;
    if (
      decoration['scene'] !== undefined &&
      (typeof decoration['scene'] !== 'string' ||
        !vocabulary.forestScenes?.includes(decoration['scene']))
    )
      return false;
    if (
      typeof decoration['character'] !== 'string' ||
      !vocabulary.forestCharacters.includes(decoration['character'])
    )
      return false;
  }
  if (
    type === 'cavern' &&
    (typeof decoration['character'] !== 'string' ||
      !vocabulary.cavernCharacters?.includes(decoration['character']))
  )
    return false;
  for (const [field, allowed] of [
    ['crystalGrotto', vocabulary.cavernCrystalGrottos],
    ['shallowPool', vocabulary.cavernShallowPools],
    ['deepPool', vocabulary.cavernDeepPools],
  ] as const)
    if (
      decoration[field] !== undefined &&
      (type !== 'cavern' ||
        typeof decoration[field] !== 'boolean' ||
        !allowed?.includes(decoration[field]))
    )
      return false;
  if (
    type === 'courtyard' &&
    (typeof decoration['fountain'] !== 'boolean' ||
      !vocabulary.courtyardFountains?.includes(decoration['fountain']))
  )
    return false;
  if (
    type === 'courtyard' &&
    (typeof decoration['character'] !== 'string' ||
      !vocabulary.courtyardCharacters?.includes(decoration['character']))
  )
    return false;
  if (Array.isArray(decoration['props'])) {
    for (const prop of decoration['props']) {
      if (
        !isObject(prop) ||
        'artRotation' in prop ||
        typeof prop['kind'] !== 'string' ||
        !vocabulary.propKinds.includes(prop['kind'])
      )
        return false;
      if (prop['footprint'] !== undefined || prop['rotation'] !== undefined) {
        const spec = vocabulary.propFootprints?.[prop['kind']];
        const footprint = prop['footprint'];
        if (
          !spec ||
          !isObject(footprint) ||
          !(spec.sizes ?? [spec]).some(
            (size) => footprint['width'] === size.width && footprint['height'] === size.height,
          ) ||
          typeof prop['rotation'] !== 'number' ||
          !spec.rotations.includes(prop['rotation'])
        )
          return false;
      }
    }
  }
  return true;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isIn(value: string, list: readonly string[]): boolean {
  return list.includes(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isPoint(value: unknown): boolean {
  return (
    isObject(value) &&
    isFiniteNumber(value['x']) &&
    isFiniteNumber(value['y']) &&
    isTilePosition(value['x'], value['y'])
  );
}

function isUnitFraction(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 1;
}

function isProp(value: unknown): boolean {
  if (!isObject(value)) return false;
  return (
    isPoint(value) &&
    typeof value['kind'] === 'string' &&
    isIn(value['kind'], ALL_PROP_KINDS) &&
    typeof value['blocking'] === 'boolean' &&
    isUnitFraction(value['variation']) &&
    (value['footprint'] === undefined ||
      (isObject(value['footprint']) &&
        isNonNegativeInt(value['footprint']['width']) &&
        isNonNegativeInt(value['footprint']['height']))) &&
    (value['rotation'] === undefined ||
      (typeof value['rotation'] === 'number' && [0, 1, 2, 3].includes(value['rotation'])))
  );
}

function isRoom(value: unknown): boolean {
  return (
    isObject(value) &&
    isNonNegativeInt(value['id']) &&
    isNonNegativeInt(value['x']) &&
    isNonNegativeInt(value['y']) &&
    isNonNegativeInt(value['width']) &&
    isNonNegativeInt(value['height'])
  );
}

function isConnection(value: unknown): boolean {
  return (
    isObject(value) &&
    isNonNegativeInt(value['from']) &&
    isNonNegativeInt(value['to']) &&
    (value['bend'] === 'horizontal' || value['bend'] === 'vertical')
  );
}

function isThreshold(value: unknown): boolean {
  return (
    isObject(value) &&
    isNonNegativeInt(value['x']) &&
    isNonNegativeInt(value['y']) &&
    (value['axis'] === 'horizontal' || value['axis'] === 'vertical') &&
    value['span'] === 2 &&
    isNonNegativeInt(value['roomId'])
  );
}

function isLandmark(value: unknown): boolean {
  return (
    isObject(value) &&
    isNonNegativeInt(value['x']) &&
    isNonNegativeInt(value['y']) &&
    isNonNegativeInt(value['roomId'])
  );
}

function isTileField(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === WIDTH * HEIGHT &&
    value.every((tile) => typeof tile === 'boolean')
  );
}

function isDungeonLayout(value: unknown): boolean {
  if (!isObject(value)) return false;
  const { tiles, rooms, connections, thresholds, entrance, objective } = value;
  return (
    isTileField(tiles) &&
    Array.isArray(rooms) &&
    rooms.length >= ROOM_MIN &&
    rooms.length <= ROOM_MAX &&
    rooms.every(isRoom) &&
    Array.isArray(connections) &&
    connections.length <= ROOM_MAX &&
    connections.every(isConnection) &&
    Array.isArray(thresholds) &&
    thresholds.length <= WIDTH * HEIGHT * 2 &&
    thresholds.every(isThreshold) &&
    isLandmark(entrance) &&
    isLandmark(objective)
  );
}

function isForestLayout(value: unknown): boolean {
  if (!isObject(value)) return false;
  const { tiles, route, pathStart, pathEnd } = value;
  return (
    isTileField(tiles) &&
    Array.isArray(route) &&
    route.length <= WIDTH * HEIGHT &&
    route.every((tile) => isNonNegativeInt(tile) && tile < WIDTH * HEIGHT) &&
    isPoint(pathStart) &&
    isPoint(pathEnd)
  );
}

function isCavernLayout(value: unknown): boolean {
  return isForestLayout(value) && isObject(value) && isArea(value['encounter']);
}

function isArea(value: unknown): boolean {
  return (
    isPoint(value) &&
    isObject(value) &&
    isNonNegativeInt(value['width']) &&
    isNonNegativeInt(value['height']) &&
    value['width'] > 0 &&
    value['width'] <= WIDTH &&
    value['height'] > 0 &&
    value['height'] <= HEIGHT
  );
}

function isCourtyardLayout(value: unknown): boolean {
  return (
    isObject(value) &&
    isTileField(value['tiles']) &&
    isArea(value['bounds']) &&
    isArea(value['encounter']) &&
    Array.isArray(value['approaches']) &&
    value['approaches'].length === 4 &&
    value['approaches'].every(isPoint)
  );
}

function isDecorationBase(value: unknown): boolean {
  if (!isObject(value)) return false;
  const { props, density, revision } = value;
  return (
    Array.isArray(props) &&
    props.length <= WIDTH * HEIGHT * 2 &&
    props.every(isProp) &&
    typeof density === 'string' &&
    isIn(density, ALL_DENSITIES) &&
    isDetailRevision(revision)
  );
}

function isDungeonDecoration(value: unknown): boolean {
  return (
    isDecorationBase(value) &&
    isObject(value) &&
    (value['roomTheme'] === undefined ||
      (typeof value['roomTheme'] === 'string' && isIn(value['roomTheme'], ALL_ROOM_THEMES))) &&
    (value['roomPurposes'] === undefined ||
      (Array.isArray(value['roomPurposes']) &&
        value['roomPurposes'].length <= 8 &&
        value['roomPurposes'].every(
          (room: unknown) =>
            isObject(room) &&
            isNonNegativeInt(room['roomId']) &&
            (room['purpose'] === 'Barracks' || room['purpose'] === 'Storeroom'),
        ))) &&
    (value['ritual'] === undefined || typeof value['ritual'] === 'boolean') &&
    typeof value['preset'] === 'string' &&
    isIn(value['preset'], ALL_PRESETS) &&
    (value['furniture'] === undefined ||
      (typeof value['furniture'] === 'string' &&
        isIn(value['furniture'], ALL_DUNGEON_FURNITURE))) &&
    (value['landmark'] === undefined ||
      (typeof value['landmark'] === 'string' && isIn(value['landmark'], ALL_DUNGEON_LANDMARKS))) &&
    (value['scene'] === undefined ||
      (typeof value['scene'] === 'string' && isIn(value['scene'], ALL_DUNGEON_SCENES))) &&
    (value['scene'] === 'Forgotten study'
      ? value['studySurface'] === 1
      : value['studySurface'] === undefined)
  );
}

function isForestDecoration(value: unknown): boolean {
  return (
    isObject(value) &&
    isDecorationBase(value) &&
    value['forestSurface'] === 1 &&
    typeof value['character'] === 'string' &&
    isIn(value['character'], ALL_FOREST_CHARACTERS) &&
    (value['landmark'] === undefined ||
      (typeof value['landmark'] === 'string' && isIn(value['landmark'], ALL_FOREST_LANDMARKS))) &&
    (value['scene'] === undefined ||
      (typeof value['scene'] === 'string' && isIn(value['scene'], ALL_FOREST_SCENES)))
  );
}

function isCavernDecoration(value: unknown): boolean {
  return (
    isObject(value) &&
    isDecorationBase(value) &&
    typeof value['character'] === 'string' &&
    isIn(value['character'], ALL_CAVERN_CHARACTERS) &&
    (value['crystalGrotto'] === undefined || value['crystalGrotto'] === true) &&
    (value['shallowPool'] === undefined || value['shallowPool'] === true) &&
    (value['deepPool'] === undefined || value['deepPool'] === true)
  );
}

function isGeneratedMap(value: unknown): value is GeneratedMap {
  if (!isObject(value)) return false;
  const { type, version, seed, surfaceSeed, layout, decoration } = value;
  if (type !== 'dungeon' && type !== 'forest' && type !== 'courtyard' && type !== 'cavern')
    return false;
  if (
    version !==
    (type === 'cavern'
      ? CAVERN_GENERATOR_VERSION
      : type === 'courtyard'
        ? COURTYARD_GENERATOR_VERSION
        : type === 'dungeon'
          ? DUNGEON_GENERATOR_VERSION
          : GENERATOR_VERSION)
  )
    return false;
  if (typeof seed !== 'string' || !seed || seed !== seed.trim() || seed.length > 64) return false;
  if (!isFiniteNumber(surfaceSeed)) return false;
  if (!isObject(layout) || !isObject(decoration)) return false;
  if (decoration['laboratoryFloor'] !== undefined || decoration['observatoryFloor'] !== undefined)
    return false;
  if (
    type !== 'forest' &&
    (decoration['forestSurface'] !== undefined || decoration['fallenTree'] !== undefined)
  )
    return false;
  if (
    type !== 'dungeon' &&
    (decoration['studySurface'] !== undefined ||
      decoration['ritual'] !== undefined ||
      decoration['roomTheme'] !== undefined ||
      decoration['roomPurposes'] !== undefined)
  )
    return false;
  if (type !== 'courtyard' && decoration['wagon'] !== undefined) return false;
  if (type !== 'courtyard' && decoration['well'] !== undefined) return false;
  if (type !== 'courtyard' && decoration['market'] !== undefined) return false;
  if (type !== 'courtyard' && decoration['brazier'] !== undefined) return false;
  if (type === 'dungeon') return isDungeonLayout(layout) && isDungeonDecoration(decoration);
  if (type === 'courtyard')
    return (
      isCourtyardLayout(layout) &&
      isDecorationBase(decoration) &&
      typeof decoration['fountain'] === 'boolean' &&
      isObject(decoration) &&
      typeof decoration['character'] === 'string' &&
      isIn(decoration['character'], ALL_COURTYARD_CHARACTERS)
    );
  if (type === 'cavern') return isCavernLayout(layout) && isCavernDecoration(decoration);
  return isForestLayout(layout) && isForestDecoration(decoration);
}

function validateMap(map: GeneratedMap): string | undefined {
  if (map.type === 'tower') return isUsableTower(map) ? undefined : 'Invalid tower.';
  if (map.type === 'courtyard') return validateCourtyard(map);
  if (map.type === 'cavern') return validateCavern(map);
  return map.type === 'dungeon' ? validateDungeon(map) : validateForest(map);
}

export function isUsableMap(value: unknown): value is GeneratedMap {
  if (isObject(value) && ('objectEdits' in value || 'doorStates' in value)) return false;
  if (isObject(value) && value['type'] === 'tower') return isUsableTower(value);
  if (!isGeneratedMap(value)) return false;
  try {
    return validateMap(value) === undefined;
  } catch {
    return false;
  }
}

export function parseSavedMapBody(
  map: unknown,
  vocabulary: SaveVocabulary,
): MapDocument | undefined {
  if (isObject(map) && 'doorStates' in map) {
    if (map['type'] !== 'dungeon' || !vocabulary.doorStateVersions?.includes(1)) return undefined;
    const { doorStates, ...rest } = map;
    const parsed = parseSavedMapBody(rest, vocabulary);
    if (!parsed || parsed.type !== 'dungeon') return undefined;
    const states = parseDoorStates(parsed.layout, doorStates);
    return states ? withDoorStates(parsed, states) : undefined;
  }
  if (isObject(map) && 'objectEdits' in map) {
    if (
      map['type'] === 'courtyard' ||
      map['type'] === 'forest' ||
      map['type'] === 'tower' ||
      map['type'] === 'cavern'
    ) {
      const versions =
        map['type'] === 'tower'
          ? vocabulary.towerEditVersions
          : map['type'] === 'cavern'
            ? vocabulary.cavernEditVersions
            : map['type'] === 'forest'
              ? vocabulary.forestEditVersions
              : vocabulary.courtyardEditVersions;
      if (
        !isObject(map['objectEdits']) ||
        typeof map['objectEdits']['version'] !== 'number' ||
        !versions?.includes(map['objectEdits']['version'])
      )
        return undefined;
      const { objectEdits, ...base } = map;
      const parsed = parseSavedMapBody(base, vocabulary);
      if (parsed?.type === 'tower' && !parsed.objectEdits)
        return parseTowerEdits(parsed, objectEdits);
      if (parsed?.type === 'forest' && !parsed.objectEdits)
        return parseForestEdits(parsed, objectEdits);
      if (parsed?.type === 'cavern' && !parsed.objectEdits)
        return parseCavernEdits(parsed, objectEdits, vocabulary.propKinds);
      return parsed?.type === 'courtyard' && !parsed.objectEdits
        ? parseCourtyardEdits(parsed, objectEdits, vocabulary.propKinds)
        : undefined;
    }
    if (
      map['type'] !== 'dungeon' ||
      !isObject(map['objectEdits']) ||
      typeof map['objectEdits']['version'] !== 'number' ||
      !vocabulary.objectEditVersions?.includes(map['objectEdits']['version'])
    )
      return undefined;
    const { objectEdits, ...base } = map;
    const parsedBase = parseSavedMapBody(base, vocabulary);
    if (
      !parsedBase ||
      parsedBase.type !== 'dungeon' ||
      parsedBase.objectEdits ||
      parsedBase.doorStates
    )
      return undefined;
    if ('lockedRooms' in objectEdits && vocabulary.dungeonRoomLocks !== true) return undefined;
    return parseDungeonEdits(parsedBase, objectEdits);
  }
  if (!isUsableMap(map) || !mapUsesVocabulary(map, vocabulary)) return undefined;
  return map;
}
