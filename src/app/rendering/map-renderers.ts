import type { MapDocument, MapType } from '../engine/model';
import { resolveDungeon } from '../engine/object-editor/document';
import { resolveForest } from '../engine/object-editor/forest-document';
import { resolveCourtyard } from '../engine/object-editor/courtyard-document';
import { resolveTower } from '../engine/object-editor/tower-document';
import { resolveCavern } from '../engine/object-editor/cavern-document';
import { renderDungeon } from './dungeon-renderer';
import { renderForest } from './forest-renderer';
import { renderCourtyard } from './courtyard-renderer';
import { renderTower } from './tower-renderer';
import { renderCavern } from './cavern-renderer';
import type { DrawingContext } from './drawing-context';
import type { RenderOptions } from './render-options';

type DocumentFor<K extends MapType> = Extract<MapDocument, { type: K }>;
type MapRenderer<K extends MapType> = (
  context: DrawingContext,
  map: DocumentFor<K>,
  options: RenderOptions,
) => void;

/** Map artwork and authored-object resolution stay paired for every supported type. */
export const MAP_RENDERERS = {
  dungeon: (context, map, options) => renderDungeon(context, resolveDungeon(map), options),
  forest: (context, map, options) => renderForest(context, resolveForest(map), options),
  courtyard: (context, map, options) => renderCourtyard(context, resolveCourtyard(map), options),
  tower: (context, map, options) => renderTower(context, resolveTower(map), options),
  cavern: (context, map, options) => renderCavern(context, resolveCavern(map), options),
} satisfies { readonly [K in MapType]: MapRenderer<K> };
