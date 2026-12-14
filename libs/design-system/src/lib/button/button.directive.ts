import {
  booleanAttribute,
  computed,
  Directive,
  ElementRef,
  HostAttributeToken,
  inject,
  input,
} from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BASE_CLASSES =
  'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 ' +
  'disabled:cursor-not-allowed disabled:opacity-50 ' +
  'aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:outline-primary',
  secondary:
    'bg-card text-card-foreground border border-border hover:bg-muted focus-visible:outline-primary',
  ghost:
    'bg-transparent text-foreground hover:bg-muted focus-visible:outline-primary',
  danger:
    'bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-destructive',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
};

/**
 * Styles a native `<button>` or `<a>`; the content stays the author's.
 * Icon-only buttons must get an `aria-label` from the author (the directive adds no name).
 */
@Directive({
  selector: 'button[dsButton], a[dsButton]',
  exportAs: 'dsButton',
  host: {
    class: BASE_CLASSES,
    '[class]': 'classes()',
    '[attr.type]': 'isButton ? (typeAttr ?? "button") : null',
    '[attr.disabled]': 'isButton && inactive() ? "" : null',
    '[attr.aria-disabled]': '!isButton && inactive() ? "true" : null',
    '[attr.aria-busy]': 'loading() ? "true" : null',
    '(click)': 'onClick($event)',
  },
})
export class ButtonDirective {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly full = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });

  protected readonly isButton =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.tagName ===
    'BUTTON';
  protected readonly typeAttr = inject(new HostAttributeToken('type'), {
    optional: true,
  });

  protected readonly inactive = computed(
    () => this.disabled() || this.loading()
  );

  protected readonly classes = computed(
    () =>
      `${VARIANT_CLASSES[this.variant()]} ${SIZE_CLASSES[this.size()]}${this.full() ? ' w-full' : ''}`
  );

  /** A disabled or loading link must not navigate (a disabled button never fires click). */
  protected onClick(event: Event): void {
    if (!this.isButton && this.inactive()) {
      event.preventDefault();
    }
  }
}
