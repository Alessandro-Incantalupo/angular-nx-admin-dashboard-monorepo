import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DialogActionsDirective, DialogComponent } from './dialog.component';

@Component({
  imports: [DialogComponent, DialogActionsDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button id="opener" type="button" (click)="open.set(true)">Open</button>
    <ds-dialog
      heading="Delete user"
      [closeOnBackdrop]="closeOnBackdrop()"
      [description]="description()"
      [role]="role()"
      [(open)]="open"
      (closed)="closedCount = closedCount + 1"
    >
      <p id="body">Body content</p>
      <div dsDialogActions>
        <button id="confirm" type="button">Confirm</button>
      </div>
    </ds-dialog>
  `,
})
class HostComponent {
  readonly open = signal(false);
  readonly description = signal<string | undefined>('This cannot be undone.');
  readonly role = signal<'dialog' | 'alertdialog'>('dialog');
  readonly closeOnBackdrop = signal(true);
  closedCount = 0;
}

@Component({
  imports: [DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ds-dialog heading="Confirm" role="alertdialog" />`,
})
class StaticRoleHostComponent {}

describe('DialogComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let showModal: ReturnType<typeof vi.fn>;
  const originalShowModal = HTMLDialogElement.prototype.showModal;
  const originalClose = HTMLDialogElement.prototype.close;

  const dialogEl = (): HTMLDialogElement =>
    fixture.nativeElement.querySelector('dialog');
  const closeButton = (): HTMLButtonElement =>
    fixture.nativeElement.querySelector('dialog header button');

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function openDialog(): Promise<void> {
    const opener: HTMLButtonElement =
      fixture.nativeElement.querySelector('#opener');
    opener.focus();
    opener.click();
    await settle();
  }

  beforeEach(async () => {
    // jsdom has no real modal dialog: toggle `open` and fire `close` like a browser would.
    showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.showModal = showModal as unknown as () => void;
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return;
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };

    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    await settle();
  });

  afterEach(() => {
    fixture.nativeElement.remove();
    HTMLDialogElement.prototype.showModal = originalShowModal;
    HTMLDialogElement.prototype.close = originalClose;
  });

  it('is closed by default', () => {
    expect(dialogEl().hasAttribute('open')).toBe(false);
    expect(showModal).not.toHaveBeenCalled();
  });

  it('opens with showModal when open becomes true and shows the content', async () => {
    await openDialog();

    expect(showModal).toHaveBeenCalledTimes(1);
    expect(dialogEl().hasAttribute('open')).toBe(true);
    expect(dialogEl().querySelector('#body')?.textContent).toContain(
      'Body content'
    );
    expect(
      dialogEl().querySelector('[dsDialogActions] #confirm')
    ).not.toBeNull();
  });

  it('does not call showModal again while already open', async () => {
    await openDialog();
    host.open.set(true);
    await settle();

    expect(showModal).toHaveBeenCalledTimes(1);
  });

  it('is labelled by the heading and described by the description', () => {
    const dialog = dialogEl();
    const heading = document.getElementById(
      dialog.getAttribute('aria-labelledby') ?? ''
    );
    const description = document.getElementById(
      dialog.getAttribute('aria-describedby') ?? ''
    );

    expect(heading?.tagName).toBe('H2');
    expect(heading?.textContent?.trim()).toBe('Delete user');
    expect(description?.textContent?.trim()).toBe('This cannot be undone.');
  });

  it('has no aria-describedby without a description', async () => {
    host.description.set(undefined);
    await settle();

    expect(dialogEl().hasAttribute('aria-describedby')).toBe(false);
    expect(
      dialogEl().querySelector('[id^="ds-dialog-description"]')
    ).toBeNull();
  });

  it('sets role only for alertdialog', async () => {
    expect(dialogEl().hasAttribute('role')).toBe(false);

    host.role.set('alertdialog');
    await settle();

    expect(dialogEl().getAttribute('role')).toBe('alertdialog');
    expect(
      fixture.nativeElement.querySelector('ds-dialog').hasAttribute('role')
    ).toBe(false);
  });

  it('keeps a static role attribute off the host element', async () => {
    const staticFixture = TestBed.createComponent(StaticRoleHostComponent);
    await staticFixture.whenStable();
    const hostEl: HTMLElement =
      staticFixture.nativeElement.querySelector('ds-dialog');

    expect(hostEl.hasAttribute('role')).toBe(false);
    expect(hostEl.querySelector('dialog')?.getAttribute('role')).toBe(
      'alertdialog'
    );
  });

  it('has a named close button that closes the dialog and emits closed', async () => {
    await openDialog();
    const button = closeButton();

    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('Close');
    expect(button.querySelector('[aria-hidden="true"]')).not.toBeNull();

    button.click();
    await settle();

    expect(host.open()).toBe(false);
    expect(dialogEl().hasAttribute('open')).toBe(false);
    expect(host.closedCount).toBe(1);
  });

  it('closes on cancel (Esc) and emits closed once', async () => {
    await openDialog();

    // The browser fires `cancel`, then closes the dialog itself and fires `close`.
    dialogEl().dispatchEvent(new Event('cancel', { cancelable: true }));
    dialogEl().close();
    await settle();

    expect(host.open()).toBe(false);
    expect(dialogEl().hasAttribute('open')).toBe(false);
    expect(host.closedCount).toBe(1);
  });

  it('closes when the model is set to false from outside', async () => {
    await openDialog();
    host.open.set(false);
    await settle();

    expect(dialogEl().hasAttribute('open')).toBe(false);
    expect(host.closedCount).toBe(1);
  });

  it('returns focus to the opener after closing', async () => {
    await openDialog();
    closeButton().focus();
    expect(document.activeElement).toBe(closeButton());

    closeButton().click();
    await settle();

    expect(document.activeElement).toBe(
      fixture.nativeElement.querySelector('#opener')
    );
  });

  it('closes on a backdrop click but not on a click inside the panel', async () => {
    await openDialog();

    dialogEl().querySelector<HTMLElement>('#body')?.click();
    await settle();
    expect(host.open()).toBe(true);

    dialogEl().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
    expect(host.open()).toBe(false);
    expect(host.closedCount).toBe(1);
  });

  it('ignores a press that starts in the panel and ends on the backdrop', async () => {
    await openDialog();

    dialogEl()
      .querySelector('#body')
      ?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    dialogEl().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();

    expect(host.open()).toBe(true);
  });

  it('stays open on a backdrop click when closeOnBackdrop is false', async () => {
    host.closeOnBackdrop.set(false);
    await openDialog();

    dialogEl().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();

    expect(host.open()).toBe(true);
    expect(dialogEl().hasAttribute('open')).toBe(true);
  });
});
