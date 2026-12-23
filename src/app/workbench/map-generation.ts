import { assertNever } from '../engine/model';
import type { MapType } from '../engine/model';
import { dungeonBase } from '../engine/object-editor/document';
import { forestBase } from '../engine/object-editor/forest-document';
import { courtyardBase } from '../engine/object-editor/courtyard-document';
import { towerBase } from '../engine/object-editor/tower-document';
import { withDoorStates } from '../engine/dungeon-doors';
import { generateDungeon } from '../engine/generate';
import { changeDensity, changePreset, changeDungeonAppearance } from '../engine/decoration';
import {
  generateForestClearing,
  changeForestAppearance,
  changeForestDensity,
  changeForestCharacter,
} from '../engine/forest-generate';
import { generateCourtyard, changeCourtyardAppearance } from '../engine/courtyard-generate';
import { generateTower, changeTowerAppearance } from '../engine/tower';
import { generateCavern, changeCavernAppearance } from '../engine/cavern-generate';
import { cavernBase } from '../engine/object-editor/cavern-document';
import type { MapCollection } from './map-settings';
import type { ParsedDraft } from './settings-draft';

type AcceptedDraft<K extends MapType> = Extract<ParsedDraft, { ok: true; type: K }>;
type MapGenerationResult<K extends MapType> =
  | { readonly ok: true; readonly map: MapCollection[K] }
  | { readonly ok: false; readonly error: string };
type MapGenerator<K extends MapType> = (
  current: MapCollection[K],
  settings: AcceptedDraft<K>['settings'],
  layoutChanged: boolean,
) => MapGenerationResult<K>;

/** Map-specific generation and fit checks live together; the session commits a successful result. */
export const MAP_GENERATION = {
  dungeon: ((current, settings, layoutChanged) => {
    let map = dungeonBase(current);
    if (layoutChanged) {
      const result = generateDungeon(settings);
      if (!result.ok) return result;
      map = result.map;
    } else if (
      (settings.roomTheme ?? 'General rooms') !== 'General rooms' ||
      (map.decoration.roomTheme ?? 'General rooms') !== 'General rooms' ||
      settings.ritual ||
      map.decoration.ritual ||
      (settings.furniture ?? 'None') !== 'None' ||
      (map.decoration.furniture ?? 'None') !== 'None' ||
      (settings.landmark ?? 'None') !== 'None' ||
      (map.decoration.landmark ?? 'None') !== 'None' ||
      settings.scene === 'Forgotten study' ||
      map.decoration.scene === 'Forgotten study'
    ) {
      map = changeDungeonAppearance(map, settings);
    } else {
      if (settings.density !== map.decoration.density) map = changeDensity(map, settings.density);
      if (settings.preset !== map.decoration.preset) map = changePreset(map, settings.preset);
    }
    if ((map.decoration.roomTheme ?? 'General rooms') !== (settings.roomTheme ?? 'General rooms'))
      return {
        ok: false,
        error: 'That room-use theme could not be applied. Try another seed or fewer additions.',
      };
    if (map.decoration.density !== settings.density)
      return {
        ok: false,
        error: 'Those decoration settings could not be applied. Try another density.',
      };
    if (map.decoration.preset !== settings.preset)
      return {
        ok: false,
        error:
          'Those dungeon settings could not be applied. Try another seed or decoration density.',
      };
    if (Boolean(map.decoration.ritual) !== Boolean(settings.ritual))
      return {
        ok: false,
        error: 'That ritual site could not fit. Try another seed or fewer additions.',
      };
    if ((map.decoration.furniture ?? 'None') !== (settings.furniture ?? 'None'))
      return {
        ok: false,
        error: 'That table could not fit. Try another seed, density, or fewer features.',
      };
    if ((map.decoration.landmark ?? 'None') !== (settings.landmark ?? 'None'))
      return {
        ok: false,
        error: 'That statue could not fit. Try another seed or remove the study.',
      };
    if ((map.decoration.scene ?? 'None') !== (settings.scene ?? 'None'))
      return {
        ok: false,
        error: 'That study could not fit. Try another seed or decoration density.',
      };
    return { ok: true, map: layoutChanged ? map : withDoorStates(map, current.doorStates) };
  }) satisfies MapGenerator<'dungeon'>,
  forest: ((current, settings, layoutChanged) => {
    let map = forestBase(current);
    if (layoutChanged) {
      const result = generateForestClearing(settings);
      if (!result.ok) return result;
      map = result.map;
    } else if (
      (settings.landmark ?? 'None') !== 'None' ||
      (map.decoration.landmark ?? 'None') !== 'None' ||
      settings.fallenTree ||
      map.decoration.fallenTree ||
      settings.scene === 'Abandoned camp' ||
      map.decoration.scene === 'Abandoned camp'
    ) {
      map = changeForestAppearance(map, settings);
    } else {
      if (settings.density !== map.decoration.density)
        map = changeForestDensity(map, settings.density);
      if (settings.character !== map.decoration.character)
        map = changeForestCharacter(map, settings.character);
    }
    if (Boolean(map.decoration.fallenTree) !== Boolean(settings.fallenTree))
      return {
        ok: false,
        error: 'That fallen ancient tree could not fit. Try another seed or remove an addition.',
      };
    if (map.decoration.density !== settings.density)
      return {
        ok: false,
        error: 'Those decoration settings could not be applied. Try another density.',
      };
    if (map.decoration.character !== settings.character)
      return { ok: false, error: 'That forest character could not be applied. Try another seed.' };
    if ((map.decoration.landmark ?? 'None') !== (settings.landmark ?? 'None'))
      return {
        ok: false,
        error: 'That landmark could not fit. Try another seed or remove the camp.',
      };
    if ((map.decoration.scene ?? 'None') !== (settings.scene ?? 'None'))
      return { ok: false, error: 'That camp could not fit beside the path. Try another seed.' };
    return { ok: true, map };
  }) satisfies MapGenerator<'forest'>,
  courtyard: ((current, settings, layoutChanged) => {
    let map = courtyardBase(current);
    if (layoutChanged) {
      const result = generateCourtyard(settings);
      if (!result.ok) return result;
      map = result.map;
    } else map = changeCourtyardAppearance(map, settings);
    if (
      map.decoration.fountain !== settings.fountain ||
      Boolean(map.decoration.wagon) !== Boolean(settings.wagon) ||
      Boolean(map.decoration.well) !== Boolean(settings.well) ||
      Boolean(map.decoration.market) !== Boolean(settings.market) ||
      map.decoration.density !== settings.density
    )
      return {
        ok: false,
        error: 'Those courtyard additions could not fit. Try another seed or remove an addition.',
      };
    if (map.decoration.character !== settings.character)
      return {
        ok: false,
        error: 'That courtyard character could not be applied. Try another seed.',
      };
    return { ok: true, map };
  }) satisfies MapGenerator<'courtyard'>,
  tower: ((current, settings, layoutChanged) => {
    let map = towerBase(current);
    if (layoutChanged) {
      const result = generateTower(settings);
      if (!result.ok) return result;
      map = result.map;
    } else map = changeTowerAppearance(map, settings);
    if (map.decoration.observatoryFloor !== (settings.observatoryFloor ?? undefined))
      return {
        ok: false,
        error: 'Those tower additions could not fit. Try another floor or seed.',
      };
    if (map.decoration.laboratoryFloor !== (settings.laboratoryFloor ?? undefined))
      return {
        ok: false,
        error: 'That laboratory could not fit on that floor. Try another floor or seed.',
      };
    if (map.decoration.density !== settings.density)
      return {
        ok: false,
        error: 'Those decoration settings could not be applied. Try another density.',
      };
    return { ok: true, map };
  }) satisfies MapGenerator<'tower'>,
  cavern: ((current, settings, layoutChanged) => {
    const base = cavernBase(current);
    const result = layoutChanged
      ? generateCavern(settings)
      : { ok: true as const, map: changeCavernAppearance(base, settings) };
    if (!result.ok) return result;
    if (
      result.map.decoration.density !== settings.density ||
      result.map.decoration.character !== settings.character ||
      Boolean(result.map.decoration.crystalGrotto) !== Boolean(settings.crystalGrotto) ||
      Boolean(result.map.decoration.shallowPool) !== Boolean(settings.shallowPool) ||
      Boolean(result.map.decoration.deepPool) !== Boolean(settings.deepPool)
    )
      return { ok: false, error: 'Those cavern details could not fit. Try another seed.' };
    return result;
  }) satisfies MapGenerator<'cavern'>,
} satisfies { readonly [K in MapType]: MapGenerator<K> };

export function generateForDraft(
  maps: MapCollection,
  draft: AcceptedDraft<MapType>,
  layoutChanged: boolean,
): MapGenerationResult<MapType> {
  switch (draft.type) {
    case 'dungeon':
      return MAP_GENERATION.dungeon(maps.dungeon, draft.settings, layoutChanged);
    case 'forest':
      return MAP_GENERATION.forest(maps.forest, draft.settings, layoutChanged);
    case 'courtyard':
      return MAP_GENERATION.courtyard(maps.courtyard, draft.settings, layoutChanged);
    case 'tower':
      return MAP_GENERATION.tower(maps.tower, draft.settings, layoutChanged);
    case 'cavern':
      return MAP_GENERATION.cavern(maps.cavern, draft.settings, layoutChanged);
    default:
      return assertNever(draft);
  }
}
