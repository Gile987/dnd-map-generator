import { sharedObjectCapabilities } from '../shared-props';
import { isBlockingProp } from '../model';
import type { PropKind } from '../model';
import type { ObjectCapability } from './catalog';

const CAVERN_OBJECTS_V1 = {
  ...sharedObjectCapabilities('cavern'),
  stalagmite: { label: 'Stalagmite', category: 'Stonework', editable: true },
  boulder: { label: 'Boulder', category: 'Stonework', editable: true },
  rubble: { label: 'Rockfall', category: 'Stonework', editable: true },
  mushroom: { label: 'Mushrooms', category: 'Vegetation', editable: true },
  moss: { label: 'Cave moss', category: 'Ground', editable: true },
} as const satisfies Partial<Record<PropKind, ObjectCapability>>;

export function cavernCapability(kind: PropKind): ObjectCapability | undefined {
  return Object.hasOwn(CAVERN_OBJECTS_V1, kind)
    ? CAVERN_OBJECTS_V1[kind as keyof typeof CAVERN_OBJECTS_V1]
    : undefined;
}

export const CAVERN_PALETTE = Object.entries(CAVERN_OBJECTS_V1)
  .filter((entry): entry is [string, ObjectCapability] => !!entry[1]?.editable)
  .map(([kind, entry]) => ({
    kind: kind as PropKind,
    label: entry.label,
    category: entry.category,
    blocking: isBlockingProp(kind as PropKind),
  }));

export function isCavernSurface(kind: PropKind): boolean {
  return kind === 'moss' || kind === 'mushroom';
}
