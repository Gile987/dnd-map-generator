import '@angular/compiler';
import { Injector } from '@angular/core';
import { afterEach, describe, expect, test, vi } from 'vitest';
import * as dungeonEngine from '../engine/generate';
import * as dungeonDecoration from '../engine/decoration';
import * as forestEngine from '../engine/forest-generate';
import type { MapType } from '../engine/model';
import { WorkbenchSession } from './workbench-session';

afterEach(() => vi.restoreAllMocks());

test('a rejected preset change in a study preserves its draft and can be retried', () => {
  const session = new WorkbenchSession();
  session.updateDraft({ type: 'dungeon', changes: { scene: 'Forgotten study' } });
  expect(session.generate().ok).toBe(true);
  const original = session.map();
  session.updateDraft({ type: 'dungeon', changes: { preset: 'Crypt' } });
  const draft = session.draft();
  vi.spyOn(dungeonDecoration, 'changeDungeonAppearance').mockImplementationOnce((map) => map);
  expect(session.generate().ok).toBe(false);
  expect(session.map()).toBe(original);
  expect(session.draft()).toBe(draft);
  expect(session.pending()).toBe(true);
  expect(session.generate().ok).toBe(true);
  expect(session.map().decoration).toMatchObject({ preset: 'Crypt', scene: 'Forgotten study' });
});

test('dungeon study drafts apply together, survive shuffles and restore when opened', () => {
  const session = new WorkbenchSession();
  const original = session.map();
  session.updateDraft({ type: 'dungeon', changes: { scene: 'Forgotten study' } });
  expect(session.map()).toBe(original);
  session.selectMapType('forest');
  session.selectMapType('dungeon');
  expect(session.draft()).toMatchObject({ scene: 'Forgotten study' });
  expect(session.generate()).toEqual({ ok: true, layoutChanged: false });
  const study = session.map();
  expect(study.decoration).toMatchObject({ scene: 'Forgotten study', revision: 0 });
  expect(study.layout).toBe(original.layout);
  session.updateDraft({ type: 'dungeon', changes: { scene: 'None' } });
  session.shuffle();
  expect(session.map().decoration).toMatchObject({ scene: 'Forgotten study', revision: 1 });
  expect(session.draft()).toMatchObject({ scene: 'None' });
  session.resetChanges();
  expect(session.draft()).toMatchObject({ scene: 'Forgotten study' });
  session.updateDraft({
    type: 'dungeon',
    changes: { scene: 'None', preset: 'Crypt', density: 'Cluttered' },
  });
  expect(session.generate().ok).toBe(true);
  expect(session.map().decoration).toMatchObject({
    preset: 'Crypt',
    density: 'Cluttered',
    revision: 1,
  });
  expect(session.map().decoration).not.toHaveProperty('scene');
  session.openSaved(study);
  expect(session.draft()).toMatchObject({ scene: 'Forgotten study' });
  expect(session.pending()).toBe(false);
});

describe('workbench session transitions', () => {
  test('generates each initial map once and restores the same accepted models when switching', () => {
    const dungeonGeneration = vi.spyOn(dungeonEngine, 'generateDungeon');
    const forestGeneration = vi.spyOn(forestEngine, 'generateForestClearing');
    const session = new WorkbenchSession();
    const dungeon = session.map();
    expect(session.mapType()).toBe('dungeon');
    expect(session.pending()).toBe(false);
    session.selectMapType('forest');
    const forest = session.map();
    expect(forest.type).toBe('forest');
    expect(session.pending()).toBe(false);
    for (let i = 0; i < 3; i++) {
      session.selectMapType('dungeon');
      expect(session.map()).toBe(dungeon);
      session.selectMapType('forest');
      expect(session.map()).toBe(forest);
    }
    expect(dungeonGeneration).toHaveBeenCalledTimes(1);
    expect(forestGeneration).toHaveBeenCalledTimes(1);
  });

  test('separate component-style injectors own independent sessions', () => {
    const firstInjector = Injector.create({ providers: [WorkbenchSession] });
    const secondInjector = Injector.create({ providers: [WorkbenchSession] });
    try {
      const first = firstInjector.get(WorkbenchSession);
      const second = secondInjector.get(WorkbenchSession);
      expect(first).not.toBe(second);
      first.updateDraft({ type: 'dungeon', changes: { seed: 'first-session' } });
      expect(first.generate().ok).toBe(true);
      first.selectMapType('forest');
      expect(second.mapType()).toBe('dungeon');
      expect(second.map().seed).toBe('mosslit-sanctum');
      expect(second.draft().seed).toBe('mosslit-sanctum');
      expect(second.pending()).toBe(false);
    } finally {
      firstInjector.destroy();
      secondInjector.destroy();
    }
  });

  test('retains independent raw drafts and resets only the active type', () => {
    const session = new WorkbenchSession();
    const dungeon = session.map();
    session.updateDraft({
      type: 'dungeon',
      changes: { seed: 'dungeon-draft', rooms: '4.5', preset: 'Crypt' },
    });
    expect(session.map()).toBe(dungeon);
    session.selectMapType('forest');
    const forest = session.map();
    session.updateDraft({
      type: 'forest',
      changes: { seed: 'forest-draft', character: 'Fey', density: 'Sparse' },
    });
    expect(session.map()).toBe(forest);
    session.selectMapType('dungeon');
    expect(session.draft()).toMatchObject({ seed: 'dungeon-draft', rooms: '4.5', preset: 'Crypt' });
    expect(session.pending()).toBe(true);
    session.resetChanges();
    expect(session.pending()).toBe(false);
    expect(session.draft()).toMatchObject({ seed: dungeon.seed, rooms: '6', preset: 'Mosslit' });
    session.selectMapType('forest');
    expect(session.draft()).toMatchObject({
      seed: 'forest-draft',
      character: 'Fey',
      density: 'Sparse',
    });
    expect(session.map()).toBe(forest);
    expect(session.pending()).toBe(true);
  });

  test.each(['dungeon', 'forest'] as const)(
    'ignores late %s edits after switching map type',
    (type) => {
      const session = new WorkbenchSession();
      session.selectMapType(type);
      const sourceDraft = session.draft();
      const sourceMap = session.map();
      session.selectMapType(type === 'dungeon' ? 'forest' : 'dungeon');
      const activeDraft = session.draft();
      const activeMap = session.map();
      session.updateDraft(
        type === 'dungeon'
          ? { type: 'dungeon', changes: { seed: 'late-dungeon', rooms: '', preset: 'Crypt' } }
          : { type: 'forest', changes: { seed: 'late-forest', character: 'Fey' } },
      );
      expect(session.draft()).toBe(activeDraft);
      expect(session.map()).toBe(activeMap);
      expect(session.pending()).toBe(false);
      session.selectMapType(type);
      expect(session.draft()).toBe(sourceDraft);
      expect(session.map()).toBe(sourceMap);
      expect(session.pending()).toBe(false);
    },
  );

  test('invalid drafts keep the accepted map and raw input, and a corrected draft can generate', () => {
    const session = new WorkbenchSession();
    const original = session.map();
    session.updateDraft({ type: 'dungeon', changes: { seed: '', rooms: '4.5' } });
    expect(session.generate()).toEqual({
      ok: false,
      error: 'Enter a seed between 1 and 64 characters.',
    });
    expect(session.map()).toBe(original);
    expect(session.draft().seed).toBe('');
    session.updateDraft({ type: 'dungeon', changes: { seed: 'configured-crypt' } });
    expect(session.generate()).toEqual({
      ok: false,
      error: 'Choose a whole number of rooms from 4 to 8.',
    });
    expect(session.map()).toBe(original);
    expect(session.draft()).toMatchObject({ type: 'dungeon', rooms: '4.5' });
    session.updateDraft({
      type: 'dungeon',
      changes: { rooms: '4', preset: 'Crypt', density: 'Cluttered' },
    });
    expect(session.generate()).toEqual({ ok: true, layoutChanged: true });
    const generated = session.map();
    if (generated.type !== 'dungeon') throw new Error('Expected dungeon');
    expect(generated.seed).toBe('configured-crypt');
    expect(generated.layout.rooms).toHaveLength(4);
    expect(generated.decoration).toMatchObject({
      preset: 'Crypt',
      density: 'Cluttered',
      revision: 0,
    });
    expect(session.draft().seed).toBe(generated.seed);
    expect(session.pending()).toBe(false);
    session.selectMapType('forest');
    session.selectMapType('dungeon');
    expect(session.map()).toBe(generated);
  });

  test.each(['dungeon', 'forest'] as const)(
    '%s appearance changes and shuffling use accepted settings and retain layout and revision',
    (type) => {
      const session = new WorkbenchSession();
      session.selectMapType(type);
      const original = session.map();
      session.updateDraft(
        type === 'dungeon'
          ? { type: 'dungeon', changes: { preset: 'Crypt', density: 'Cluttered' } }
          : { type: 'forest', changes: { character: 'Autumn', density: 'Cluttered' } },
      );
      const draft = session.draft();
      session.shuffle();
      const shuffled = session.map();
      expect(shuffled.layout).toBe(original.layout);
      expect(shuffled.surfaceSeed).toBe(original.surfaceSeed);
      expect(shuffled.decoration).toMatchObject({
        ...original.decoration,
        props: expect.any(Array),
        revision: 1,
      });
      expect(session.draft()).toBe(draft);
      expect(session.pending()).toBe(true);
      expect(session.generate()).toEqual({ ok: true, layoutChanged: false });
      const applied = session.map();
      expect(applied.layout).toBe(original.layout);
      expect(applied.surfaceSeed).toBe(original.surfaceSeed);
      expect(applied.seed).toBe(original.seed);
      expect(applied.decoration).toMatchObject(
        type === 'dungeon'
          ? { preset: 'Crypt', density: 'Cluttered', revision: 1 }
          : { character: 'Autumn', density: 'Cluttered', revision: 1 },
      );
      expect(session.pending()).toBe(false);
      session.selectMapType(type === 'dungeon' ? 'forest' : 'dungeon');
      session.selectMapType(type);
      expect(session.map()).toBe(applied);
    },
  );

  test.each(['dungeon', 'forest'] as const)(
    'new %s layouts reset revision and leave the other accepted map intact',
    (type) => {
      const session = new WorkbenchSession();
      const otherType: MapType = type === 'dungeon' ? 'forest' : 'dungeon';
      session.selectMapType(otherType);
      const other = session.map();
      session.selectMapType(type);
      session.shuffle();
      const original = session.map();
      const dungeonGeneration = vi.spyOn(dungeonEngine, 'generateDungeon');
      const forestGeneration = vi.spyOn(forestEngine, 'generateForestClearing');
      session.updateDraft({ type, changes: { seed: 'session-new-layout' } });
      expect(session.generate()).toEqual({ ok: true, layoutChanged: true });
      const generated = session.map();
      expect(generated.layout).not.toEqual(original.layout);
      expect(generated.seed).toBe('session-new-layout');
      if (type === 'dungeon') {
        expect(dungeonGeneration).toHaveBeenCalledExactlyOnceWith({
          seed: 'session-new-layout',
          roomCount: 6,
          density: 'Balanced',
          preset: 'Mosslit',
        });
        expect(forestGeneration).not.toHaveBeenCalled();
      } else {
        expect(forestGeneration).toHaveBeenCalledExactlyOnceWith({
          seed: 'session-new-layout',
          density: 'Balanced',
          character: 'Verdant',
        });
        expect(dungeonGeneration).not.toHaveBeenCalled();
      }
      expect(generated.decoration.revision).toBe(0);
      expect(session.pending()).toBe(false);
      session.selectMapType(otherType);
      expect(session.map()).toBe(other);
      session.selectMapType(type);
      expect(session.map()).toBe(generated);
    },
  );

  test('opening a saved forest restores accepted controls and preserves the other type draft', () => {
    const session = new WorkbenchSession();
    const dungeon = session.map();
    session.updateDraft({ type: 'dungeon', changes: { seed: 'kept-dungeon-draft', rooms: '4.5' } });
    session.selectMapType('forest');
    session.updateDraft({
      type: 'forest',
      changes: { seed: 'discarded-forest-draft', character: 'Fey' },
    });
    const saved = forestEngine.generateForestClearing({
      seed: 'saved-autumn',
      density: 'Sparse',
      character: 'Autumn',
    });
    if (!saved.ok) throw new Error(saved.error);
    session.openSaved(saved.map);
    expect(session.mapType()).toBe('forest');
    expect(session.map()).toBe(saved.map);
    expect(session.draft()).toMatchObject({
      seed: 'saved-autumn',
      density: 'Sparse',
      character: 'Autumn',
    });
    expect(session.pending()).toBe(false);
    session.selectMapType('dungeon');
    expect(session.map()).toBe(dungeon);
    expect(session.draft()).toMatchObject({ seed: 'kept-dungeon-draft', rooms: '4.5' });
    session.selectMapType('forest');
    expect(session.map()).toBe(saved.map);
  });

  test.each(['dungeon', 'forest'] as const)(
    'a failed %s generation preserves accepted maps and the draft, and permits retry',
    (type) => {
      const session = new WorkbenchSession();
      session.selectMapType(type);
      const original = session.map();
      session.updateDraft({ type, changes: { seed: 'retry-layout' } });
      const draft = session.draft();
      if (type === 'dungeon')
        vi.spyOn(dungeonEngine, 'generateDungeon').mockReturnValueOnce({
          ok: false,
          error: 'Bounded placement failed.',
        });
      else
        vi.spyOn(forestEngine, 'generateForestClearing').mockReturnValueOnce({
          ok: false,
          error: 'Bounded placement failed.',
        });
      expect(session.generate()).toEqual({ ok: false, error: 'Bounded placement failed.' });
      expect(session.map()).toBe(original);
      expect(session.draft()).toBe(draft);
      expect(session.pending()).toBe(true);
      session.selectMapType(type === 'dungeon' ? 'forest' : 'dungeon');
      session.selectMapType(type);
      expect(session.map()).toBe(original);
      expect(session.generate()).toEqual({ ok: true, layoutChanged: true });
      expect(session.map().seed).toBe('retry-layout');
      expect(session.pending()).toBe(false);
    },
  );

  test('generating unchanged settings leaves the accepted map untouched', () => {
    const session = new WorkbenchSession();
    const original = session.map();
    expect(session.generate()).toEqual({ ok: true, layoutChanged: false });
    expect(session.map()).toBe(original);
    expect(session.pending()).toBe(false);
  });

  test.each(['dungeon', 'forest'] as const)(
    '%s shuffle exhaustion retains accepted maps and drafts and permits a new layout',
    (type) => {
      const session = new WorkbenchSession();
      session.selectMapType(type);
      const original = session.map();
      if (original.type === 'courtyard' || original.type === 'tower' || original.type === 'cavern')
        throw new Error('Expected dungeon or forest');
      const map =
        original.type === 'dungeon'
          ? {
              ...original,
              decoration: { ...original.decoration, revision: Number.MAX_SAFE_INTEGER },
            }
          : {
              ...original,
              decoration: { ...original.decoration, revision: Number.MAX_SAFE_INTEGER },
            };
      session.openSaved(map);
      session.updateDraft({ type, changes: { seed: 'revision-recovery' } });
      const draft = session.draft();
      expect(() => session.shuffle()).toThrow('detail revision limit');
      expect(session.map()).toBe(map);
      expect(session.draft()).toBe(draft);
      expect(session.pending()).toBe(true);
      expect(session.generate()).toEqual({ ok: true, layoutChanged: true });
      expect(session.map().seed).toBe('revision-recovery');
      expect(session.map().decoration.revision).toBe(0);
      session.shuffle();
      expect(session.map().decoration.revision).toBe(1);
    },
  );

  test('a rejected forest character does not partially commit a combined appearance change', () => {
    const session = new WorkbenchSession();
    session.selectMapType('forest');
    const original = session.map();
    session.updateDraft({ type: 'forest', changes: { character: 'Fey', density: 'Cluttered' } });
    const draft = session.draft();
    vi.spyOn(forestEngine, 'changeForestCharacter').mockImplementationOnce((map) => map);
    expect(session.generate()).toEqual({
      ok: false,
      error: 'That forest character could not be applied. Try another seed.',
    });
    expect(session.map()).toBe(original);
    expect(session.draft()).toBe(draft);
    expect(session.pending()).toBe(true);
    expect(session.generate()).toEqual({ ok: true, layoutChanged: false });
    expect(session.map().decoration).toMatchObject({ character: 'Fey', density: 'Cluttered' });
    expect(session.map().layout).toBe(original.layout);
    expect(session.pending()).toBe(false);
  });

  test('an unexpected engine exception leaves the accepted map and draft available for retry', () => {
    const session = new WorkbenchSession();
    const original = session.map();
    session.updateDraft({ type: 'dungeon', changes: { seed: 'retry-after-exception' } });
    const draft = session.draft();
    vi.spyOn(dungeonEngine, 'generateDungeon').mockImplementationOnce(() => {
      throw new Error('Drawing-independent engine failure');
    });
    expect(() => session.generate()).toThrow('Drawing-independent engine failure');
    expect(session.map()).toBe(original);
    expect(session.draft()).toBe(draft);
    expect(session.pending()).toBe(true);
    expect(session.generate()).toEqual({ ok: true, layoutChanged: true });
    expect(session.map().seed).toBe('retry-after-exception');
  });
});
test('forest scene drafts apply atomically and restore through reset, switching and opening', () => {
  const session = new WorkbenchSession();
  session.selectMapType('forest');
  const original = session.map();
  session.updateDraft({ type: 'forest', changes: { scene: 'Abandoned camp' } });
  expect(session.map()).toBe(original);
  expect(session.pending()).toBe(true);
  session.selectMapType('dungeon');
  session.selectMapType('forest');
  expect(session.draft()).toMatchObject({ scene: 'Abandoned camp' });
  expect(session.generate()).toEqual({ ok: true, layoutChanged: false });
  const camp = session.map();
  expect(camp.decoration).toMatchObject({ scene: 'Abandoned camp', revision: 0 });
  expect(camp.layout).toBe(original.layout);
  session.updateDraft({ type: 'forest', changes: { scene: 'None' } });
  session.shuffle();
  expect(session.map().decoration).toMatchObject({ scene: 'Abandoned camp', revision: 1 });
  expect(session.draft()).toMatchObject({ scene: 'None' });
  session.resetChanges();
  expect(session.draft()).toMatchObject({ scene: 'Abandoned camp' });
  session.updateDraft({ type: 'forest', changes: { scene: 'None' } });
  expect(session.generate().ok).toBe(true);
  expect(session.map().decoration).not.toHaveProperty('scene');
  session.openSaved(camp);
  expect(session.draft()).toMatchObject({ scene: 'Abandoned camp' });
  expect(session.pending()).toBe(false);
});

test('a rejected camp leaves the accepted map and combined draft intact', () => {
  const session = new WorkbenchSession();
  session.selectMapType('forest');
  const original = session.map();
  session.updateDraft({
    type: 'forest',
    changes: { scene: 'Abandoned camp', character: 'Fey', density: 'Sparse' },
  });
  const draft = session.draft();
  const rejected = vi
    .spyOn(forestEngine, 'changeForestAppearance')
    .mockImplementationOnce((map) => map);
  expect(session.generate().ok).toBe(false);
  expect(session.map()).toBe(original);
  expect(session.draft()).toBe(draft);
  expect(session.pending()).toBe(true);
  rejected.mockRestore();
  expect(session.generate().ok).toBe(true);
  expect(session.map().decoration).toMatchObject({
    scene: 'Abandoned camp',
    character: 'Fey',
    density: 'Sparse',
  });
});

test('landmark drafts stay separate from accepted maps and survive reset, shuffle and opening', () => {
  const session = new WorkbenchSession();
  session.selectMapType('forest');
  const original = session.map();
  session.updateDraft({ type: 'forest', changes: { landmark: 'standing-stone-circle' } });
  expect(session.pending()).toBe(true);
  expect(session.map()).toBe(original);
  session.selectMapType('dungeon');
  session.selectMapType('forest');
  expect(session.draft()).toMatchObject({ landmark: 'standing-stone-circle' });
  expect(session.generate()).toEqual({ ok: true, layoutChanged: false });
  const marked = session.map();
  expect(marked.layout).toBe(original.layout);
  session.updateDraft({ type: 'forest', changes: { landmark: 'None' } });
  session.shuffle();
  expect(session.map().decoration).toMatchObject({
    landmark: 'standing-stone-circle',
    revision: 1,
  });
  expect(session.draft()).toMatchObject({ landmark: 'None' });
  session.resetChanges();
  expect(session.draft()).toMatchObject({ landmark: 'standing-stone-circle' });
  session.updateDraft({
    type: 'forest',
    changes: { landmark: 'None', scene: 'Abandoned camp', character: 'Fey', density: 'Sparse' },
  });
  expect(session.generate().ok).toBe(true);
  expect(session.map().decoration).toMatchObject({
    scene: 'Abandoned camp',
    character: 'Fey',
    density: 'Sparse',
    revision: 1,
  });
  expect(session.map().decoration).not.toHaveProperty('landmark');
  session.openSaved(marked);
  expect(session.draft()).toMatchObject({ landmark: 'standing-stone-circle' });
  expect(session.pending()).toBe(false);
});

test('a refused landmark preserves accepted settings and draft, then permits retry', () => {
  const session = new WorkbenchSession();
  session.selectMapType('forest');
  const original = session.map();
  session.updateDraft({ type: 'forest', changes: { landmark: 'standing-stone-circle' } });
  const draft = session.draft();
  vi.spyOn(forestEngine, 'changeForestAppearance').mockImplementationOnce((map) => map);
  expect(session.generate()).toMatchObject({
    ok: false,
    error: expect.stringContaining('landmark could not fit'),
  });
  expect(session.map()).toBe(original);
  expect(session.draft()).toBe(draft);
  expect(session.pending()).toBe(true);
  expect(session.generate().ok).toBe(true);
});

test('dungeon landmark drafts apply atomically and survive switching, shuffling, reset and opening', () => {
  const session = new WorkbenchSession();
  const original = session.map();
  session.updateDraft({ type: 'dungeon', changes: { landmark: 'weathered-statue' } });
  expect(session.map()).toBe(original);
  expect(session.pending()).toBe(true);
  session.selectMapType('forest');
  session.selectMapType('dungeon');
  expect(session.draft()).toMatchObject({ landmark: 'weathered-statue' });
  expect(session.generate()).toEqual({ ok: true, layoutChanged: false });
  const marked = session.map();
  expect(marked.layout).toBe(original.layout);
  expect(marked.decoration).toMatchObject({ landmark: 'weathered-statue', revision: 0 });
  session.updateDraft({ type: 'dungeon', changes: { landmark: 'None' } });
  session.shuffle();
  expect(session.map().decoration).toMatchObject({ landmark: 'weathered-statue', revision: 1 });
  expect(session.draft()).toMatchObject({ landmark: 'None' });
  session.resetChanges();
  expect(session.draft()).toMatchObject({ landmark: 'weathered-statue' });
  session.updateDraft({
    type: 'dungeon',
    changes: { landmark: 'None', scene: 'Forgotten study', preset: 'Crypt', density: 'Sparse' },
  });
  expect(session.generate().ok).toBe(true);
  expect(session.map().decoration).toMatchObject({
    scene: 'Forgotten study',
    preset: 'Crypt',
    density: 'Sparse',
    revision: 1,
  });
  expect(session.map().decoration).not.toHaveProperty('landmark');
  session.openSaved(marked);
  expect(session.draft()).toMatchObject({ landmark: 'weathered-statue' });
  expect(session.pending()).toBe(false);
});

test('rejected dungeon landmark changes keep accepted maps and drafts available for retry', () => {
  const session = new WorkbenchSession();
  const original = session.map();
  session.updateDraft({ type: 'dungeon', changes: { landmark: 'weathered-statue' } });
  const draft = session.draft();
  vi.spyOn(dungeonDecoration, 'changeDungeonAppearance').mockImplementationOnce((map) => map);
  expect(session.generate()).toMatchObject({
    ok: false,
    error: expect.stringContaining('statue could not fit'),
  });
  expect(session.map()).toBe(original);
  expect(session.draft()).toBe(draft);
  expect(session.pending()).toBe(true);
  expect(session.generate().ok).toBe(true);
});

test('furniture drafts stay pending and apply with other settings without rebuilding the dungeon', () => {
  const session = new WorkbenchSession(),
    original = session.map();
  session.updateDraft({ type: 'dungeon', changes: { furniture: 'dining-table' } });
  expect(session.map()).toBe(original);
  expect(session.pending()).toBe(true);
  session.selectMapType('forest');
  session.selectMapType('dungeon');
  expect(session.draft()).toMatchObject({ furniture: 'dining-table' });
  expect(session.generate()).toEqual({ ok: true, layoutChanged: false });
  const furnished = session.map();
  expect(furnished.layout).toBe(original.layout);
  expect(furnished.surfaceSeed).toBe(original.surfaceSeed);
  session.updateDraft({ type: 'dungeon', changes: { furniture: 'None' } });
  session.shuffle();
  expect(session.map().decoration).toMatchObject({ furniture: 'dining-table', revision: 1 });
  expect(session.draft()).toMatchObject({ furniture: 'None' });
  session.resetChanges();
  expect(session.draft()).toMatchObject({ furniture: 'dining-table' });
  session.updateDraft({
    type: 'dungeon',
    changes: { furniture: 'None', preset: 'Crypt', density: 'Sparse', scene: 'Forgotten study' },
  });
  expect(session.generate().ok).toBe(true);
  expect(session.map().decoration).toMatchObject({
    preset: 'Crypt',
    density: 'Sparse',
    scene: 'Forgotten study',
    revision: 1,
  });
  expect(session.map().decoration).not.toHaveProperty('furniture');
  session.openSaved(furnished);
  expect(session.draft()).toMatchObject({ furniture: 'dining-table' });
  expect(session.pending()).toBe(false);
});

test('a refused furniture change preserves accepted map and draft and can be retried', () => {
  const session = new WorkbenchSession(),
    original = session.map();
  session.updateDraft({ type: 'dungeon', changes: { furniture: 'dining-table' } });
  const draft = session.draft();
  vi.spyOn(dungeonDecoration, 'changeDungeonAppearance').mockImplementationOnce((map) => map);
  expect(session.generate()).toMatchObject({
    ok: false,
    error: expect.stringContaining('table could not fit'),
  });
  expect(session.map()).toBe(original);
  expect(session.draft()).toBe(draft);
  expect(session.pending()).toBe(true);
  expect(session.generate().ok).toBe(true);
});

test('room-use drafts apply in place, survive shuffle/undo and restore on map switching', () => {
  const session = new WorkbenchSession(),
    initial = session.map();
  session.updateDraft({ type: 'dungeon', changes: { roomTheme: 'Mixed rooms' } });
  expect(session.pending()).toBe(true);
  expect(session.map()).toBe(initial);
  session.selectMapType('forest');
  session.selectMapType('dungeon');
  expect(session.draft()).toMatchObject({ roomTheme: 'Mixed rooms' });
  expect(session.generate()).toEqual({ ok: true, layoutChanged: false });
  const furnished = session.map();
  expect(furnished.layout).toBe(initial.layout);
  expect(furnished.decoration).toMatchObject({ roomTheme: 'Mixed rooms', revision: 0 });
  expect(session.pending()).toBe(false);
  session.updateDraft({ type: 'dungeon', changes: { roomTheme: 'Storerooms' } });
  expect(session.shuffle()).toBe(true);
  expect(session.map().decoration).toMatchObject({ roomTheme: 'Mixed rooms', revision: 1 });
  expect(session.draft()).toMatchObject({ roomTheme: 'Storerooms' });
  session.undoShuffle();
  expect(session.map()).toEqual(furnished);
  session.resetChanges();
  expect(session.pending()).toBe(false);
  session.updateDraft({ type: 'dungeon', changes: { roomTheme: 'General rooms' } });
  expect(session.generate().ok).toBe(true);
  expect(session.map()).toEqual(initial);
});

test('individual room assignment is one undoable action, preserves drafts and rejects stale or pinned requests', async () => {
  const session = new WorkbenchSession(),
    source = session.currentMap();
  if (source.type !== 'dungeon') throw Error('Missing Dungeon');
  const room = source.layout.rooms.find(
    (room) =>
      room.id !== source.layout.entrance.roomId && room.id !== source.layout.objective.roomId,
  );
  if (!room) throw Error('Missing ordinary room');
  session.updateDraft({ type: 'dungeon', changes: { seed: 'pending-room-seed' } });
  const draft = session.draft(),
    request = {
      source,
      roomId: room.id,
      purpose: 'Barracks' as const,
      replaceCustomizations: false,
    };
  expect((await session.assignRoomPurpose(request)).ok).toBe(true);
  const changed = session.currentMap();
  expect(changed).not.toBe(source);
  expect(session.draft()).toBe(draft);
  expect((await session.assignRoomPurpose(request)).ok).toBe(false);
  session.undoShuffle();
  expect(session.currentMap()).toBe(source);
  session.redoShuffle();
  expect(session.currentMap()).toBe(changed);
  session.pinCurrent();
  session.selectCandidate('pinned');
  expect((await session.assignRoomPurpose({ ...request, source: changed })).ok).toBe(false);
  session.selectCandidate('current');
  session.openSaved(changed);
  expect(session.currentMap()).toBe(changed);
});
