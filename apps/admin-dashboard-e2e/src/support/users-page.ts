import { expect, type Locator, type Page } from '@playwright/test';

/** Presses Tab (or Shift+Tab) until `target` has focus, like a keyboard user would. */
export async function tabTo(
  page: Page,
  target: Locator,
  { backwards = false, max = 80 } = {}
): Promise<void> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(backwards ? 'Shift+Tab' : 'Tab');
    if (await isFocused(target)) return;
  }
  throw new Error(`${max} presses of Tab never reached ${target}`);
}

export function isFocused(target: Locator): Promise<boolean> {
  return target.evaluate(el => el === el.ownerDocument.activeElement);
}

/** True when focus is on `container` or inside it. */
export function containsFocus(container: Locator): Promise<boolean> {
  return container.evaluate(el => el.contains(el.ownerDocument.activeElement));
}

/** The users page, located the way a screen reader user finds it. */
export function usersPage(page: Page) {
  const table = page.getByRole('table', { name: 'Users' });
  const pager = page.getByRole('navigation', { name: 'User pages' });
  return {
    heading: page.getByRole('heading', { name: 'User List', level: 1 }),
    table,
    /** Body rows only (the header row has column headers, not cells). */
    rows: table.getByRole('row').filter({ has: page.getByRole('cell') }),
    pager,
    addUser: page.getByRole('button', { name: 'Add User', exact: true }),
    loginAsAdmin: page.getByRole('button', { name: 'Login as Admin' }),
  };
}

/** The first cell (the name) of every body row, in order. */
export async function rowNames(rows: Locator): Promise<string[]> {
  const names: string[] = [];
  for (const row of await rows.all()) {
    names.push(
      ((await row.getByRole('cell').first().textContent()) ?? '').trim()
    );
  }
  return names;
}

export async function openUsersPage(page: Page) {
  const ui = usersPage(page);
  await page.goto('/users');
  await expect(ui.rows).toHaveCount(5);
  return ui;
}
