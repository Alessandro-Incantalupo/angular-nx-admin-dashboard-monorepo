import {
  ButtonDirective,
  InputDirective,
  TextFieldComponent,
} from '@admin-dashboard-nx-monorepo/design-system';
import { User } from '@admin-dashboard-nx-monorepo/models';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  output,
  signal,
} from '@angular/core';
import {
  email,
  FieldTree,
  form,
  FormField,
  required,
} from '@angular/forms/signals';
import { UsersStore } from '@features/users/state/user.store';
import { TranslocoDirective } from '@jsverse/transloco';
import { toast } from 'ngx-sonner';

interface UserFormData {
  name: string;
  email: string;
  role: 'admin' | 'user' | 'guest';
  status: 'active' | 'inactive';
}

@Component({
  selector: 'app-user-form-signal',
  imports: [
    FormField,
    TranslocoDirective,
    ButtonDirective,
    TextFieldComponent,
    InputDirective,
  ],
  templateUrl: './user-form-signal.component.html',
  styles: `
    :host {
      display: block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserFormSignalComponent {
  private userStore = inject(UsersStore);
  isSubmitted = output<boolean>();

  /** Errors show once a field is touched, or on every field after a submit attempt. */
  readonly submitted = signal(false);

  // Create the form model signal
  userModel = signal<UserFormData>({
    name: '',
    email: '',
    role: 'user',
    status: 'active',
  });

  // Create the field tree with schema-based validation.
  // The messages are translation keys (under `users.`): the template translates them.
  userForm = form(this.userModel, schemaPath => {
    required(schemaPath.name, { message: 'form.errors.name-required' });
    required(schemaPath.email, { message: 'form.errors.email-required' });
    email(schemaPath.email, { message: 'form.errors.email-invalid' });
  });

  /** The message key of the field's first error, when it should show. */
  errorKey(field: FieldTree<string>): string | undefined {
    const state = field();
    if (!(state.touched() || this.submitted())) return undefined;
    return state.errors()[0]?.message;
  }

  onSubmit(event: Event) {
    event.preventDefault();
    this.submitted.set(true);

    // Check if form is valid
    if (this.userForm().invalid()) {
      this.userForm().markAsTouched();
      const firstInvalid = [this.userForm.name, this.userForm.email].find(
        field => field().invalid()
      );
      firstInvalid?.().focusBoundControl();
      toast.error('Please fill out the form correctly');
      return;
    }

    const formData = this.userModel();

    const newUser: User = {
      id: crypto.randomUUID(),
      name: formData.name,
      email: formData.email,
      role: formData.role,
      status: formData.status,
    };

    this.userStore.addUser(newUser);
    this.isSubmitted.emit(true);

    // Reset the form
    this.reset();
  }

  reset() {
    // `reset(value)` also clears touched, so the empty fields don't show errors.
    this.userForm().reset({
      name: '',
      email: '',
      role: 'user',
      status: 'active',
    });
    this.submitted.set(false);
  }
}
