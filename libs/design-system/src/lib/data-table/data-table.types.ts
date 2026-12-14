/** One column of a `ds-data-table`. When `value` is absent the cell reads `row[key]`. */
export type DataTableColumn<T> = {
  key: string;
  header: string;
  sortable?: boolean;
  value?: (row: T) => string | number | null | undefined;
  align?: 'start' | 'end';
};

/** The sorted column and direction, or `null` when the rows keep their given order. */
export type SortState = {
  key: string;
  direction: 'ascending' | 'descending';
} | null;

/** Emitted by the pager: the page (1-based) and page size the server should return. */
export type PageChange = { page: number; pageSize: number };
