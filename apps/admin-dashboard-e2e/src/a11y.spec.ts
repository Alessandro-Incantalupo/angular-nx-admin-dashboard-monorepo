import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from './support/fake-api';
import { openUsersPage } from './support/users-page';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * The parts this suite answers for: the users page itself (heading, its own buttons,
 * the data table, the add/edit/delete dialogs and their forms). The app shell
 * (header, sidebar, footer, toasts) and the page's older widgets (abilities card,
 * role selector) have known violations outside the design system: they are scanned
 * on the full page and attached to the report, but not asserted here.
 */
function scopedAxe(page: Page): AxeBuilder {
  return new AxeBuilder({ page })
    .withTags(WCAG_TAGS)
    .include('app-user-list')
    .exclude('app-user-abilities')
    .exclude('app-role-selector');
}

/** The open modal only (the page behind it is inert). */
function dialogAxe(page: Page): AxeBuilder {
  return new AxeBuilder({ page }).withTags(WCAG_TAGS).include('dialog[open]');
}

/** Short form of a violation list: rule, count and targets. */
function summary(results: Awaited<ReturnType<AxeBuilder['analyze']>>) {
  return results.violations.map(v => ({
    rule: v.id,
    impact: v.impact,
    count: v.nodes.length,
    targets: v.nodes.map(n => n.target.join(' ')),
    why: v.nodes[0]?.failureSummary,
  }));
}

async function attachFullPageScan(page: Page, testInfo: TestInfo) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  await testInfo.attach('axe-full-page.json', {
    body: JSON.stringify(summary(results), null, 2),
    contentType: 'application/json',
  });
}

async function openAsAdmin(page: Page) {
  const ui = await openUsersPage(page);
  await ui.loginAsAdmin.click();
  await expect(ui.addUser).toBeVisible();
  return ui;
}

test.describe('accessibility (axe, WCAG 2.1 A/AA)', () => {
  test('the users page as admin', async ({ page }, testInfo) => {
    await openAsAdmin(page);
    await attachFullPageScan(page, testInfo);

    expect(summary(await scopedAxe(page).analyze())).toEqual([]);
  });

  test('the add user dialog', async ({ page }) => {
    const ui = await openAsAdmin(page);
    await ui.addUser.click();
    await expect(
      page.getByRole('dialog', { name: 'Add User Form' })
    ).toBeVisible();

    const results = await dialogAxe(page).analyze();
    expect(summary(results)).toEqual([]);
  });

  test('the add user dialog with field errors', async ({ page }) => {
    const ui = await openAsAdmin(page);
    await ui.addUser.click();
    const dialog = page.getByRole('dialog', { name: 'Add User Form' });
    await dialog.getByRole('button', { name: 'Add User', exact: true }).click();
    await expect(dialog.getByText('Name is required')).toBeVisible();

    const results = await dialogAxe(page).analyze();
    expect(summary(results)).toEqual([]);
  });

  test('the edit dialog', async ({ page }) => {
    await openAsAdmin(page);
    await page.getByRole('button', { name: 'Edit Ada Lovelace' }).click();
    await expect(page.getByRole('dialog', { name: 'Edit user' })).toBeVisible();

    const results = await dialogAxe(page).analyze();
    expect(summary(results)).toEqual([]);
  });

  test('the delete confirmation', async ({ page }) => {
    await openAsAdmin(page);
    await page.getByRole('button', { name: 'Delete Alan Turing' }).click();
    await expect(
      page.getByRole('alertdialog', { name: 'Delete user?' })
    ).toBeVisible();

    const results = await dialogAxe(page).analyze();
    expect(summary(results)).toEqual([]);
  });
});
