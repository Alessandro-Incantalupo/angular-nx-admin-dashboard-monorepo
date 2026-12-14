import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  Directive,
  effect,
  ElementRef,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';

let nextId = 0;

/** Marks the footer row of a `ds-dialog` (buttons, right-aligned). No logic. */
@Directive({
  selector: '[dsDialogActions]',
})
export class DialogActionsDirective {}

/**
 * Modal dialog on the native `<dialog>` element opened with `showModal()`:
 * the browser gives modality, an inert background, the top layer and Esc.
 */
@Component({
  selector: 'ds-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // `role` is also an input: keep a static `role="alertdialog"` off the host element.
    '[attr.role]': 'null',
  },
  template: `
    <!-- The click is the backdrop (mouse only); keyboard users have Esc (native cancel) and the close button. -->
    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
    <dialog
      #dialog
      class="text-card-foreground border-border bg-card m-auto max-h-[90vh] w-[min(90vw,36rem)] rounded-lg border p-0 shadow-xl backdrop:bg-black/50"
      [attr.aria-describedby]="description() ? descriptionId : null"
      [attr.aria-labelledby]="headingId"
      [attr.role]="role() === 'alertdialog' ? 'alertdialog' : null"
      (cancel)="open.set(false)"
      (click)="onDialogClick($event)"
      (close)="onClose()"
      (pointerdown)="onPointerDown($event)"
    >
      <div class="flex flex-col">
        <header class="flex items-start justify-between gap-4 px-6 pt-5 pb-2">
          <h2 class="text-lg font-semibold" [id]="headingId">
            {{ heading() }}
          </h2>
          <button
            class="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-primary inline-flex size-8 shrink-0 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2"
            type="button"
            [attr.aria-label]="closeLabel()"
            (click)="open.set(false)"
          >
            <span class="text-xl leading-none" aria-hidden="true">&times;</span>
          </button>
        </header>
        @if (description()) {
          <p class="text-muted-foreground px-6 text-sm" [id]="descriptionId">
            {{ description() }}
          </p>
        }
        <div class="px-6 py-4">
          <ng-content />
        </div>
        <div class="flex justify-end gap-2 px-6 pb-5 empty:hidden">
          <ng-content select="[dsDialogActions]" />
        </div>
      </div>
    </dialog>
  `,
})
export class DialogComponent {
  readonly open = model<boolean>(false);
  readonly heading = input.required<string>();
  readonly description = input<string>();
  readonly role = input<'dialog' | 'alertdialog'>('dialog');
  readonly closeLabel = input<string>('Close');
  readonly closeOnBackdrop = input(true, { transform: booleanAttribute });

  readonly closed = output<void>();

  protected readonly headingId = `ds-dialog-heading-${nextId}`;
  protected readonly descriptionId = `ds-dialog-description-${nextId++}`;

  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private opener: HTMLElement | null = null;
  private pressStartedInPanel = false;

  constructor() {
    effect(() => {
      const shouldOpen = this.open();
      const dialog = this.dialog().nativeElement;
      if (shouldOpen && !dialog.open) {
        const active = dialog.ownerDocument.activeElement;
        this.opener = active instanceof HTMLElement ? active : null;
        dialog.showModal();
      } else if (!shouldOpen && dialog.open) {
        dialog.close();
      }
    });
  }

  protected onPointerDown(event: PointerEvent): void {
    this.pressStartedInPanel = event.target !== this.dialog().nativeElement;
  }

  protected onDialogClick(event: MouseEvent): void {
    // The panel content fills the <dialog>, so a click whose target is the <dialog> itself is on the backdrop.
    // A press that started in the panel (e.g. selecting text, then releasing outside) does not count.
    const onBackdrop =
      event.target === this.dialog().nativeElement && !this.pressStartedInPanel;
    this.pressStartedInPanel = false;
    if (onBackdrop && this.closeOnBackdrop()) this.open.set(false);
  }

  protected onClose(): void {
    this.open.set(false);
    this.closed.emit();
    const opener = this.opener;
    this.opener = null;
    if (opener?.isConnected) opener.focus();
  }
}
