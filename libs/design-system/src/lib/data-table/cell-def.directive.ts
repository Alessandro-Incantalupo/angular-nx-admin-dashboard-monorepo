import { Directive, inject, input, TemplateRef } from '@angular/core';

/** The context a cell template receives: the row as `let-row` and its index. */
export interface CellContext<T = any> {
  $implicit: T;
  index: number;
}

/**
 * A custom cell template for one column of `ds-data-table`.
 *
 * ```html
 * <ng-template dsCell="actions" let-row>
 *   <button dsButton size="sm" variant="ghost">Edit {{ row.name }}</button>
 * </ng-template>
 * ```
 */
@Directive({ selector: 'ng-template[dsCell]' })
export class CellDefDirective {
  /** The key of the column this template renders. */
  readonly dsCell = input.required<string>();
  readonly template = inject<TemplateRef<CellContext>>(TemplateRef);

  /** Types `let-row` in the template; Angular only reads the signature. */
  /* eslint-disable @typescript-eslint/no-unused-vars */
  static ngTemplateContextGuard(
    _dir: CellDefDirective,
    ctx: unknown
  ): ctx is CellContext {
    return true;
  }
  /* eslint-enable @typescript-eslint/no-unused-vars */
}
