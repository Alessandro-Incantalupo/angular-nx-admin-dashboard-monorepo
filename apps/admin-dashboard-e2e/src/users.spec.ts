import { expect, seedUsers, test } from './support/fake-api';
import {
  containsFocus,
  openUsersPage,
  rowNames,
  tabTo,
} from './support/users-page';

const byName = (a: string, b: string) => a.localeCompare(b);
const seedNames = seedUsers().map(u => u.name);

test.describe('users page', () => {
  test('a guest sees a read-only table', async ({ page }) => {
    const ui = await openUsersPage(page);

    await expect(ui.rows).toHaveCount(5);
    expect(await rowNames(ui.rows)).toEqual(seedNames.slice(0, 5));
    await expect(ui.table.getByText('View only')).toHaveCount(5);
    await expect(ui.table.getByRole('button', { name: /^Edit / })).toHaveCount(
      0
    );
    await expect(ui.addUser).toHaveCount(0);
    await expect(ui.pager.getByText('1–5 of 12')).toBeVisible();
  });

  test('an admin adds a user with the keyboard only', async ({ page, api }) => {
    const ui = await openUsersPage(page);

    await ui.loginAsAdmin.focus();
    await page.keyboard.press('Enter');
    await expect(ui.addUser).toBeVisible();

    await tabTo(page, ui.addUser);
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Add User Form' });
    await expect(dialog).toBeVisible();
    await expect.poll(() => containsFocus(dialog)).toBe(true);

    const name = dialog.getByRole('textbox', { name: 'Name', exact: true });
    const email = dialog.getByRole('textbox', { name: 'Email', exact: true });

    // Empty form: both errors, focus on the first invalid field.
    await tabTo(page, name);
    await page.keyboard.press('Enter');
    await expect(dialog.getByText('Name is required')).toBeVisible();
    await expect(dialog.getByText('Email is required')).toBeVisible();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(name).toBeFocused();

    // A name and an invalid email: only the email error is left.
    await page.keyboard.type('Tim Berners-Lee');
    await page.keyboard.press('Tab');
    await expect(email).toBeFocused();
    await page.keyboard.type('tim-at-example');
    await page.keyboard.press('Enter');
    await expect(dialog.getByText('Enter a valid email address')).toBeVisible();
    await expect(dialog.getByText('Name is required')).toHaveCount(0);
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toBeFocused();

    // Fixed: the dialog closes, focus returns to "Add User", the API has the user.
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('tim@example.com');
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(ui.addUser).toBeFocused();
    await expect
      .poll(() => api.users.find(u => u.email === 'tim@example.com'))
      .toMatchObject({
        name: 'Tim Berners-Lee',
        role: 'user',
        status: 'active',
      });
    await expect(ui.pager.getByText('1–5 of 13')).toBeVisible();
    await expect(ui.rows).toHaveCount(5);
  });

  test('Escape closes the add dialog without adding anything', async ({
    page,
    api,
  }) => {
    const ui = await openUsersPage(page);

    await ui.loginAsAdmin.focus();
    await page.keyboard.press('Enter');
    await expect(ui.addUser).toBeVisible();
    await tabTo(page, ui.addUser);
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Add User Form' });
    await expect(dialog).toBeVisible();

    const name = dialog.getByRole('textbox', { name: 'Name', exact: true });
    await tabTo(page, name);
    await page.keyboard.type('Nobody');
    await page.keyboard.press('Escape');

    await expect(dialog).toBeHidden();
    await expect(ui.addUser).toBeFocused();
    await expect(ui.pager.getByText('1–5 of 12')).toBeVisible();
    expect(api.users).toHaveLength(12);
    expect(
      api.requests.filter(r => r.method === 'POST' && r.path === '/users')
    ).toEqual([]);
  });

  test('an admin deletes a user after confirming', async ({ page, api }) => {
    const ui = await openUsersPage(page);
    await ui.loginAsAdmin.click();

    const deleteAlan = page.getByRole('button', { name: 'Delete Alan Turing' });
    const confirm = page.getByRole('alertdialog', { name: 'Delete user?' });
    const alanCell = ui.table.getByRole('cell', {
      name: 'Alan Turing',
      exact: true,
    });

    // Escape cancels: nothing deleted, focus back on the button that opened it.
    await deleteAlan.click();
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText('Alan Turing will be removed.');
    await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(alanCell).toBeVisible();
    await expect(deleteAlan).toBeFocused();
    expect(api.users.map(u => u.name)).toContain('Alan Turing');

    // Delete: the row goes, focus lands on the page heading.
    await deleteAlan.click();
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(alanCell).toHaveCount(0);
    expect(api.users.map(u => u.name)).not.toContain('Alan Turing');
    await expect(ui.heading).toBeFocused();
    await expect(ui.pager.getByText('1–5 of 11')).toBeVisible();
    await expect(ui.rows).toHaveCount(5);
  });

  test('an admin edits a user', async ({ page, api }) => {
    const ui = await openUsersPage(page);
    await ui.loginAsAdmin.click();

    await page.getByRole('button', { name: 'Edit Ada Lovelace' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit user' });
    await expect(dialog).toBeVisible();

    const name = dialog.getByRole('textbox', { name: 'Name', exact: true });
    await expect(name).toHaveValue('Ada Lovelace');
    await expect(
      dialog.getByRole('textbox', { name: 'Email', exact: true })
    ).toHaveValue('ada@example.com');
    await expect(
      dialog.getByRole('combobox', { name: 'Role', exact: true })
    ).toHaveValue('admin');
    await expect(
      dialog.getByRole('combobox', { name: 'Status', exact: true })
    ).toHaveValue('active');

    await name.fill('Ada King');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect(dialog).toBeHidden();
    await expect(
      ui.table.getByRole('cell', { name: 'Ada King', exact: true })
    ).toBeVisible();
    await expect(
      ui.table.getByRole('cell', { name: 'Ada Lovelace', exact: true })
    ).toHaveCount(0);
    const put = api.requests.find(r => r.method === 'PUT');
    expect(put).toMatchObject({
      path: '/users/u4',
      body: { name: 'Ada King', email: 'ada@example.com' },
    });
    expect(api.users.find(u => u.id === 'u4')?.name).toBe('Ada King');
  });

  test('sorting and paging work with the keyboard', async ({ page }) => {
    const ui = await openUsersPage(page);
    const nameHeader = ui.table.getByRole('columnheader', {
      name: 'Name',
      exact: true,
    });
    const sortByName = nameHeader.getByRole('button', { name: 'Name' });
    const firstPage = seedNames.slice(0, 5);

    await tabTo(page, sortByName);
    await page.keyboard.press('Enter');
    await expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
    expect(await rowNames(ui.rows)).toEqual([...firstPage].sort(byName));

    await page.keyboard.press('Enter');
    await expect(nameHeader).toHaveAttribute('aria-sort', 'descending');
    expect(await rowNames(ui.rows)).toEqual(
      [...firstPage].sort(byName).reverse()
    );

    // Next page: new rows, focus stays on Next.
    const next = ui.pager.getByRole('button', { name: 'Next' });
    await tabTo(page, next);
    await page.keyboard.press('Enter');
    await expect(ui.pager.getByText('6–10 of 12')).toBeVisible();
    await expect
      .poll(() => rowNames(ui.rows))
      .toEqual(seedNames.slice(5, 10).sort(byName).reverse());
    await expect(next).toBeFocused();

    // Ten rows per page: back to the first page.
    const pageSize = ui.pager.getByLabel('Rows per page');
    await tabTo(page, pageSize, { backwards: true });
    await page.keyboard.press('ArrowDown');
    await expect(pageSize).toHaveValue('10');
    await expect(ui.pager.getByText('1–10 of 12')).toBeVisible();
    await expect(ui.rows).toHaveCount(10);
  });
});
