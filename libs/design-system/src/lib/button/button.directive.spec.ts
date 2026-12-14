import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ButtonDirective, ButtonSize, ButtonVariant } from './button.directive';

@Component({
  imports: [ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      class="mt-4"
      dsButton
      data-testid="plain"
      [disabled]="disabled()"
      [loading]="loading()"
      [size]="size()"
      [variant]="variant()"
      [full]="full()"
      (click)="clicks.set(clicks() + 1)"
    >
      Save
    </button>
    <button dsButton data-testid="submit" type="submit">Send</button>
    <a
      dsButton
      data-testid="link"
      href="/next"
      variant="secondary"
      [disabled]="disabled()"
      [loading]="loading()"
      >Next</a
    >
  `,
})
class HostComponent {
  readonly variant = signal<ButtonVariant>('primary');
  readonly size = signal<ButtonSize>('md');
  readonly full = signal(false);
  readonly disabled = signal(false);
  readonly loading = signal(false);
  readonly clicks = signal(0);
}

describe('ButtonDirective', () => {
  async function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const get = <T extends HTMLElement>(id: string) =>
      el.querySelector(`[data-testid="${id}"]`) as T;
    return {
      fixture,
      host: fixture.componentInstance,
      button: get<HTMLButtonElement>('plain'),
      submit: get<HTMLButtonElement>('submit'),
      link: get<HTMLAnchorElement>('link'),
    };
  }

  it('applies the default primary/md classes and reacts to input changes', async () => {
    const { fixture, host, button } = await setup();
    expect(button.classList).toContain('inline-flex');
    expect(button.classList).toContain('bg-primary');
    expect(button.classList).toContain('h-10');
    expect(button.classList).not.toContain('w-full');

    host.variant.set('danger');
    host.size.set('lg');
    host.full.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(button.classList).toContain('bg-destructive');
    expect(button.classList).toContain('focus-visible:outline-destructive');
    expect(button.classList).not.toContain('bg-primary');
    expect(button.classList).toContain('h-12');
    expect(button.classList).not.toContain('h-10');
    expect(button.classList).toContain('w-full');
  });

  it("keeps the author's own classes next to the directive's", async () => {
    const { fixture, host, button } = await setup();
    expect(button.classList).toContain('mt-4');
    host.variant.set('ghost');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(button.classList).toContain('mt-4');
    expect(button.classList).toContain('bg-transparent');
  });

  it('defaults a button to type="button" and keeps an author type="submit"', async () => {
    const { button, submit, link } = await setup();
    expect(button.getAttribute('type')).toBe('button');
    expect(button.type).toBe('button');
    expect(submit.getAttribute('type')).toBe('submit');
    expect(link.hasAttribute('type')).toBe(false);
  });

  it('disables a button through its own disabled input', async () => {
    const { fixture, host, button, link } = await setup();
    expect(button.disabled).toBe(false);
    expect(link.hasAttribute('aria-disabled')).toBe(false);

    host.disabled.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(button.disabled).toBe(true);
    expect(button.hasAttribute('aria-busy')).toBe(false);
    expect(link.getAttribute('aria-disabled')).toBe('true');
    expect(link.hasAttribute('disabled')).toBe(false);

    host.disabled.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(button.disabled).toBe(false);
    expect(link.hasAttribute('aria-disabled')).toBe(false);
  });

  it('marks a loading button busy and disabled, and a loading link busy and aria-disabled', async () => {
    const { fixture, host, button, link } = await setup();
    host.loading.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.disabled).toBe(true);
    expect(link.getAttribute('aria-busy')).toBe('true');
    expect(link.getAttribute('aria-disabled')).toBe('true');

    host.loading.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(button.hasAttribute('aria-busy')).toBe(false);
    expect(button.disabled).toBe(false);
  });

  it("does not fire the host's click handler on a disabled button", async () => {
    const { fixture, host, button } = await setup();
    button.click();
    expect(host.clicks()).toBe(1);

    host.disabled.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    button.click();
    expect(host.clicks()).toBe(1);
  });

  it('works on a link: keeps href and name, blocks navigation while disabled', async () => {
    const { fixture, host, link } = await setup();
    expect(link.getAttribute('href')).toBe('/next');
    expect(link.textContent?.trim()).toBe('Next');
    expect(link.classList).toContain('bg-card');

    // Record whether the directive prevented navigation, then stop jsdom from navigating.
    let prevented: boolean | undefined;
    const record = (e: Event) => {
      prevented = e.defaultPrevented;
      e.preventDefault();
    };
    document.addEventListener('click', record);
    link.click();
    expect(prevented).toBe(false);

    host.disabled.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    const disabledClick = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
    });
    link.dispatchEvent(disabledClick);
    expect(disabledClick.defaultPrevented).toBe(true);
  });

  it('exposes the directive through exportAs', () => {
    @Component({
      imports: [ButtonDirective],
      changeDetection: ChangeDetectionStrategy.OnPush,
      template: `<button #b="dsButton" dsButton variant="ghost">
        {{ b.variant() }}
      </button>`,
    })
    class ExportHost {}
    const fixture = TestBed.createComponent(ExportHost);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe(
      'ghost'
    );
  });
});
