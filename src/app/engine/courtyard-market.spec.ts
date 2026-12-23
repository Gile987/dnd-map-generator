import { expect, test } from 'vitest';
import {
  generateCourtyard,
  changeCourtyardAppearance,
  shuffleCourtyardDetails,
} from './courtyard-generate';
import { validateCourtyard } from './courtyard-validation';
import { ALL_COURTYARD_CHARACTERS, ALL_DENSITIES, MARKET_PROP_KINDS } from './model';
import { courtyardGroups, courtyardInstances } from './object-editor/courtyard-document';
import { applyCourtyardCommand } from './object-editor/courtyard-commands';
import { parseCourtyardEdits } from './object-editor/parse-courtyard-edits';
import { makeSavedMap, parseSavedMap } from '../save/save-format';

const settings = {
  seed: 'market-court',
  density: 'Balanced' as const,
  character: 'Overgrown' as const,
  fountain: false,
};

test('market has two seeded arrangements and leaves unselected courtyard artwork intact', () => {
  const variants = new Set<number>();
  for (let i = 0; i < 24; i++) {
    const ordinary = generateCourtyard({ ...settings, seed: `market-${i}` });
    const withMarket = generateCourtyard({ ...settings, seed: `market-${i}`, market: true });
    if (!ordinary.ok || !withMarket.ok) throw Error('Market fixture failed to generate');
    const market = withMarket.map;
    expect(validateCourtyard(market)).toBeUndefined();
    expect(market.layout).toEqual(ordinary.map.layout);
    expect(market.surfaceSeed).toBe(ordinary.map.surfaceSeed);
    const props = market.decoration.props.filter((p) =>
      MARKET_PROP_KINDS.some((kind) => kind === p.kind),
    );
    expect(props.map((p) => p.kind)).toEqual(MARKET_PROP_KINDS);
    variants.add(props[0]!.variation);
    expect(changeCourtyardAppearance(market, { ...settings, market: false })).toEqual(ordinary.map);
    const shuffled = shuffleCourtyardDetails(market);
    for (const prop of props) expect(shuffled.decoration.props).toContainEqual(prop);
  }
  expect(variants).toEqual(new Set([0.25, 0.75]));
});

test('complete market moves, rotates, survives a save, and rejects missing components', () => {
  const result = generateCourtyard({ ...settings, market: true });
  if (!result.ok) throw Error(result.error);
  const base = result.map;
  const before = structuredClone(base);
  const group = courtyardGroups(base).find((g) => g.id === 'market');
  if (!group) throw Error('Missing market group');
  expect(
    applyCourtyardCommand(base, {
      kind: 'move-group',
      id: 'market',
      target: { x: 39, y: 29 },
      rotation: 1,
    }).ok,
  ).toBe(false);
  expect(base).toEqual(before);
  const original = courtyardInstances(base).filter((item) => group.members.includes(item.id));
  let edited;
  for (let y = 0; y < 30 && !edited; y++)
    for (let x = 0; x < 40 && !edited; x++) {
      const candidate = applyCourtyardCommand(base, {
        kind: 'move-group',
        id: 'market',
        target: { x, y },
        rotation: 1,
      });
      if (candidate.ok && candidate.document !== base) edited = candidate.document;
    }
  if (!edited) throw Error('No valid market rotation');
  expect(edited.objectEdits?.version).toBe(2);
  expect(parseCourtyardEdits(base, edited.objectEdits)).toEqual(edited);
  for (const item of original) {
    const moved = courtyardInstances(edited).find((next) => next.id === item.id);
    expect(moved?.prop.variation).toBe(item.prop.variation);
  }
  const saved = makeSavedMap(
    edited,
    'Market courtyard',
    'data:image/png;base64,AAAA',
    'market',
    '2026-12-23T00:00:00Z',
  );
  expect(parseSavedMap(saved)?.map).toEqual(edited);
  const broken = {
    ...base,
    decoration: {
      ...base.decoration,
      props: base.decoration.props.filter((p) => p.kind !== 'market_goods'),
    },
  };
  expect(validateCourtyard(broken)).toBe('The selected ruined market must be complete.');
});

test('market can share a courtyard with fountain, wagon, and well when space permits', () => {
  let combined = false;
  for (let seed = 0; seed < 40 && !combined; seed++) {
    const result = generateCourtyard({
      ...settings,
      seed: `market-combined-${seed}`,
      fountain: true,
      wagon: true,
      well: true,
      market: true,
    });
    if (!result.ok) continue;
    combined = true;
    expect(validateCourtyard(result.map)).toBeUndefined();
    expect(
      courtyardGroups(result.map)
        .map((group) => group.id)
        .sort(),
    ).toEqual(['fountain', 'market', 'wagon', 'well']);
  }
  expect(combined).toBe(true);
});

test('market fits every Courtyard character and density without losing access', () => {
  for (const character of ALL_COURTYARD_CHARACTERS)
    for (const density of ALL_DENSITIES) {
      let found = false;
      for (let seed = 0; seed < 8 && !found; seed++) {
        const result = generateCourtyard({
          seed: `market-${character}-${density}-${seed}`,
          character,
          density,
          fountain: false,
          market: true,
        });
        if (!result.ok) continue;
        found = true;
        expect(validateCourtyard(result.map)).toBeUndefined();
        expect(
          result.map.decoration.props.filter((prop) => prop.kind === 'market_stall'),
        ).toHaveLength(1);
      }
      expect(found, `${character} ${density}`).toBe(true);
    }
});
