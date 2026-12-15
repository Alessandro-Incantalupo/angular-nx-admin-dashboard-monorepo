import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  input,
} from '@angular/core';

import {
  DS_TEXT_FIELD,
  DsTextFieldContext,
  InputDirective,
} from './input.directive';

let nextId = 0;

/**
 * A labelled form field around a native control marked with `dsInput`.
 *
 * ```html
 * <ds-text-field label="Email" hint="We never share it" [error]="emailError()" required>
 *   <input dsInput type="email" formControlName="email" />
 * </ds-text-field>
 * ```
 */
@Component({
  selector: 'ds-text-field',
  providers: [{ provide: DS_TEXT_FIELD, useExisting: TextFieldComponent }],
  host: { class: 'flex flex-col gap-1' },
  template: `
    <label class="text-foreground text-sm font-medium" [for]="controlId()">
      {{ label() }}
      @if (required()) {
        <span aria-hidden="true"> *</span>
      }
    </label>
    <ng-content />
    @if (hasHint()) {
      <p class="text-muted-foreground text-xs" [id]="hintId">{{ hint() }}</p>
    }
    <div aria-live="polite">
      @if (invalid()) {
        <p class="text-destructive-text text-xs" [id]="errorId">
          {{ error() }}
        </p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextFieldComponent implements DsTextFieldContext {
  readonly label = input.required<string>();
  readonly hint = input<string>();
  /** The field is in error when this is a non-empty string. */
  readonly error = input<string | null | undefined>();
  readonly required = input(false, { transform: booleanAttribute });

  private readonly uid = nextId++;
  readonly hintId = `ds-text-field-${this.uid}-hint`;
  readonly errorId = `ds-text-field-${this.uid}-error`;

  readonly hasHint = computed(() => !!this.hint());
  readonly invalid = computed(() => !!this.error());

  private readonly control = contentChild(InputDirective);
  protected readonly controlId = computed(() => this.control()?.id() ?? null);
}
