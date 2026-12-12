import { drawObjectLayerIndicators } from './dungeon-layer-indicators';
import { assertNever } from '../engine/model';
import type { MapDocument } from '../engine/model';
import type { DrawingContext } from './drawing-context';
import type { RenderOptions } from './render-options';
import { MAP_RENDERERS } from './map-renderers';

export function renderMap(ctx: DrawingContext, map: MapDocument, options: RenderOptions): void {
  switch (map.type) {
    case 'tower':
      MAP_RENDERERS.tower(ctx, map, options);
      break;
    case 'dungeon':
      MAP_RENDERERS.dungeon(ctx, map, options);
      break;
    case 'forest':
      MAP_RENDERERS.forest(ctx, map, options);
      break;
    case 'courtyard':
      MAP_RENDERERS.courtyard(ctx, map, options);
      break;
    case 'cavern':
      MAP_RENDERERS.cavern(ctx, map, options);
      break;
    default:
      assertNever(map);
  }
  if (options.showLayerIndicators)
    drawObjectLayerIndicators(ctx, map, options.pixelsPerTile, options.showSecrets);
}
