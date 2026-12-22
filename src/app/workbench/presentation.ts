export { TOWER_STAIR_LABELS } from '../engine/tower';
import type {
  CourtyardCharacter,
  CavernCharacter,
  DecorationPreset,
  Density,
  ForestCharacter,
  MapType,
} from '../engine/model';
import type { IconName } from '../icon';

export const MAP_TYPE_LABELS: Readonly<Record<MapType, string>> = {
  tower: 'Tower',
  dungeon: 'Dungeon',
  forest: 'Forest',
  courtyard: 'Courtyard',
  cavern: 'Cavern',
};
export const MAP_TYPE_ICONS: Readonly<Record<MapType, IconName>> = {
  tower: 'layers',
  dungeon: 'layers',
  forest: 'tree',
  courtyard: 'ruin',
  cavern: 'ruin',
};
export const MAP_HEADINGS: Readonly<Record<MapType, string>> = {
  tower: 'Raise your tower',
  dungeon: 'Shape your dungeon',
  forest: 'Shape your clearing',
  courtyard: 'Shape your courtyard',
  cavern: 'Carve your cavern',
};
export const MAP_DISPLAY_TITLES: Readonly<Record<MapType, string>> = {
  tower: 'Wizard’s Tower',
  dungeon: 'Stone Dungeon',
  forest: 'Forest Clearing',
  courtyard: 'Ruined Courtyard',
  cavern: 'Echoing Cavern',
};
export const MAP_STAT_LABELS: Readonly<Record<MapType, string>> = {
  tower: 'FLOORS',
  dungeon: 'ROOMS',
  forest: 'CLEARING',
  courtyard: 'ACCESS',
  cavern: 'CHAMBERS',
};
export const MAP_OBJECT_EDITOR_GUIDANCE: Readonly<Record<MapType, string>> = {
  dungeon:
    'Benches and beds block 2 × 1 squares, or 1 × 2 when rotated. Rugs cover a 3 × 3 area; other objects occupy one square. Objects can sit on rugs, moss, ferns, and empty addition floor.',
  tower:
    'Benches and beds block 2 × 1 squares, or 1 × 2 when rotated; other catalog objects occupy one square. Moss, ferns and bedrolls can share floor with objects. Choose the floor for new objects; existing objects stay on their original floor. Stairs are movable from the object list or directly on the map. Portals stay fixed; connection labels must stay clear.',
  forest:
    'Benches block 2 × 1 squares, or 1 × 2 when rotated; other catalog objects occupy one square. Moss, bushes, ferns, mushrooms and flowers can share ground with other objects and grow outside the clearing. Trees stay fixed. Solid objects need walkable ground and must keep the two path entrances connected. Empty addition outlines do not reserve ground.',
  cavern:
    'Benches block 2 × 1 squares, or 1 × 2 when rotated. Solid objects need cave floor and must keep both entrances connected. Stalagmites and boulders block movement; mushrooms and moss can share floor with other objects.',
  courtyard:
    'Benches block 2 × 1 squares, or 1 × 2 when rotated; other catalog objects occupy one square. Moss, low rubble, ferns and vines can share ground with other objects. Use any open ground, including the gathering space and approaches, while keeping walking routes connected.',
};

export interface MapLegendItem {
  readonly text: string;
  readonly icon?: IconName;
  readonly objective?: true;
}

/** Keep shared UI copy exhaustive so a new map cannot inherit another map's legend. */
export const MAP_LEGENDS: Readonly<Record<MapType, readonly MapLegendItem[]>> = {
  dungeon: [
    { icon: 'stairs', text: 'Entrance stairs' },
    { objective: true, text: 'Objective dais' },
  ],
  forest: [{ icon: 'tree', text: 'Forest trees' }],
  courtyard: [{ icon: 'ruin', text: 'Walls & columns block' }, { text: 'Flat rubble is passable' }],
  tower: [
    { icon: 'stairs', text: 'Match stair letters across floors' },
    { text: 'Arrows show up or down' },
  ],
  cavern: [
    { icon: 'ruin', text: 'Stalagmites, boulders & rockfall block' },
    { text: 'Moss & mushrooms are passable' },
    { text: 'Shallow water is walkable; deep water blocks' },
  ],
};

export const MAP_RESTORED_STATUS: Readonly<Record<MapType, string>> = {
  dungeon: 'Dungeon restored. Let the story begin.',
  forest: 'Forest clearing restored. A woodland path awaits.',
  courtyard: 'Ruined courtyard restored. Four open approaches await.',
  tower: 'Tower restored. Follow the matching floor connections.',
  cavern: 'Cavern restored. Connected chambers and two entrances await.',
};

export const MAP_GENERATED_STATUS: Readonly<Record<MapType, string>> = {
  dungeon: 'A new dungeon is ready. Let the story begin.',
  forest: 'A new forest clearing is ready.',
  courtyard: 'A new ruined courtyard is ready.',
  tower: 'A new tower is ready. Follow the floor connections.',
  cavern: 'A new cavern is ready. Explore the connected chambers.',
};

export const MAP_SHUFFLED_STATUS: Readonly<Record<MapType, string>> = {
  dungeon: 'Details shuffled. Your layout and floor texture are preserved.',
  forest: 'Details shuffled. The clearing layout is preserved.',
  courtyard: 'Details shuffled. Courtyard walls, approaches, and paving are preserved.',
  tower: 'Details shuffled. Floors, connections, and stonework are preserved.',
  cavern: 'Details shuffled. Chambers, entrances, and stonework are preserved.',
};

export const MAP_OPENED_STATUS: Readonly<Record<MapType, string>> = {
  dungeon: 'Map opened from your library.',
  forest: 'Clearing opened from your library.',
  courtyard: 'Courtyard opened from your library.',
  tower: 'Tower opened from your library.',
  cavern: 'Cavern opened from your library.',
};
export const PRESET_DESCRIPTIONS: Readonly<Record<DecorationPreset, string>> = {
  Mosslit: 'Cool slate. Soft moss. A warm glow.',
  Crypt: 'Stone sarcophagi and subdued lantern light.',
  Storehouse: 'Crates, barrels, and worn runners.',
  Sanctuary: 'Moss, vines, and broken architecture.',
};

export const PRESET_LABELS: Readonly<Record<DecorationPreset, string>> = {
  Mosslit: 'Mosslit stone',
  Crypt: 'Ancient crypt',
  Storehouse: 'Abandoned storehouse',
  Sanctuary: 'Overgrown sanctuary',
};

export const CHARACTER_DESCRIPTIONS: Readonly<Record<ForestCharacter, string>> = {
  Verdant: 'Lush broadleaf woodland with ferns and mossy logs.',
  Autumn: 'Gold and russet canopies over fallen leaves.',
  Pines: 'Ancient evergreens on a needle-covered floor.',
  Fey: 'Unusual trees, flowering moss, and faint glimmers.',
};

export const CHARACTER_LABELS: Readonly<Record<ForestCharacter, string>> = {
  Verdant: 'Verdant woodland',
  Autumn: 'Autumn grove',
  Pines: 'Ancient pines',
  Fey: 'Fey glade',
};

export const COURTYARD_CHARACTER_DESCRIPTIONS: Readonly<Record<CourtyardCharacter, string>> = {
  Overgrown: 'Weathered paving, broken walls, and open grass approaches.',
  Sunbleached: 'Sun-cracked paving, dry grass, and loose stony rubble.',
  Frostbound: 'Frosted paving, pale cold ground, and snow-flecked stone.',
  Desecrated: 'Ashen ground, darkened stone, and creeping dead vines.',
};

export const COURTYARD_CHARACTER_LABELS: Readonly<Record<CourtyardCharacter, string>> = {
  Overgrown: 'Overgrown ruin',
  Sunbleached: 'Sunbleached ruin',
  Frostbound: 'Frostbound ruin',
  Desecrated: 'Desecrated ruin',
};

export const CAVERN_CHARACTER_LABELS: Readonly<Record<CavernCharacter, string>> = {
  Limestone: 'Echoing limestone',
  Fungal: 'Luminous fungal cave',
};

export const CAVERN_CHARACTER_DESCRIPTIONS: Readonly<Record<CavernCharacter, string>> = {
  Limestone: 'Pale stone chambers, rough walls, and scattered rockfall.',
  Fungal: 'Cool blue stone with glowing mushrooms and cave moss.',
};

export const DENSITY_DESCRIPTIONS: Readonly<Record<Density, string>> = {
  Sparse: 'Quiet spaces, room to imagine.',
  Balanced: 'A little character. Plenty of space.',
  Cluttered: 'Storied spaces, with paths kept clear.',
};
