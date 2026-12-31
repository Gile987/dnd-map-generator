import { expect, test } from '@playwright/test';
import { openAppearance } from './settings';

test('desktop first screen fits the compact masthead, map card, export row and status', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/');
  await expect(page.locator('.library-empty')).toBeVisible();
  const metrics = await page.evaluate(() => {
    const box = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing ${selector}`);
      const rect = element.getBoundingClientRect();
      return {
        top: rect.top + scrollY,
        bottom: rect.bottom + scrollY,
        height: rect.height,
        left: rect.left + scrollX,
        right: rect.right + scrollX,
      };
    };
    return {
      header: box('.site-header'),
      intro: box('.intro'),
      workbench: box('.workbench'),
      meta: box('.map-meta'),
      exportRow: box('.export-row'),
      messageRow: box('.message-row'),
    };
  });
  expect(metrics.header.height).toBeLessThanOrEqual(80);
  expect(metrics.intro.height).toBeLessThanOrEqual(140);
  expect(metrics.workbench.top).toBeLessThanOrEqual(220);
  expect(metrics.meta.bottom).toBeLessThanOrEqual(1100);
  expect(metrics.exportRow.bottom).toBeLessThanOrEqual(1100);
  expect(metrics.messageRow.bottom).toBeLessThanOrEqual(1100);
});

test('settings actions stay in normal flow and the expanded sidebar stretches the map canvas', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('.library-empty')).toBeVisible();
  const actions = page.locator('.generation-actions');
  await expect(actions).toHaveCSS('position', 'static');
  const appearance = page
    .locator('details.settings-section')
    .filter({ has: page.getByText('Appearance & furnishings', { exact: true }) });
  const summary = appearance.locator(':scope > summary');
  const [actionsBox, summaryBox] = await Promise.all([
    actions.boundingBox(),
    summary.boundingBox(),
  ]);
  if (!actionsBox || !summaryBox) throw new Error('Missing settings bounds');
  expect(actionsBox.y).toBeGreaterThanOrEqual(summaryBox.y + summaryBox.height - 1);

  await openAppearance(page);
  const expanded = await page.evaluate(() => {
    const box = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing ${selector}`);
      const rect = element.getBoundingClientRect();
      return { top: rect.top + scrollY, bottom: rect.bottom + scrollY, height: rect.height };
    };
    return {
      aside: box('aside[forge-settings-panel]'),
      map: box('section[forge-map-panel]'),
      meta: box('.map-meta'),
      canvas: box('forge-preview .viewport'),
    };
  });
  expect(Math.abs(expanded.map.bottom - expanded.meta.bottom)).toBeLessThanOrEqual(2);
  expect(expanded.map.bottom).toBeGreaterThanOrEqual(expanded.aside.bottom - 1);
  expect(expanded.canvas.height).toBeGreaterThan(700);
});

test('wide screens align header, footer, legend and workbench content to one column', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await expect(page.locator('.library-empty')).toBeVisible();
  const edges = await page.evaluate(() => {
    const rect = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing ${selector}`);
      const box = element.getBoundingClientRect();
      return { left: box.left + scrollX, right: box.right + scrollX };
    };
    return {
      title: rect('#page-title').left,
      brand: rect('.brand-mark').left,
      footerFirst: rect('app-root > footer > span:first-child').left,
      mapLeft: rect('section[forge-map-panel]').left,
      legendLeft: rect('.legend').left,
      mapRight: rect('section[forge-map-panel]').right,
      badgeRight: rect('.local-badge').right,
      footerRight: rect('app-root > footer > span:last-child').right,
    };
  });
  expect(Math.abs(edges.brand - edges.title)).toBeLessThanOrEqual(1);
  expect(Math.abs(edges.footerFirst - edges.title)).toBeLessThanOrEqual(1);
  expect(Math.abs(edges.legendLeft - edges.mapLeft)).toBeLessThanOrEqual(1);
  expect(Math.abs(edges.badgeRight - edges.mapRight)).toBeLessThanOrEqual(1);
  expect(Math.abs(edges.footerRight - edges.mapRight)).toBeLessThanOrEqual(1);
});

test('an empty mobile library hides browse chrome until a map is saved and again after deletion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.library-empty')).toBeVisible();
  await expect(page.locator('.library-filters')).toHaveCount(0);
  await expect(page.locator('.library-sharing-hint')).toHaveCount(0);
  await expect(page.locator('.library-count')).toHaveCount(0);
  const emptyHeight = (await page.locator('.library').boundingBox())?.height ?? 0;
  expect(emptyHeight).toBeLessThanOrEqual(480);

  await page.locator('#save-name').fill('One map');
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await expect(page.locator('.saved-item')).toHaveCount(1);
  await expect(page.locator('.library-filters')).toBeVisible();
  await expect(page.locator('.library-sharing-hint')).toBeVisible();
  await expect(page.locator('.library-count')).toHaveText('Showing 1 of 1 saved map');

  await page.locator('.saved-item').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.library-empty')).toContainText('Your library is empty.');
  await expect(page.locator('.library-filters')).toHaveCount(0);
  await expect(page.locator('.library-sharing-hint')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo delete', exact: true })).toBeFocused();
});

test('the workbench stacks through 960px and restores the two-column desktop layout at 961px', async ({
  page,
}) => {
  const readLayout = () =>
    page.evaluate(() => {
      const box = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) throw new Error(`Missing ${selector}`);
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      };
      const navigation = document.querySelector('.section-navigation');
      return {
        navDisplay: navigation ? getComputedStyle(navigation).display : 'missing',
        aside: box('aside[forge-settings-panel]'),
        map: box('section[forge-map-panel]'),
      };
    });

  await page.setViewportSize({ width: 900, height: 1024 });
  await page.goto('/');
  await expect(page.locator('.library-empty')).toBeVisible();
  const stacked = await readLayout();
  expect(stacked.navDisplay).toBe('grid');
  expect(stacked.map.top).toBeGreaterThanOrEqual(stacked.aside.bottom);
  expect(Math.abs(stacked.map.left - stacked.aside.left)).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 961, height: 1024 });
  const desktop = await readLayout();
  expect(desktop.navDisplay).toBe('none');
  expect(desktop.map.left).toBeGreaterThanOrEqual(desktop.aside.right);
  expect(Math.abs(desktop.map.top - desktop.aside.top)).toBeLessThanOrEqual(1);
});

for (const width of [801, 900, 960]) {
  test(`Generate reveals the map below sticky navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const seed = `tablet-reveal-${width}`;
    await page.getByLabel('World seed').fill(seed);
    await page.getByRole('button', { name: 'Generate dungeon', exact: true }).click();

    const title = page.locator('#map-title');
    await expect(title).toBeFocused();
    await expect(page.locator('#map-summary')).toContainText(seed);
    await expect(page.locator('forge-preview .viewport')).toBeInViewport({ ratio: 0.8 });
    const navigation = await page
      .getByRole('navigation', { name: 'Workbench sections' })
      .boundingBox();
    const titleBox = await title.boundingBox();
    if (!navigation || !titleBox) throw new Error('Missing navigation or map title');
    expect(titleBox.y).toBeGreaterThanOrEqual(navigation.y + navigation.height);
    await page.screenshot({ path: `artifacts/layout-fixes/generate-${width}.png` });
  });
}

test('phone map controls follow DOM order visually and saved-card actions fit one row on desktop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.library-empty')).toBeVisible();
  const controls = await page.evaluate(() => {
    return [
      ...document.querySelectorAll<HTMLElement>('.map-actions button, .map-actions .grid-toggle'),
    ].map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        label:
          element.getAttribute('aria-label') ??
          element.textContent?.replace(/\s+/g, ' ').trim() ??
          '',
        x: rect.x,
        y: rect.y,
      };
    });
  });
  expect(controls.length).toBeGreaterThanOrEqual(5);
  for (let index = 1; index < controls.length; index++) {
    const previous = controls[index - 1];
    const current = controls[index];
    if (!previous || !current) throw new Error('Missing control');
    expect(current.y).toBeGreaterThanOrEqual(previous.y - 1);
    if (Math.abs(current.y - previous.y) < 2) expect(current.x).toBeGreaterThan(previous.x);
  }

  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/');
  await page.locator('#save-name').fill('Row card one');
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await page.locator('#save-name').fill('Row card two');
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await expect(page.locator('.saved-item')).toHaveCount(2);
  const card = page.locator('.saved-item').first();
  const cardMetrics = await card.evaluate((element) => {
    const buttons = [...element.querySelectorAll<HTMLElement>('.saved-actions button')];
    return {
      height: element.getBoundingClientRect().height,
      rows: new Set(buttons.map((button) => Math.round(button.getBoundingClientRect().top))).size,
    };
  });
  expect(cardMetrics.rows).toBe(1);
  expect(cardMetrics.height).toBeLessThanOrEqual(200);
});
