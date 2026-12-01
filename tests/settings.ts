import type { Page } from '@playwright/test';

/** Settings stay mounted inside native disclosures; expand before interacting. */
export async function openAppearance(page: Page): Promise<void> {
  const section = page
    .locator('details.settings-section')
    .filter({ has: page.getByText('Appearance & furnishings', { exact: true }) });
  if (!(await section.evaluate((node) => node instanceof HTMLDetailsElement && node.open)))
    await section.locator(':scope > summary').click();
}
