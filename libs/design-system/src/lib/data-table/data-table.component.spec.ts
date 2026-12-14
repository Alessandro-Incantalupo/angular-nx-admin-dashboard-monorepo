import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ButtonDirective } from '../button/button.directive';
import { CellDefDirective } from './cell-def.directive';
import { DataTableComponent } from './data-table.component';
import { DataTableColumn, PageChange, SortState } from './data-table.types';

type User = { id: number; name: string; age: number; first: string };

const USERS: User[] = [
  { id: 1, name: 'bianchi', age: 9, first: 'Anna' },
  { id: 2, name: 'Rossi', age: 100, first: 'Luca' },
  { id: 3, name: 'Àlvarez', age: 25, first: 'Marta' },
];

@Component({
  imports: [DataTableComponent, CellDefDirective, ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ds-data-table
      caption="Users"
      [captionHidden]="captionHidden()"
      [columns]="columns()"
      [rowKey]="byId"
      [rows]="rows()"
      [page]="page()"
      [pageSize]="pageSize()"
      [total]="total()"
      [(sort)]="sort"
      (pageChange)="changes.push($event)"
    >
      <ng-template dsCell="actions" let-row let-i="index">
        <button dsButton size="sm" variant="ghost">
          Edit {{ row.first }} #{{ i }}
        </button>
      </ng-template>
    </ds-data-table>
  `,
})
class HostComponent {
  readonly rows = signal<User[]>(USERS);
  readonly columns = signal<DataTableColumn<User>[]>([
    { key: 'name', header: 'Name', sortable: true },
    { key: 'age', header: 'Age', sortable: true, align: 'end' },
    {
      key: 'full',
      header: 'Full name',
      value: u => `${u.first} ${u.name}`,
    },
    { key: 'actions', header: 'Actions' },
  ]);
  readonly captionHidden = signal(false);
  readonly sort = signal<SortState>(null);
  readonly page = signal(1);
  readonly pageSize = signal(5);
  readonly total = signal<number | null>(null);
  readonly changes: PageChange[] = [];
  readonly byId = (u: User) => u.id;
}

describe('DataTableComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const update = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
    };
    const headers = () =>
      Array.from(el.querySelectorAll<HTMLTableCellElement>('thead th'));
    const header = (text: string) =>
      headers().find(th =>
        th.textContent?.includes(text)
      ) as HTMLTableCellElement;
    const bodyRows = () =>
      Array.from(el.querySelectorAll<HTMLTableRowElement>('tbody tr'));
    const column = (index: number) =>
      bodyRows().map(tr => tr.cells[index].textContent?.trim());
    return {
      fixture,
      host: fixture.componentInstance,
      el,
      update,
      headers,
      header,
      bodyRows,
      column,
    };
  }

  it('names the table with its caption, and keeps it when the caption is hidden', async () => {
    const { el, host, update } = await setup();
    const table = el.querySelector('table') as HTMLTableElement;
    expect(table.caption?.textContent?.trim()).toBe('Users');
    expect(table.caption?.classList).not.toContain('sr-only');

    host.captionHidden.set(true);
    await update();
    expect(table.caption?.textContent?.trim()).toBe('Users');
    expect(table.caption?.classList).toContain('sr-only');
  });

  it('renders column headers with scope="col" in a styled wrapper', async () => {
    const { el, headers } = await setup();
    expect(
      headers().map(th => th.textContent?.replace(/[▲▼↕]/g, '').trim())
    ).toEqual(['Name', 'Age', 'Full name', 'Actions']);
    for (const th of headers()) {
      expect(th.getAttribute('scope')).toBe('col');
      expect(th.hasAttribute('aria-sort')).toBe(false);
    }
    expect(el.querySelector('div')?.classList).toContain('overflow-x-auto');
  });

  it('prints values via key and via value(), and right-aligns end columns', async () => {
    const { column, bodyRows } = await setup();
    expect(column(0)).toEqual(['bianchi', 'Rossi', 'Àlvarez']);
    expect(column(1)).toEqual(['9', '100', '25']);
    expect(column(2)).toEqual(['Anna bianchi', 'Luca Rossi', 'Marta Àlvarez']);
    expect(bodyRows()[0].cells[1].classList).toContain('text-right');
  });

  it('renders a custom cell template per row with the row context', async () => {
    const { bodyRows } = await setup();
    const buttons = bodyRows().map(
      tr => tr.cells[3].querySelector('button') as HTMLButtonElement
    );
    expect(buttons.map(b => b.textContent?.trim())).toEqual([
      'Edit Anna #0',
      'Edit Luca #1',
      'Edit Marta #2',
    ]);
    expect(buttons[0].getAttribute('type')).toBe('button');
  });

  it('shows the empty text in one cell spanning all columns', async () => {
    const { host, update, bodyRows } = await setup();
    host.rows.set([]);
    await update();
    const rows = bodyRows();
    expect(rows.length).toBe(1);
    expect(rows[0].cells.length).toBe(1);
    expect(rows[0].cells[0].getAttribute('colspan')).toBe('4');
    expect(rows[0].cells[0].textContent?.trim()).toBe('No data');
  });

  it('cycles sort on a header button and sorts strings ignoring case and accents', async () => {
    const { host, update, header, column } = await setup();
    const name = header('Name');
    const age = header('Age');
    const button = name.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('type')).toBe('button');
    expect(button.querySelector('[aria-hidden="true"]')?.textContent).toBe(
      '↕'
    );
    expect(header('Full name').querySelector('button')).toBeNull();

    button.click();
    await update();
    expect(name.getAttribute('aria-sort')).toBe('ascending');
    expect(age.hasAttribute('aria-sort')).toBe(false);
    expect(host.sort()).toEqual({ key: 'name', direction: 'ascending' });
    expect(column(0)).toEqual(['Àlvarez', 'bianchi', 'Rossi']);
    expect(button.querySelector('[aria-hidden="true"]')?.textContent).toBe('▲');

    button.click();
    await update();
    expect(name.getAttribute('aria-sort')).toBe('descending');
    expect(column(0)).toEqual(['Rossi', 'bianchi', 'Àlvarez']);
    expect(button.querySelector('[aria-hidden="true"]')?.textContent).toBe('▼');

    button.click();
    await update();
    expect(name.getAttribute('aria-sort')).toBe('ascending');
  });

  it('sorts numbers numerically and starts another column at ascending', async () => {
    const { update, header, column } = await setup();
    const nameButton = header('Name').querySelector(
      'button'
    ) as HTMLButtonElement;
    nameButton.click();
    await update();
    nameButton.click();
    await update();

    (header('Age').querySelector('button') as HTMLButtonElement).click();
    await update();
    expect(header('Age').getAttribute('aria-sort')).toBe('ascending');
    expect(header('Name').hasAttribute('aria-sort')).toBe(false);
    expect(column(1)).toEqual(['9', '25', '100']);
  });

  it('follows a sort set from outside (two-way binding)', async () => {
    const { host, update, header, column } = await setup();
    host.sort.set({ key: 'age', direction: 'descending' });
    await update();
    expect(header('Age').getAttribute('aria-sort')).toBe('descending');
    expect(column(1)).toEqual(['100', '25', '9']);
  });

  describe('pager', () => {
    async function withPager(total: number, page = 1) {
      const ctx = await setup();
      ctx.host.total.set(total);
      ctx.host.page.set(page);
      await ctx.update();
      const nav = ctx.el.querySelector('nav') as HTMLElement;
      const buttons = Array.from(nav.querySelectorAll('button'));
      return {
        ...ctx,
        nav,
        previous: buttons.find(
          b => b.textContent?.trim() === 'Previous'
        ) as HTMLButtonElement,
        next: buttons.find(
          b => b.textContent?.trim() === 'Next'
        ) as HTMLButtonElement,
        range: nav.querySelector('[aria-live="polite"]') as HTMLElement,
        select: nav.querySelector('select') as HTMLSelectElement,
      };
    }

    it('is hidden without a total', async () => {
      const { el, host, update } = await setup();
      expect(el.querySelector('nav')).toBeNull();
      host.total.set(0);
      await update();
      expect(el.querySelector('nav')).toBeNull();
    });

    it('shows a labelled nav with the range in a live region', async () => {
      const { nav, range, host, update } = await withPager(12, 2);
      expect(nav.getAttribute('aria-label')).toBe('Users pages');
      expect(range.textContent?.trim()).toBe('6–10 of 12');
      host.page.set(3);
      await update();
      expect(range.textContent?.trim()).toBe('11–12 of 12');
    });

    it('disables Previous on page 1 and emits the next page with the same size', async () => {
      const { previous, next, host } = await withPager(12);
      expect(previous.disabled).toBe(true);
      expect(next.disabled).toBe(false);
      next.click();
      expect(host.changes).toEqual([{ page: 2, pageSize: 5 }]);
    });

    it('disables Next on the last page and emits the previous page', async () => {
      const { previous, next, host } = await withPager(12, 3);
      expect(next.disabled).toBe(true);
      expect(previous.disabled).toBe(false);
      previous.click();
      expect(host.changes).toEqual([{ page: 2, pageSize: 5 }]);
    });

    it('has a labelled page-size select that resets to page 1', async () => {
      const { el, select, host } = await withPager(40, 3);
      const label = el.querySelector(`label[for="${select.id}"]`);
      expect(select.id).toBeTruthy();
      expect(label?.textContent?.trim()).toBe('Rows per page');
      expect(select.value).toBe('5');
      expect(Array.from(select.options).map(o => o.value)).toEqual([
        '5',
        '10',
        '20',
      ]);

      select.value = '20';
      select.dispatchEvent(new Event('change'));
      expect(host.changes).toEqual([{ page: 1, pageSize: 20 }]);
    });
  });
});
