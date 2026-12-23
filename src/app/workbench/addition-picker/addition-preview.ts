import { Directive, computed, input } from '@angular/core';
import type { LandmarkId } from '../../engine/landmark-catalog';
import { isBlockingProp } from '../../engine/model';
import type { Prop, PropKind } from '../../engine/model';
import { drawRitualFloor } from '../../rendering/ritual-props';
import { drawProp } from '../../rendering/props';

export type AdditionId =
  | LandmarkId
  | 'ritual-site'
  | 'forgotten-study'
  | 'abandoned-camp'
  | 'dining-table'
  | 'dry-fountain'
  | 'stone-well'
  | 'alchemist-laboratory'
  | 'tower-observatory'
  | 'collapsed-wagon'
  | 'ruined-market'
  | 'fallen-ancient-tree'
  | 'crystal-grotto'
  | 'shallow-pool'
  | 'deep-pool';

function prop(kind: PropKind, x: number, y: number, variation = 0.3): Prop {
  return { kind, x, y, variation, blocking: isBlockingProp(kind) };
}

// Illustrations reuse the actual prop artwork without generating or changing a map.
const illustrations: Readonly<
  Record<
    AdditionId,
    { width: number; height: number; forest?: boolean; cavern?: boolean; props: readonly Prop[] }
  >
> = {
  'crystal-grotto': {
    width: 4,
    height: 4,
    cavern: true,
    props: [{ ...prop('crystal_grotto', 1, 1), footprint: { width: 2, height: 2 }, rotation: 0 }],
  },
  'shallow-pool': {
    width: 7,
    height: 5,
    cavern: true,
    props: [{ ...prop('shallow_pool', 1, 1), footprint: { width: 5, height: 3 }, rotation: 0 }],
  },
  'deep-pool': {
    width: 6,
    height: 4,
    cavern: true,
    props: [{ ...prop('deep_pool', 1, 1), footprint: { width: 4, height: 2 }, rotation: 0 }],
  },
  'ritual-site': {
    width: 5,
    height: 5,
    props: [
      prop('ritual_altar', 2, 1, 0),
      prop('ritual_candles', 1, 1, 0),
      prop('ritual_candles', 3, 1, 0),
      prop('ritual_offering', 1, 3, 0),
      prop('ritual_offering', 3, 3, 0),
    ],
  },
  'collapsed-wagon': {
    width: 6,
    height: 4,
    props: [
      { ...prop('collapsed_wagon', 1, 1, 0.35), footprint: { width: 3, height: 2 }, rotation: 0 },
      prop('spilled_crate', 5, 0, 0.35),
      prop('wagon_wheel', 5, 3, 0.35),
      prop('spilled_goods', 0, 0, 0.35),
    ],
  },
  'ruined-market': {
    width: 6,
    height: 5,
    props: [
      { ...prop('market_stall', 1, 1, 0.25), footprint: { width: 3, height: 2 }, rotation: 0 },
      prop('market_crate', 5, 4, 0.25),
      prop('market_barrel', 4, 1, 0.25),
      prop('market_goods', 0, 0, 0.25),
    ],
  },
  'dry-fountain': {
    width: 5,
    height: 5,
    props: [{ ...prop('dry_fountain', 1, 1), footprint: { width: 3, height: 3 }, rotation: 0 }],
  },
  'stone-well': {
    width: 4,
    height: 4,
    props: [{ ...prop('stone_well', 1, 1), footprint: { width: 2, height: 2 }, rotation: 0 }],
  },
  'forgotten-study': {
    width: 5,
    height: 4,
    props: [
      prop('rug', 3, 2),
      prop('bookshelf', 1, 0, 0),
      prop('desk', 1, 2, 0),
      prop('scroll_case', 2, 1, 0),
    ],
  },
  'weathered-statue': { width: 3, height: 3, props: [prop('weathered_statue', 1, 1)] },
  'dining-table': {
    width: 4,
    height: 3,
    props: [{ ...prop('dining_table', 1, 1), footprint: { width: 2, height: 1 }, rotation: 0 }],
  },
  'fallen-ancient-tree': {
    width: 6,
    height: 3,
    forest: true,
    props: [
      { ...prop('fallen_trunk', 1, 1, 0.4), footprint: { width: 4, height: 1 }, rotation: 0 },
      prop('fallen_roots', 0, 1, 0.4),
      prop('fallen_branch', 5, 0, 0.4),
      prop('fallen_fungi', 4, 2, 0.4),
    ],
  },
  'abandoned-camp': {
    width: 7,
    height: 5,
    forest: true,
    props: [
      prop('tent', 1, 1, 0.2),
      prop('tent', 5, 1, 0.7),
      prop('bedroll', 1, 3),
      prop('bedroll', 5, 3),
      prop('fire_ring', 3, 2),
      prop('supply_bundle', 4, 1),
    ],
  },
  'tower-observatory': {
    width: 5,
    height: 5,
    props: [
      prop('telescope', 2, 0, 0.25),
      prop('star_chart_table', 0, 2, 0.25),
      prop('instrument_cabinet', 4, 2, 0.25),
      prop('star_charts', 2, 4, 0.25),
    ],
  },
  'alchemist-laboratory': {
    width: 5,
    height: 5,
    props: [
      prop('cauldron', 2, 1, 0.25),
      prop('desk', 0, 2, 0.25),
      prop('bookshelf', 4, 2, 0.25),
      prop('scroll_case', 1, 4, 0.25),
      prop('ritual_candles', 3, 4, 0.25),
    ],
  },
  'standing-stone-circle': {
    width: 7,
    height: 7,
    forest: true,
    props: (
      [
        [3, 1],
        [5, 2],
        [5, 4],
        [3, 5],
        [1, 4],
        [1, 2],
      ] as const
    ).map(([x, y]) => prop('standing_stone', x, y)),
  },
};

@Directive({ selector: 'img[forgeAdditionPreview]', host: { '[src]': 'source()' } })
export class AdditionPreview {
  readonly id = input.required<AdditionId>({ alias: 'forgeAdditionPreview' });
  protected readonly source = computed(() => {
    const scene = illustrations[this.id()];
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = scene.cavern ? '#344d55' : scene.forest ? '#506847' : '#536863';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(440 / scene.width, 260 / scene.height);
    ctx.translate((480 - scene.width * scale) / 2, (300 - scene.height * scale) / 2);
    ctx.scale(scale, scale);
    ctx.strokeStyle = scene.cavern ? '#88b9bb30' : scene.forest ? '#354c3440' : '#334b4840';
    ctx.lineWidth = 0.018;
    for (let y = 0; y < scene.height; y++)
      for (let x = 0; x < scene.width; x++) {
        ctx.fillStyle = scene.cavern
          ? (x + y) % 2
            ? '#86aeb528'
            : '#628b9420'
          : scene.forest
            ? (x + y) % 2
              ? '#6e82551f'
              : '#80956b1f'
            : (x + y) % 2
              ? '#8aa19a28'
              : '#a1aca020';
        ctx.fillRect(x, y, 1, 1);
        ctx.strokeRect(x, y, 1, 1);
      }
    if (this.id() === 'ritual-site') drawRitualFloor(ctx, scene.props, 'Mosslit');
    for (const object of scene.props) drawProp(ctx, object);
    return canvas.toDataURL();
  });
}
