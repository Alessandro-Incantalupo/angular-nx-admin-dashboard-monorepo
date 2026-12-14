import {
  computed,
  Directive,
  inject,
  InjectionToken,
  input,
  Signal,
} from '@angular/core';

let nextId = 0;

/**
 * What an `InputDirective` needs from the field around it. Provided by
 * `TextFieldComponent` (as `useExisting`), so this file does not import the
 * component and the two files have no import cycle.
 */
export interface DsTextFieldContext {
  readonly hintId: string;
  readonly errorId: string;
  readonly hasHint: Signal<boolean>;
  readonly invalid: Signal<boolean>;
  readonly required: Signal<boolean>;
}

export const DS_TEXT_FIELD = new InjectionToken<DsTextFieldContext>(
  'DS_TEXT_FIELD'
);

/**
 * Styles a native `<input>`, `<select>` or `<textarea>` and, inside a
 * `ds-text-field`, links it to the field's label, hint and error. The element
 * stays native, so any Angular forms flavour binds to it directly.
 */
@Directive({
  selector: 'input[dsInput], select[dsInput], textarea[dsInput]',
  host: {
    class:
      'w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
    '[class.border-border]': '!invalid()',
    '[class.border-destructive]': 'invalid()',
    '[id]': 'id()',
    '[attr.aria-describedby]': 'describedBy()',
    '[attr.aria-invalid]': 'invalid() ? "true" : null',
    '[attr.aria-required]': 'field?.required() ? "true" : null',
  },
})
export class InputDirective {
  protected readonly field = inject(DS_TEXT_FIELD, { optional: true });

  /** The control's id; an id written by the author wins over the generated one. */
  readonly id = input<string>(`ds-input-${nextId++}`);

  protected readonly invalid = computed(() => !!this.field?.invalid());

  protected readonly describedBy = computed(() => {
    const field = this.field;
    if (!field) return null;
    const ids: string[] = [];
    if (field.hasHint()) ids.push(field.hintId);
    if (field.invalid()) ids.push(field.errorId);
    return ids.length ? ids.join(' ') : null;
  });
}
