import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openAppearance } from './settings';

async function measureTargets(page: Page, selectors: readonly string[]) {
  return page.evaluate((selectors) => {
    const failures: {
      selector: string;
      tag: string;
      text: string;
      width: number;
      height: number;
    }[] = [];
    for (const selector of selectors) {
      for (const element of document.querySelectorAll<HTMLElement>(selector)) {
        // The select's native value button is inert; its outer select is the hit target.
        if (element.matches('select > button')) continue;
        if (element.matches('input[type="checkbox"], input[type="radio"], input[type="file"]'))
          continue;
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.height < 43.5 || (element.matches('button, a') && rect.width < 43.5))
          failures.push({
            selector,
            tag: element.tagName.toLowerCase(),
            text: (element.textContent ?? element.getAttribute('aria-label') ?? '')
              .trim()
              .slice(0, 40),
            width: Math.round(rect.width * 10) / 10,
            height: Math.round(rect.height * 10) / 10,
          });
      }
    }
    return failures;
  }, selectors);
}

for (const [width, height] of [
  [1440, 1100],
  [390, 844],
] as const) {
  test(`invalid settings show inline errors beside their fields and move focus at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const seed = page.getByLabel('World seed');
    const rooms = page.getByRole('spinbutton', { name: /^Rooms/ });
    const generate = page.getByRole('button', { name: 'Generate dungeon', exact: true });
    const appearance = page
      .locator('details.settings-section')
      .filter({ has: page.getByText('Appearance & furnishings', { exact: true }) });
    const layout = page.locator('details.settings-section').filter({ has: seed });
    expect(await appearance.evaluate((node) => (node as HTMLDetailsElement).open)).toBe(false);

    await seed.fill('');
    await rooms.fill('4.5');
    await generate.click();
    await expect(page.locator('#seed-error')).toHaveText(
      'Enter a seed between 1 and 64 characters.',
    );
    await expect(page.locator('#rooms-error')).toHaveText(
      'Choose a whole number of rooms from 4 to 8.',
    );
    await expect(seed).toBeFocused();
    await expect(seed).toBeInViewport();
    await expect(page.locator('#seed-error')).toBeInViewport();
    await expect(seed).toHaveAttribute('aria-invalid', 'true');
    await expect(rooms).toHaveAttribute('aria-invalid', 'true');
    await expect(seed).toHaveAccessibleDescription(/Enter a seed between 1 and 64 characters\./);
    await expect(rooms).toHaveAccessibleDescription(/Choose a whole number of rooms from 4 to 8\./);
    await expect(page.locator('#settings-error')).toBeEmpty();
    expect(await layout.evaluate((node) => (node as HTMLDetailsElement).open)).toBe(true);
    expect(await appearance.evaluate((node) => (node as HTMLDetailsElement).open)).toBe(false);
    await expect(page.locator('#map-summary')).toContainText('mosslit-sanctum');

    await seed.fill('inline-fix');
    await generate.click();
    await expect(rooms).toBeFocused();
    await expect(page.locator('#seed-error')).toHaveCount(0);
    await expect(page.locator('#rooms-error')).toBeInViewport();
    await expect(page.locator('#settings-error')).toBeEmpty();

    await rooms.fill('5');
    await generate.click();
    await expect(page.locator('#map-title')).toBeFocused();
    await expect(page.locator('#map-summary')).toContainText('inline-fix');
    await expect(page.locator('#map-summary')).toContainText('5 connected');
    await expect(page.locator('#seed-error')).toHaveCount(0);
    await expect(page.locator('#rooms-error')).toHaveCount(0);
  });
}

for (const [width, height] of [
  [390, 844],
  [768, 1024],
] as const) {
  test(`the intro is demoted and Generate brings the map into view at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.locator('.intro-copy')).toBeHidden();
    await expect(page.locator('.intro .eyebrow')).toBeHidden();
    await expect(page.locator('.edition')).toBeHidden();
    const intro = await page.locator('.intro').boundingBox();
    if (!intro) throw new Error('Missing intro');
    expect(intro.height).toBeLessThanOrEqual(90);
    const workbench = await page.locator('.workbench').boundingBox();
    if (!workbench) throw new Error('Missing workbench');
    expect(workbench.y).toBeLessThanOrEqual(280);
    if (width === 390) {
      const canvas = await page.locator('canvas').boundingBox();
      if (!canvas) throw new Error('Missing canvas');
      expect(canvas.height).toBeLessThanOrEqual(320);
      expect(canvas.height).toBeGreaterThanOrEqual(260);
    }

    await page.getByLabel('World seed').fill(`mobile-reveal-${width}`);
    await page.getByRole('button', { name: 'Generate dungeon', exact: true }).click();
    const title = page.locator('#map-title');
    await expect(title).toBeFocused();
    await expect(title).toBeInViewport();
    const navigation = await page
      .getByRole('navigation', { name: 'Workbench sections' })
      .boundingBox();
    const titleBox = await title.boundingBox();
    if (!navigation || !titleBox) throw new Error('Missing navigation or map title');
    expect(titleBox.y).toBeGreaterThanOrEqual(navigation.y + navigation.height);
    await expect(page.locator('.workbench')).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('#map-summary')).toContainText(`mobile-reveal-${width}`);
    await expect(page.locator('.status')).toContainText('ready');
  });
}

test('workbench text uses the readable type scale at desktop and phone sizes', async ({ page }) => {
  for (const [width, height] of [
    [1440, 1100],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await openAppearance(page);
    await expect(page.locator('.library-empty')).toBeVisible();
    const checks: readonly (readonly [string, number])[] = [
      ['.field label', 13],
      ['.map-type-options label', 13],
      ['.density-options label', 13],
      ['.generate-button', 13],
      ['.field-bottom .text-button', 13],
      ['.choose-additions', 13],
      ['.field-hint', 12],
      ['.field-bottom > span', 12],
      ['.generate-note', 12],
      ['.status', 12],
      ['#seed', 13],
      ['#rooms', 13],
      ['.export-options-button', 13],
      ['.export-button', 13],
      ['.shortcuts-button', 13],
      ['.zoom-controls output', 13],
      ['.zoom-controls .fit', 13],
      ['.map-meta > div > span', 12],
      ['.map-meta strong', 12],
      ['.grid-toggle', 13],
      ['.save-name-label', 13],
      ['#save-name', 13],
      ['.save-button', 13],
      ['.library-empty', 13],
      ['.library-tools .text-button', 13],
    ];
    const measured = await page.evaluate((checks) => {
      const failures: { selector: string; expected: number; actual: number }[] = [];
      for (const [selector, expected] of checks) {
        const element = [...document.querySelectorAll<HTMLElement>(selector)].find((candidate) => {
          const style = getComputedStyle(candidate);
          const rect = candidate.getBoundingClientRect();
          return (
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            rect.width > 0 &&
            rect.height > 0
          );
        });
        if (!element) {
          failures.push({ selector, expected, actual: 0 });
          continue;
        }
        const actual = Number.parseFloat(getComputedStyle(element).fontSize);
        if (actual < expected) failures.push({ selector, expected, actual });
      }
      return failures;
    }, checks);
    expect(measured, `${width}px`).toEqual([]);

    await page.locator('#save-name').fill(`Scale check ${width}`);
    await page.getByRole('button', { name: 'Save map', exact: true }).click();
    await expect(page.locator('.saved-item')).toHaveCount(1);
    const savedText = await page.evaluate(() => {
      const selectors = [
        '.saved-name',
        '.saved-meta',
        '.saved-actions button',
        '.favorite-button',
        '.save-name-label',
      ];
      return selectors.map((selector) => {
        const element = document.querySelector<HTMLElement>(selector);
        return element ? Number.parseFloat(getComputedStyle(element).fontSize) : 0;
      });
    });
    expect(savedText[0]).toBeGreaterThanOrEqual(13);
    expect(savedText[1]).toBeGreaterThanOrEqual(12);
    expect(savedText[2]).toBeGreaterThanOrEqual(13);
    expect(savedText[3]).toBeGreaterThanOrEqual(13);
    const savedLibraryText = await page.evaluate(() => {
      const selectors: readonly (readonly [string, number])[] = [
        ['.library-sharing-hint', 13],
        ['.library-filters', 13],
        ['.library-count', 12],
      ];
      return selectors.flatMap(([selector, expected]) => {
        const element = document.querySelector<HTMLElement>(selector);
        if (!element) return [{ selector, expected, actual: 0 }];
        const actual = Number.parseFloat(getComputedStyle(element).fontSize);
        return actual < expected ? [{ selector, expected, actual }] : [];
      });
    });
    expect(savedLibraryText, `${width}px saved library`).toEqual([]);
    await page.evaluate(() => localStorage.clear());
  }
});

for (const [width, height] of [
  [1440, 1100],
  [390, 844],
] as const) {
  test(`interactive controls provide 44px targets at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await openAppearance(page);
    await expect(page.locator('#save-name')).toBeVisible();
    const mainSelectors = [
      '.brand',
      '.section-navigation a',
      '.map-type-options label',
      '.density-options label',
      '.text-button',
      '#seed',
      '#rooms',
      '.room-stepper button',
      '#tower-stairs, #tower-portal',
      '.generate-button',
      '.export-options-button',
      '.export-button',
      '.text-button',
      '.grid-toggle',
      '.map-history button',
      '.pin-button',
      '.focus-button',
      '.shortcuts-button',
      '.zoom-controls button',
      '.door-controls summary',
      '#save-name',
      '.save-button',
      '.library-tools .text-button',
      '.import-label',
    ];
    expect(await measureTargets(page, mainSelectors)).toEqual([]);

    await page.locator('#save-name').fill(`Targets ${width}`);
    await page.getByRole('button', { name: 'Save map', exact: true }).click();
    await expect(page.locator('.saved-item')).toHaveCount(1);
    expect(
      await measureTargets(page, [
        '.library-filters input[type="search"], .library-filters select',
        '.favorites-filter',
        '.clear-filters',
      ]),
    ).toEqual([]);
    expect(
      await measureTargets(page, [
        '.favorite-button',
        '.saved-actions button',
        '.saved-item .saved-actions button',
      ]),
    ).toEqual([]);
    await page.locator('.saved-item').getByRole('button', { name: 'Rename', exact: true }).click();
    expect(await measureTargets(page, ['.rename-form input', '.rename-form button'])).toEqual([]);
    await page.locator('.rename-form').getByRole('button', { name: 'Cancel', exact: true }).click();

    await expect(page.locator('.door-controls summary')).toHaveCSS('display', 'list-item');
    await page
      .locator('.editor-toolbar')
      .getByRole('button', { name: 'Edit objects', exact: true })
      .click();
    expect(
      await measureTargets(page, [
        '.mode-switch button',
        '.editor-toolbar select',
        '.editor-actions button',
        '.editor-actions select',
        '.brush-tools button',
      ]),
    ).toEqual([]);
    const objects = page.getByRole('combobox', { name: 'Objects on this map', exact: true });
    const option = await objects.locator('option:not([value=""])').first().getAttribute('value');
    if (!option) throw new Error('Missing editable object');
    await objects.selectOption(option);
    expect(
      await measureTargets(page, [
        '.editor-inspector button',
        '.editor-inspector input',
        '.editor-inspector .position-controls button',
      ]),
    ).toEqual([]);
    for (const name of ['Move left', 'Move up', 'Move down', 'Move right']) {
      const box = await page.getByRole('button', { name, exact: true }).boundingBox();
      if (!box) throw new Error(`Missing ${name} button`);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });
}
