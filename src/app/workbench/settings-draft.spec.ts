import { describe, expect, test } from 'vitest';
import { generateCourtyard } from '../engine/courtyard-generate';
import { generateDungeon } from '../engine/generate';
import { generateForestClearing } from '../engine/forest-generate';
import {
  dungeonDraftForMap,
  forestDraftForMap,
  parseDraft,
  courtyardDraftForMap,
  roomsDraftError,
  seedDraftError,
} from './settings-draft';
import type { DungeonDraft, ForestDraft, TowerDraft } from './settings-draft';

const dungeon: DungeonDraft = {
  type: 'dungeon',
  seed: '  draft-crypt  ',
  rooms: '6',
  density: 'Cluttered',
  preset: 'Crypt',
};
const forest: ForestDraft = {
  type: 'forest',
  seed: '  draft-grove  ',
  density: 'Sparse',
  character: 'Autumn',
};

describe('field validation errors', () => {
  const tower: TowerDraft = {
    type: 'tower',
    seed: 'tower-seed',
    density: 'Balanced',
    floors: '4',
    portalFloor: 'none',
    laboratoryFloor: 'none',
    observatoryFloor: 'none',
  };

  test('reports seed errors independently of other invalid fields', () => {
    expect(seedDraftError({ ...dungeon, seed: '  ' })).toBe(
      'Enter a seed between 1 and 64 characters.',
    );
    expect(seedDraftError({ ...forest, seed: 'x'.repeat(65) })).toBe(
      'Enter a seed between 1 and 64 characters.',
    );
    expect(seedDraftError({ ...tower, seed: '' })).toBe(
      'Enter a world seed from 1 to 64 characters.',
    );
    expect(seedDraftError({ ...dungeon, seed: 'valid', rooms: '4.5' })).toBeUndefined();
  });

  test('reports room errors only for dungeons and only when the value is not an in-range integer', () => {
    for (const rooms of ['', '4.5', '3', '9', ' 4 '])
      expect(roomsDraftError({ ...dungeon, rooms })).toBe(
        'Choose a whole number of rooms from 4 to 8.',
      );
    for (const rooms of ['4', '6', '8', '06'])
      expect(roomsDraftError({ ...dungeon, rooms })).toBeUndefined();
    expect(roomsDraftError({ ...forest, seed: '' })).toBeUndefined();
  });
});

describe('draft conversion', () => {
  test('converts only dungeon fields without normalizing or mutating raw input', () => {
    const draft = Object.freeze({ ...dungeon, rooms: '04' });
    expect(parseDraft(draft)).toEqual({
      ok: true,
      type: 'dungeon',
      settings: { seed: '  draft-crypt  ', roomCount: 4, density: 'Cluttered', preset: 'Crypt' },
    });
    expect(draft).toEqual({ ...dungeon, rooms: '04' });
  });

  test('converts only forest fields without requiring dungeon controls or changing the seed', () => {
    const draft = Object.freeze({ ...forest });
    expect(parseDraft(draft)).toEqual({
      ok: true,
      type: 'forest',
      settings: { seed: '  draft-grove  ', density: 'Sparse', character: 'Autumn' },
    });
    expect(draft).toEqual(forest);
  });

  test.each(['', ' ', '4.5', '4.0', '4e0', '+4', ' 4 ', '3', '9', 'NaN', 'Infinity'])(
    'rejects raw room input %j rather than silently normalizing it',
    (rooms) => {
      const draft = Object.freeze({ ...dungeon, rooms });
      expect(parseDraft(draft)).toEqual({
        ok: false,
        error: 'Choose a whole number of rooms from 4 to 8.',
      });
      expect(draft.rooms).toBe(rooms);
    },
  );

  test.each(['4', '6', '8'])('accepts an integer room draft %s', (rooms) => {
    expect(parseDraft({ ...dungeon, rooms })).toMatchObject({
      ok: true,
      type: 'dungeon',
      settings: { roomCount: Number(rooms) },
    });
  });

  test.each([dungeon, forest])(
    '$type seed validation permits correction without changing the draft',
    (base) => {
      for (const seed of ['', '   ', 'x'.repeat(65)]) {
        const draft = Object.freeze({ ...base, seed });
        expect(parseDraft(draft)).toEqual({
          ok: false,
          error: 'Enter a seed between 1 and 64 characters.',
        });
        expect(draft.seed).toBe(seed);
        expect(parseDraft({ ...draft, seed: 'x'.repeat(64) }).ok).toBe(true);
      }
    },
  );

  test('keeps seed errors ahead of room errors when both controls are invalid', () => {
    expect(parseDraft({ ...dungeon, seed: '', rooms: '4.5' })).toEqual({
      ok: false,
      error: 'Enter a seed between 1 and 64 characters.',
    });
  });

  test('restores only the relevant controls from accepted maps', () => {
    const dungeonResult = generateDungeon({
      seed: 'accepted-crypt',
      roomCount: 4,
      density: 'Sparse',
      preset: 'Crypt',
    });
    const forestResult = generateForestClearing({
      seed: 'accepted-grove',
      density: 'Cluttered',
      character: 'Fey',
    });
    if (!dungeonResult.ok) throw new Error(dungeonResult.error);
    if (!forestResult.ok) throw new Error(forestResult.error);
    expect(dungeonDraftForMap(dungeonResult.map)).toEqual({
      type: 'dungeon',
      seed: 'accepted-crypt',
      rooms: '4',
      density: 'Sparse',
      preset: 'Crypt',
    });
    expect(forestDraftForMap(forestResult.map)).toEqual({
      type: 'forest',
      seed: 'accepted-grove',
      density: 'Cluttered',
      character: 'Fey',
    });
    const courtyardResult = generateCourtyard({
      seed: 'accepted-court',
      density: 'Cluttered',
      character: 'Desecrated',
      fountain: true,
    });
    if (!courtyardResult.ok) throw new Error(courtyardResult.error);
    expect(courtyardDraftForMap(courtyardResult.map)).toEqual({
      type: 'courtyard',
      seed: 'accepted-court',
      density: 'Cluttered',
      character: 'Desecrated',
      fountain: true,
      wagon: false,
      well: false,
      market: false,
    });
  });
});
