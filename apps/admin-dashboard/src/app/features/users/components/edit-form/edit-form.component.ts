import { User } from '@admin-dashboard-nx-monorepo/models';

import {
  ButtonDirective,
  InputDirective,
  TextFieldComponent,
} from '@admin-dashboard-nx-monorepo/design-system';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { AuthService } from '@core/services/auth.service';
import { TranslocoDirective } from '@jsverse/transloco';

@Component({
  selector: 'app-edit-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslocoDirective,
    ButtonDirective,
    TextFieldComponent,
    InputDirective,
  ],
  templateUrl: './edit-form.component.html',
  styles: `
    :host {
      display: block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditFormComponent {
  readonly user = input.required<User>();
  readonly save = output<User>();
  readonly cancelled = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Errors show once a field is touched, or on every field after a submit attempt. */
  readonly submitted = signal(false);

  readonly form = this.fb.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    role: ['user'],
    status: ['active'],
  });

  constructor() {
    effect(() => {
      if (this.user()) {
        this.form.patchValue(this.user());
      }
    });
  }

  /** The translation key (under `users.`) of the field's first error, when it should show. */
  errorKey(name: 'name' | 'email'): string | null {
    const control = this.form.controls[name];
    if (control.valid || !(control.touched || this.submitted())) return null;
    if (control.hasError('required')) return `form.errors.${name}-required`;
    if (control.hasError('email')) return 'form.errors.email-invalid';
    return null;
  }

  onSubmit() {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.host.nativeElement
        .querySelector<HTMLElement>('.ng-invalid[formcontrolname]')
        ?.focus();
      return;
    }
    const value = this.form.value;

    this.save.emit({
      ...this.user(),
      ...value,
      role: value.role as 'admin' | 'user' | 'guest',
      status: value.status as 'active' | 'inactive',
    });
  }

  onCancel() {
    this.cancelled.emit();
  }
}
