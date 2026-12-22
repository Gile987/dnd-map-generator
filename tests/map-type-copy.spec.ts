import { expect, test } from '@playwright/test';
import { ALL_MAP_TYPES } from '../src/app/engine/model';
import type { MapType } from '../src/app/engine/model';

const maps = {
  dungeon: {
    label: 'Dungeon',
    title: 'Stone Dungeon',
    stat: 'ROOMS',
    legend: ['Entrance stairs', 'Objective dais'],
    generated: 'A new dungeon is ready. Let the story begin.',
  },
  forest: {
    label: 'Forest',
    title: 'Forest Clearing',
    stat: 'CLEARING',
    legend: ['Forest trees'],
    generated: 'A new forest clearing is ready.',
  },
  courtyard: {
    label: 'Courtyard',
    title: 'Ruined Courtyard',
    stat: 'ACCESS',
    legend: ['Walls & columns block', 'Flat rubble is passable'],
    generated: 'A new ruined courtyard is ready.',
  },
  tower: {
    label: 'Tower',
    title: 'Wizard’s Tower',
    stat: 'FLOORS',
    legend: ['Match stair letters across floors', 'Arrows show up or down'],
    generated: 'A new tower is ready. Follow the floor connections.',
  },
  cavern: {
    label: 'Cavern',
    title: 'Echoing Cavern',
    stat: 'CHAMBERS',
    legend: [
      'Stalagmites, boulders & rockfall block',
      'Moss & mushrooms are passable',
      'Shallow water is walkable; deep water blocks',
    ],
    generated: 'A new cavern is ready. Explore the connected chambers.',
  },
} as const satisfies Record<
  MapType,
  {
    readonly label: string;
    readonly title: string;
    readonly stat: string;
    readonly legend: readonly string[];
    readonly generated: string;
  }
>;

test('the introduction names all supported map types', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.intro-copy')).toContainText(
    'dungeons, forest clearings, ruined courtyards, towers, and caverns',
  );
});

for (const type of ALL_MAP_TYPES) {
  const map = maps[type];
  test(`${map.label} shows its own legend and generated-layout message`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('radio', { name: map.label, exact: true }).check();
    await expect(page.locator('#map-title')).toHaveText(map.title);
    await expect(page.locator('#map-summary')).toContainText(map.stat);
    const legend = page.locator('.export-row .legend');
    for (const item of map.legend) await expect(legend).toContainText(item);
    await expect(legend.locator(':scope > span:not(.legend-divider):not(.scale-note)')).toHaveCount(
      map.legend.length,
    );
    await page.locator('#seed').fill(`copy-check-${type}`);
    await page.getByRole('button', { name: `Generate ${type}` }).click();
    await expect(page.locator('.message-row .status')).toHaveText(map.generated);
  });
}
