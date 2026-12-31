import { expect, test } from '@playwright/test';

test('the main workbench loads its self-hosted faces and uses the authored type roles', async ({
  page,
}) => {
  const requests: string[] = [];
  const fontResponses: { url: string; status: number }[] = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  page.on('response', (response) => {
    if (response.url().includes('/fonts/')) {
      fontResponses.push({ url: response.url(), status: response.status() });
    }
  });

  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/');
  await expect(page.locator('.library-empty')).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  await expect(page).toHaveTitle('Encounter Map Forge — Tabletop encounter map workbench');
  await expect(page.locator('.brand-name')).toHaveText('Encounter Map Forge');
  await expect(page.locator('.local-badge')).toContainText('Browser-local');
  await expect(page.locator('header .brand-subtitle, header .header-note')).toHaveCount(0);
  await expect(page.locator('.intro .eyebrow, .edition, .section-number')).toHaveCount(0);
  await expect(page.locator('app-root > footer > span')).toHaveText([
    'No accounts.',
    'Your maps stay in this browser.',
  ]);

  const evidence = await page.evaluate(() => {
    const style = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`Missing ${selector}`);
      const computed = getComputedStyle(element);
      return {
        family: computed.fontFamily,
        size: Number.parseFloat(computed.fontSize),
        weight: Number.parseInt(computed.fontWeight, 10),
      };
    };
    return {
      fonts: {
        display: document.fonts.check('500 36px Newsreader'),
        ui: document.fonts.check('400 16px "Source Sans 3"'),
        mono: document.fonts.check('500 14px "IBM Plex Mono"'),
      },
      loadedFamilies: [
        ...new Set(
          [...document.fonts]
            .filter((face) => face.status === 'loaded')
            .map((face) => face.family.replace(/['"]/g, '')),
        ),
      ],
      roles: {
        brand: style('.brand'),
        display: style('h1'),
        lead: style('.intro-copy'),
        body: style('#seed'),
        action: style('.generate-button'),
        meta: style('app-root > footer > span'),
        data: style('.map-meta .seed-summary'),
      },
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });

  expect(evidence.fonts).toEqual({ display: true, ui: true, mono: true });
  expect(evidence.loadedFamilies).toEqual(
    expect.arrayContaining(['Newsreader', 'Source Sans 3', 'IBM Plex Mono']),
  );
  expect(evidence.roles.brand.family).toContain('Newsreader');
  expect(evidence.roles.brand.size).toBe(20);
  expect(evidence.roles.brand.weight).toBe(600);
  expect(evidence.roles.display.family).toContain('Newsreader');
  expect(evidence.roles.display.size).toBe(36);
  expect(evidence.roles.display.weight).toBe(500);
  expect(evidence.roles.lead.family).toContain('Source Sans 3');
  expect(evidence.roles.lead.size).toBe(16);
  expect(evidence.roles.action.family).toContain('Source Sans 3');
  expect(evidence.roles.action.size).toBe(14);
  expect(evidence.roles.action.weight).toBe(600);
  expect(evidence.roles.meta.family).toContain('Source Sans 3');
  expect(evidence.roles.meta.size).toBe(12);
  expect(evidence.roles.data.family).toContain('IBM Plex Mono');
  expect(evidence.roles.data.size).toBe(13);
  expect(evidence.overflow).toBe(false);

  expect(fontResponses.length).toBeGreaterThanOrEqual(3);
  for (const font of fontResponses) {
    expect(font.url).toMatch(/\/fonts\/[a-z0-9-]+\.woff2$/);
    expect([200, 304]).toContain(font.status);
  }
  for (const request of requests) {
    expect(new URL(request).origin).toBe(new URL(page.url()).origin);
  }
});

test('the library clears the footer and narrow saved cards stay readable without overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/');
  await expect(page.locator('.library-empty')).toBeVisible();
  const longName = 'The Impossibly Long Expedition Map of the Sunken Observatory';
  await page.locator('#save-name').fill(longName);
  await page.getByRole('button', { name: 'Save map', exact: true }).click();
  await expect(page.locator('.saved-item')).toHaveCount(1);

  const gap = () =>
    page.evaluate(() => {
      const library = document.querySelector('.library');
      const footer = document.querySelector('app-root > footer');
      if (!library || !footer) throw new Error('Missing library or footer');
      const libraryBox = library.getBoundingClientRect();
      const footerBox = footer.getBoundingClientRect();
      return {
        pixels: footerBox.top + scrollY - (libraryBox.bottom + scrollY),
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });

  expect(await gap()).toMatchObject({ overflow: false });
  expect((await gap()).pixels).toBeGreaterThanOrEqual(31.5);

  for (const width of [390, 320] as const) {
    await page.setViewportSize({ width, height: 844 });
    const metrics = await gap();
    expect(metrics.overflow, `${width}px`).toBe(false);
    expect(metrics.pixels, `${width}px footer clearance`).toBeGreaterThanOrEqual(23.5);

    const type = await page.evaluate(() => {
      const read = (selector: string) => {
        const element = document.querySelector<HTMLElement>(selector);
        if (!element) throw new Error(`Missing ${selector}`);
        const computed = getComputedStyle(element);
        return {
          family: computed.fontFamily,
          size: Number.parseFloat(computed.fontSize),
        };
      };
      return { brand: read('.brand'), heading: read('h1'), saved: read('.saved-name') };
    });
    expect(type.brand.family, `${width}px brand`).toContain('Newsreader');
    expect(type.brand.size, `${width}px brand`).toBe(18);
    expect(type.heading.family, `${width}px heading`).toContain('Newsreader');
    expect(type.heading.size, `${width}px heading`).toBe(26);
    expect(type.saved.family, `${width}px saved name`).toContain('Newsreader');
    expect(type.saved.size, `${width}px saved name`).toBe(16);
  }

  const card = page.locator('.saved-item').first();
  const cardMetrics = await card.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const name = element.querySelector<HTMLElement>('.saved-name');
    const thumb = element.querySelector<HTMLElement>('.thumb');
    if (!name || !thumb) throw new Error('Missing saved card parts');
    const nameBox = name.getBoundingClientRect();
    const thumbBox = thumb.getBoundingClientRect();
    const buttons = [...element.querySelectorAll<HTMLElement>('.saved-actions button')].map(
      (button) => button.getBoundingClientRect(),
    );
    return {
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      thumbWidth: thumbBox.width,
      cardWidth: rect.width,
      nameInside:
        nameBox.left >= rect.left - 0.5 &&
        nameBox.right <= rect.right + 0.5 &&
        name.scrollWidth <= name.clientWidth + 1,
      buttonsInside: buttons.every(
        (box) => box.left >= rect.left - 0.5 && box.right <= rect.right + 0.5,
      ),
    };
  });
  expect(cardMetrics.scrollWidth).toBeLessThanOrEqual(cardMetrics.clientWidth + 1);
  expect(cardMetrics.thumbWidth).toBeGreaterThanOrEqual(cardMetrics.cardWidth - 3);
  expect(cardMetrics.nameInside).toBe(true);
  expect(cardMetrics.buttonsInside).toBe(true);
  await expect(page.locator('.saved-name')).toHaveText(longName);
});
