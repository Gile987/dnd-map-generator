import { shrinePalette } from './ruined-shrine';
import type { TowerDrawing } from '../engine/object-editor/tower-document';
import type { CavernDrawing } from '../engine/object-editor/cavern-document';
import { drawRitualCandles } from './ritual-props';
import type { ForestDrawing } from '../engine/object-editor/forest-document';
import { FOREST_PALETTES } from './forest-palette';
import type { Prop } from '../engine/model';
import type { DungeonDrawing } from '../engine/object-editor/document';
import type { CourtyardDrawing } from '../engine/object-editor/courtyard-document';
import type { DrawingContext } from './drawing-context';
import { drawDungeonProp } from './dungeon-prop-layer';
import { drawProp } from './props';
import { drawCaveMushroom } from './cavern-props';

export type EditorDrawing =
  DungeonDrawing | CourtyardDrawing | ForestDrawing | TowerDrawing | CavernDrawing;
/** Accepted artwork and placement ghosts use exactly the same anchors and scale. */
export function drawEditorProp(ctx: DrawingContext, prop: Prop, map: EditorDrawing): void {
  if (map.type === 'dungeon') return drawDungeonProp(ctx, prop, map);
  if (map.type === 'cavern' && prop.kind === 'mushroom')
    return drawCaveMushroom(ctx, prop, map.decoration.character);
  const palette = map.type === 'forest' ? FOREST_PALETTES[map.decoration.character] : undefined;
  const courtyard = map.type === 'courtyard' ? map.decoration.character : undefined;
  const shrine = shrinePalette(
    undefined,
    map.type === 'forest' ? map.decoration.character : undefined,
    courtyard,
  );
  const turn = map.objectEdits === 'resolved' ? map.artTurns.get(prop) : undefined;
  if (turn && map.type === 'tower' && prop.kind === 'ritual_candles') {
    ctx.save();
    ctx.translate(prop.x + 0.5, prop.y + 0.5);
    ctx.lineWidth = 0.025;
    drawRitualCandles(ctx, prop, turn);
    ctx.restore();
    return;
  }
  if (!turn) return drawProp(ctx, prop, palette, courtyard, undefined, shrine);
  ctx.save();
  ctx.translate(prop.x + 0.5, prop.y + 0.5);
  ctx.rotate((turn * Math.PI) / 2);
  ctx.translate(-prop.x - 0.5, -prop.y - 0.5);
  drawProp(ctx, prop, palette, courtyard, undefined, shrine);
  ctx.restore();
}
