import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  input,
  model,
  output,
  TemplateRef,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { ButtonDirective } from '../button/button.directive';
import { CellContext, CellDefDirective } from './cell-def.directive';
import { DataTableColumn, PageChange, SortState } from './data-table.types';

let nextId = 0;

type CellValue = string | number | null | undefined;

function isEmpty(value: CellValue): boolean {
  return value === null || value === undefined || value === '';
}

/** Numbers numerically, everything else as text ignoring case and accents. */
function compareValues(a: CellValue, b: CellValue): number {
  if (isEmpty(a) || isEmpty(b)) {
    return 0;
  }
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  return String(a).localeCompare(String(b), undefined, {
    sensitivity: 'base',
  });
}

/**
 * A data table on a native `<table>`, with sortable headers, custom cell
 * templates and an optional pager (the server slices the rows; the table only
 * reports page changes).
 *
 * ```html
 * <ds-data-table caption="Users" [rows]="users()" [columns]="columns"
 *   [(sort)]="sort" [page]="page()" [total]="total()" (pageChange)="load($event)">
 *   <ng-template dsCell="actions" let-row>
 *     <button dsButton size="sm" variant="ghost">Edit {{ row.name }}</button>
 *   </ng-template>
 * </ds-data-table>
 * ```
 */
@Component({
  selector: 'ds-data-table',
  imports: [NgTemplateOutlet, ButtonDirective],
  host: { class: 'flex flex-col gap-3' },
  template: `
    <div
      class="border-border bg-card text-card-foreground overflow-x-auto rounded-lg border"
    >
      <table class="min-w-full text-left text-sm">
        <caption
          class="text-foreground px-4 py-3 text-left font-medium"
          [class.sr-only]="captionHidden()"
        >
          {{
            caption()
          }}
        </caption>
        <thead class="bg-muted text-muted-foreground">
          <tr>
            @for (col of columns(); track col.key) {
              <th
                class="px-4 py-3 font-medium"
                scope="col"
                [attr.aria-sort]="ariaSort(col.key)"
                [class.text-right]="col.align === 'end'"
              >
                @if (col.sortable) {
                  <button
                    class="hover:text-foreground focus-visible:outline-primary -mx-1 inline-flex min-h-6 items-center gap-1 rounded-sm px-1 font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
                    type="button"
                    (click)="toggleSort(col.key)"
                  >
                    {{ col.header }}
                    <span aria-hidden="true">{{ arrow(col.key) }}</span>
                  </button>
                } @else {
                  {{ col.header }}
                }
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of sortedRows(); track rowKey()(row); let i = $index) {
            <tr class="border-border hover:bg-muted/50 border-t">
              @for (col of columns(); track col.key) {
                <td class="px-4 py-3" [class.text-right]="col.align === 'end'">
                  @let tpl = cellTemplates().get(col.key);
                  @if (tpl) {
                    <ng-container
                      *ngTemplateOutlet="
                        tpl;
                        context: { $implicit: row, index: i }
                      "
                    />
                  } @else {
                    {{ display(row, col) }}
                  }
                </td>
              }
            </tr>
          } @empty {
            <tr class="border-border border-t">
              <td
                class="text-muted-foreground px-4 py-6 text-center"
                [attr.colspan]="columns().length"
              >
                {{ emptyText() }}
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    @if (pager(); as p) {
      <nav
        class="flex flex-wrap items-center justify-end gap-3 text-sm"
        [attr.aria-label]="pagerLabel() ?? caption() + ' pages'"
      >
        <div class="flex items-center gap-2">
          <label class="text-muted-foreground" [for]="pageSizeId">
            {{ pageSizeLabel() }}
          </label>
          <select
            class="border-border bg-card text-card-foreground focus-visible:outline-primary h-8 rounded-md border px-2 focus-visible:outline-2 focus-visible:outline-offset-2"
            [id]="pageSizeId"
            (change)="onPageSize($event)"
          >
            @for (size of sizeOptions(); track size) {
              <option [selected]="size === pageSize()" [value]="size">
                {{ size }}
              </option>
            }
          </select>
        </div>
        <p class="text-muted-foreground" aria-live="polite">
          {{ rangeLabel()(p.from, p.to, p.total) }}
        </p>
        <div class="flex items-center gap-2">
          <button
            dsButton
            size="sm"
            variant="secondary"
            [disabled]="p.page <= 1"
            (click)="goTo(p.page - 1)"
          >
            {{ previousLabel() }}
          </button>
          <button
            dsButton
            size="sm"
            variant="secondary"
            [disabled]="p.page >= p.lastPage"
            (click)="goTo(p.page + 1)"
          >
            {{ nextLabel() }}
          </button>
        </div>
      </nav>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataTableComponent<T> {
  readonly rows = input.required<T[]>();
  readonly columns = input.required<DataTableColumn<T>[]>();
  /** The table's accessible name, rendered in `<caption>`. */
  readonly caption = input.required<string>();
  /** Hides the caption visually; it stays the table's name. */
  readonly captionHidden = input(false, { transform: booleanAttribute });
  readonly rowKey = input<(row: T) => unknown>((row: T) => row);
  readonly emptyText = input('No data');
  readonly sort = model<SortState>(null);

  /** Current page, 1-based. */
  readonly page = input(1);
  readonly pageSize = input(10);
  /** Total rows on the server; `null` (or 0) hides the pager. */
  readonly total = input<number | null>(null);
  readonly pageSizeOptions = input<number[]>([5, 10, 20]);
  readonly previousLabel = input('Previous');
  readonly nextLabel = input('Next');
  readonly pageSizeLabel = input('Rows per page');
  /** The pager's accessible name; defaults to `"<caption> pages"`. */
  readonly pagerLabel = input<string>();
  readonly rangeLabel = input<
    (from: number, to: number, total: number) => string
  >((from, to, total) => `${from}–${to} of ${total}`);

  readonly pageChange = output<PageChange>();

  protected readonly pageSizeId = `ds-data-table-${nextId++}-page-size`;

  private readonly cellDefs = contentChildren(CellDefDirective);
  protected readonly cellTemplates = computed(() => {
    const map = new Map<string, TemplateRef<CellContext>>();
    for (const def of this.cellDefs()) {
      map.set(def.dsCell(), def.template);
    }
    return map;
  });

  protected readonly sortedRows = computed(() => {
    const rows = this.rows();
    const sort = this.sort();
    if (!sort) {
      return rows;
    }
    const col = this.columns().find(c => c.key === sort.key);
    if (!col) {
      return rows;
    }
    const factor = sort.direction === 'ascending' ? 1 : -1;
    return rows
      .map((row, index) => ({ row, index, value: this.valueOf(row, col) }))
      .sort((a, b) => {
        // Empty values stay last in both directions.
        if (isEmpty(a.value) !== isEmpty(b.value)) {
          return isEmpty(a.value) ? 1 : -1;
        }
        return factor * compareValues(a.value, b.value) || a.index - b.index;
      })
      .map(entry => entry.row);
  });

  protected readonly sizeOptions = computed(() => {
    const options = new Set(this.pageSizeOptions());
    options.add(this.pageSize());
    return [...options].sort((a, b) => a - b);
  });

  protected readonly pager = computed(() => {
    const total = this.total();
    if (typeof total !== 'number' || total <= 0) {
      return null;
    }
    const pageSize = Math.max(1, this.pageSize());
    const lastPage = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, this.page()), lastPage);
    const from = (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);
    return { page, lastPage, from, to, total };
  });

  protected ariaSort(key: string): 'ascending' | 'descending' | null {
    const sort = this.sort();
    return sort?.key === key ? sort.direction : null;
  }

  protected arrow(key: string): string {
    const direction = this.ariaSort(key);
    return direction === 'ascending'
      ? '▲'
      : direction === 'descending'
        ? '▼'
        : '↕';
  }

  /** Unsorted → ascending → descending → ascending; another column starts at ascending. */
  protected toggleSort(key: string): void {
    const sort = this.sort();
    const direction =
      sort?.key === key && sort.direction === 'ascending'
        ? 'descending'
        : 'ascending';
    this.sort.set({ key, direction });
  }

  protected display(row: T, col: DataTableColumn<T>): string | number {
    return this.valueOf(row, col) ?? '';
  }

  protected goTo(page: number): void {
    this.pageChange.emit({ page, pageSize: this.pageSize() });
  }

  protected onPageSize(event: Event): void {
    const pageSize = Number((event.target as HTMLSelectElement).value);
    this.pageChange.emit({ page: 1, pageSize });
  }

  private valueOf(row: T, col: DataTableColumn<T>): CellValue {
    if (col.value) {
      return col.value(row);
    }
    return (row as Record<string, unknown>)[col.key] as CellValue;
  }
}
