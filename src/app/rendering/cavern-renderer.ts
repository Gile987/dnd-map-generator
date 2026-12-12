import type { CavernDrawing } from '../engine/object-editor/cavern-document';
import { orderedObjects } from '../engine/object-editor/drawing-order';
import { isCavernSurface } from '../engine/object-editor/cavern-catalog';
import { HEIGHT, WIDTH, indexOf } from '../engine/model';
import type { CavernCharacter } from '../engine/model';
import { Random, deriveSeed } from '../engine/random';
import type { DrawingContext } from './drawing-context';
import type { RenderOptions } from './render-options';
import { boundaryLoops, traceBoundaries } from './boundaries';
import { drawGrid } from './drawing-primitives';
import { drawEditorProp } from './editor-prop';

const palette: Readonly<
  Record<
    CavernCharacter,
    {
      rock: string;
      floor: readonly [number, number, number];
      rim: string;
      glow: string;
      grid: string;
    }
  >
> = {
  Limestone: {
    rock: '#11151a',
    floor: [103, 106, 100],
    rim: '#9da9aa',
    glow: '#c7c6b8',
    grid: '#d4ded625',
  },
  Fungal: {
    rock: '#101923',
    floor: [62, 81, 83],
    rim: '#77b9b8',
    glow: '#5dd7d0',
    grid: '#8ce9e329',
  },
};

export function renderCavern(
  ctx: DrawingContext,
  map: CavernDrawing,
  options: RenderOptions,
): void {
  const colors = palette[map.decoration.character];
  ctx.save();
  ctx.setTransform(options.pixelsPerTile, 0, 0, options.pixelsPerTile, 0, 0);
  ctx.fillStyle = colors.rock;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const random = new Random(deriveSeed(map.surfaceSeed, x, y));
      const floor = map.layout.tiles[indexOf(x, y)];
      if (floor) {
        const tone = random.int(-8, 8);
        const [r, g, b] = colors.floor;
        ctx.fillStyle = `rgb(${r + tone} ${g + tone} ${b + tone})`;
        ctx.fillRect(x, y, 1, 1);
        ctx.fillStyle = map.decoration.character === 'Fungal' ? '#5ad5c614' : '#ded6b013';
        if (random.next() < 0.48)
          ctx.fillRect(x + random.next() * 0.7, y + random.next() * 0.7, 0.25, 0.08);
        if (random.next() < 0.16) {
          ctx.strokeStyle = '#171e2780';
          ctx.lineWidth = 0.022;
          ctx.beginPath();
          ctx.moveTo(x + 0.18, y + 0.26);
          ctx.lineTo(x + 0.53, y + 0.42);
          ctx.lineTo(x + 0.7, y + 0.32);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = random.next() < 0.5 ? '#ffffff05' : '#00000017';
        ctx.fillRect(x + random.next() * 0.5, y + random.next() * 0.5, 0.35, 0.26);
      }
    }
  }

  const loops = boundaryLoops(map.layout);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.save();
  ctx.translate(0.13, 0.18);
  traceBoundaries(ctx, loops);
  ctx.strokeStyle = '#05080bcc';
  ctx.lineWidth = 0.62;
  ctx.stroke();
  ctx.restore();
  traceBoundaries(ctx, loops);
  ctx.strokeStyle = '#303841';
  ctx.lineWidth = 0.42;
  ctx.stroke();
  traceBoundaries(ctx, loops);
  ctx.strokeStyle = colors.rim;
  ctx.lineWidth = 0.1;
  ctx.stroke();

  const items =
    map.objectEdits === 'resolved'
      ? orderedObjects(map.instances, map.order)
      : [
          ...map.decoration.props.filter((prop) => isCavernSurface(prop.kind)),
          ...map.decoration.props.filter((prop) => !isCavernSurface(prop.kind)),
        ].map((prop, i) => ({ id: `draw-${i}`, prop }));
  for (const item of items) drawEditorProp(ctx, item.prop, map);
  if (map.decoration.character === 'Fungal') {
    for (const item of items.filter((item) => item.prop.kind === 'mushroom')) {
      ctx.strokeStyle = colors.glow + '36';
      ctx.lineWidth = 0.16;
      ctx.beginPath();
      ctx.arc(item.prop.x + 0.5, item.prop.y + 0.4, 0.34, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (options.grid) drawGrid(ctx, colors.grid, options.gridOpacity);
  ctx.restore();
}
