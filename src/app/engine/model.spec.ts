import { describe, expect, test } from 'vitest';
import {
  ALL_DENSITIES,
  ALL_FOREST_CHARACTERS,
  ALL_PRESETS,
  ALL_PROP_KINDS,
  DENSITY_BUDGETS,
} from './model';

describe('production option constants', () => {
  test('density options match the supported vocabulary', () => {
    expect(ALL_DENSITIES).toEqual(['Sparse', 'Balanced', 'Cluttered']);
  });

  test('density budgets match the shared product policy', () => {
    expect(DENSITY_BUDGETS).toEqual({ Sparse: 0.05, Balanced: 0.1, Cluttered: 0.15 });
  });

  test('dungeon presets match the supported vocabulary', () => {
    expect(ALL_PRESETS).toEqual(['Mosslit', 'Crypt', 'Storehouse', 'Sanctuary']);
  });

  test('forest characters match the supported vocabulary', () => {
    expect(ALL_FOREST_CHARACTERS).toEqual(['Verdant', 'Autumn', 'Pines', 'Fey']);
  });

  test('prop kinds match the supported vocabulary', () => {
    expect(ALL_PROP_KINDS).toEqual([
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
      'fallen_trunk',
      'fallen_roots',
      'fallen_branch',
      'fallen_fungi',
      'stalagmite',
      'crystal_grotto',
      'shallow_pool',
      'deep_pool',
      'low_rubble',
      'dry_fountain',
      'cauldron',
      'telescope',
      'star_chart_table',
      'instrument_cabinet',
      'star_charts',
      'collapsed_wagon',
      'wagon_wheel',
      'spilled_crate',
      'spilled_goods',
      'stone_well',
      'market_stall',
      'market_crate',
      'market_barrel',
      'market_goods',
      'abandoned_brazier',
      'treasure_chest',
      'supply_sacks',
      'weapon_rack',
      'wooden_bench',
      'wooden_bed',
      'small_table',
      'ruined_shrine',
    ]);
  });
});
