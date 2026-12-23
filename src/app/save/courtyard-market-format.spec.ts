import { expect, test } from 'vitest';
import fixture from './fixtures/courtyard-market-current.json';
import { parseSavedMap } from './save-format';

const generated = fixture.maps[0];
const edited = fixture.maps[1];
if (!generated || !edited) throw Error('Missing frozen market records');

test('frozen generated and edited markets reopen without regenerating their bodies', () => {
  for (const record of [generated, edited]) {
    const parsed = parseSavedMap(record);
    expect(parsed).toEqual(record);
    expect(parsed?.map).toEqual(record.map);
  }
});

test('market records reject missing, moved, duplicated, or reclassified components', () => {
  const map = generated.map;
  const stall = map.decoration.props.find((prop) => prop.kind === 'market_stall');
  if (!stall) throw Error('Missing frozen market stall');
  const candidates = [
    { ...map.decoration, market: false },
    {
      ...map.decoration,
      props: map.decoration.props.filter((prop) => prop.kind !== 'market_goods'),
    },
    { ...map.decoration, props: [...map.decoration.props, stall] },
    {
      ...map.decoration,
      props: map.decoration.props.map((prop) =>
        prop === stall ? { ...prop, x: prop.x + 1 } : prop,
      ),
    },
    {
      ...map.decoration,
      props: map.decoration.props.map((prop) =>
        prop === stall ? { ...prop, variation: 0.5 } : prop,
      ),
    },
    {
      ...map.decoration,
      props: map.decoration.props.map((prop) =>
        prop === stall ? { ...prop, blocking: false } : prop,
      ),
    },
  ];
  for (const decoration of candidates)
    expect(parseSavedMap({ ...generated, map: { ...map, decoration } })).toBeUndefined();
  const { market: _selection, ...withoutMarket } = map.decoration;
  expect(
    parseSavedMap({ ...generated, map: { ...map, decoration: withoutMarket } }),
  ).toBeUndefined();
});

test('market edits use version 2 of the Courtyard sidecar', () => {
  expect(parseSavedMap(edited)).toEqual(edited);
  expect(edited.map.objectEdits?.version).toBe(2);
  expect(
    parseSavedMap({
      ...edited,
      map: { ...edited.map, objectEdits: { ...edited.map.objectEdits, version: 1 } },
    }),
  ).toBeUndefined();
});
