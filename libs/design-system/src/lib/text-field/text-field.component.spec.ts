import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { form, FormField } from '@angular/forms/signals';

import { InputDirective } from './input.directive';
import { TextFieldComponent } from './text-field.component';

@Component({
  imports: [TextFieldComponent, InputDirective],
  template: `
    <ds-text-field
      label="Email"
      [hint]="hint()"
      [error]="error()"
      [required]="required()"
    >
      <input dsInput type="email" />
    </ds-text-field>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class BasicHost {
  readonly hint = signal<string | undefined>(undefined);
  readonly error = signal<string | null | undefined>(undefined);
  readonly required = signal(false);
}

@Component({
  imports: [TextFieldComponent, InputDirective],
  template: `
    <ds-text-field label="Name">
      <input class="author-class" id="author-id" dsInput />
    </ds-text-field>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AuthorIdHost {}

@Component({
  imports: [TextFieldComponent, InputDirective],
  template: `
    <ds-text-field label="Role" hint="Pick one">
      <select dsInput>
        <option value="admin">Admin</option>
        <option value="user">User</option>
      </select>
    </ds-text-field>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SelectHost {}

@Component({
  imports: [TextFieldComponent, InputDirective, ReactiveFormsModule],
  template: `
    <ds-text-field label="Name">
      <input dsInput [formControl]="name" />
    </ds-text-field>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ReactiveHost {
  readonly name = new FormControl('', { nonNullable: true });
}

@Component({
  imports: [TextFieldComponent, InputDirective, FormField],
  template: `
    <ds-text-field label="Name">
      <input dsInput [formField]="userForm.name" />
    </ds-text-field>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SignalFormHost {
  readonly model = signal({ name: '' });
  readonly userForm = form(this.model);
}

@Component({
  imports: [InputDirective],
  template: `<input dsInput />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class StandaloneHost {}

function labelledControl(root: HTMLElement): HTMLElement | null {
  const label = root.querySelector('label') as HTMLLabelElement;
  return document.getElementById(label.htmlFor);
}

function type(el: HTMLInputElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event('input'));
}

async function render<T>(host: new () => T) {
  const fixture = TestBed.createComponent(host);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  return fixture;
}

describe('TextFieldComponent + InputDirective', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('links the label to the input with for/id', async () => {
    const fixture = await render(BasicHost);
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector('input') as HTMLInputElement;

    expect(input.id).toMatch(/^ds-input-\d+$/);
    expect(root.querySelector('label')?.htmlFor).toBe(input.id);
    expect(labelledControl(root)).toBe(input);
    expect(root.querySelector('label')?.textContent?.trim()).toBe('Email');
  });

  it('keeps an id written by the author and merges classes', async () => {
    const fixture = await render(AuthorIdHost);
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector('input') as HTMLInputElement;

    expect(input.id).toBe('author-id');
    expect(labelledControl(root)).toBe(input);
    expect(input.classList).toContain('author-class');
    expect(input.classList).toContain('rounded-md');
  });

  it('has no aria-describedby, aria-invalid or aria-required by default', async () => {
    const fixture = await render(BasicHost);
    const input = fixture.nativeElement.querySelector(
      'input'
    ) as HTMLInputElement;

    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.hasAttribute('aria-required')).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[aria-live="polite"]')
    ).not.toBeNull();
  });

  it('links the hint through aria-describedby', async () => {
    const fixture = await render(BasicHost);
    fixture.componentInstance.hint.set('We never share it');
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector('input') as HTMLInputElement;

    const hintId = input.getAttribute('aria-describedby') as string;
    expect(hintId).toBeTruthy();
    expect(document.getElementById(hintId)?.textContent).toBe(
      'We never share it'
    );
  });

  it('shows the error, marks the input invalid and describes it; clears it again', async () => {
    const fixture = await render(BasicHost);
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector('input') as HTMLInputElement;
    fixture.componentInstance.hint.set('Work address');
    fixture.componentInstance.error.set('Enter a valid email');
    await fixture.whenStable();

    const live = root.querySelector('[aria-live="polite"]') as HTMLElement;
    const errorEl = live.querySelector('p') as HTMLElement;
    expect(errorEl.textContent?.trim()).toBe('Enter a valid email');
    expect(errorEl.classList).toContain('text-destructive-text');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const ids = (input.getAttribute('aria-describedby') as string).split(' ');
    expect(ids).toContain(errorEl.id);
    expect(ids).toHaveLength(2);
    expect(input.classList).toContain('border-destructive');

    fixture.componentInstance.error.set('');
    await fixture.whenStable();

    expect(live.querySelector('p')).toBeNull();
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.getAttribute('aria-describedby')).not.toContain(errorEl.id);
    expect(input.classList).not.toContain('border-destructive');

    fixture.componentInstance.hint.set(undefined);
    fixture.componentInstance.error.set(null);
    await fixture.whenStable();
    expect(input.hasAttribute('aria-describedby')).toBe(false);
  });

  it('shows a hidden-from-AT marker and sets aria-required when required', async () => {
    const fixture = await render(BasicHost);
    fixture.componentInstance.required.set(true);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector('input') as HTMLInputElement;

    const marker = root.querySelector('label span[aria-hidden="true"]');
    expect(marker?.textContent).toBe(' *');
    expect(input.getAttribute('aria-required')).toBe('true');
    expect(input.hasAttribute('required')).toBe(false);
  });

  it('works with a select', async () => {
    const fixture = await render(SelectHost);
    const root: HTMLElement = fixture.nativeElement;
    const select = root.querySelector('select') as HTMLSelectElement;

    expect(labelledControl(root)).toBe(select);
    const hintId = select.getAttribute('aria-describedby') as string;
    expect(document.getElementById(hintId)?.textContent).toBe('Pick one');
  });

  it('works with a reactive FormControl', async () => {
    const fixture = await render(ReactiveHost);
    const root: HTMLElement = fixture.nativeElement;
    const input = labelledControl(root) as HTMLInputElement;

    type(input, 'Ada');
    expect(fixture.componentInstance.name.value).toBe('Ada');

    fixture.componentInstance.name.setValue('Grace');
    await fixture.whenStable();
    expect(input.value).toBe('Grace');
  });

  it('works with a signal form [formField]', async () => {
    const fixture = await render(SignalFormHost);
    const root: HTMLElement = fixture.nativeElement;
    const input = labelledControl(root) as HTMLInputElement;

    type(input, 'Ada');
    expect(fixture.componentInstance.model().name).toBe('Ada');

    fixture.componentInstance.model.set({ name: 'Grace' });
    await fixture.whenStable();
    expect(input.value).toBe('Grace');
  });

  it('works alone, without a field', async () => {
    const fixture = await render(StandaloneHost);
    const input = fixture.nativeElement.querySelector(
      'input'
    ) as HTMLInputElement;

    expect(input.id).toMatch(/^ds-input-\d+$/);
    expect(input.hasAttribute('aria-describedby')).toBe(false);
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(input.classList).toContain('border-border');
  });
});
