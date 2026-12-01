import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthStore } from '@core/state/auth.store';
import { SvgIconComponent } from 'angular-svg-icon';
import { toast } from 'ngx-sonner';
import { ButtonComponent } from '../../../shared/button/button.component';

@Component({
  selector: 'app-sign-up',
  imports: [SvgIconComponent, RouterLink, ButtonComponent, ReactiveFormsModule],
  templateUrl: './sign-up.component.html',
  styles: ``,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class SignUpComponent {
  nnfb = inject(NonNullableFormBuilder);
  router = inject(Router);
  authStore = inject(AuthStore);

  isLoading = signal(false);

  // Reactive Form
  form = this.nnfb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', [Validators.required]],
  });

  passwordsMatch = computed(
    () => this.form.value.password === this.form.value.confirmPassword
  );

  register() {
    if (this.form.invalid) return; // Stop if invalid form

    if (this.form.value.password !== this.form.value.confirmPassword) {
      alert('Passwords do not match');
      return;
    }

    // Sign-up is closed: the API creates no accounts from this form (only the
    // seed makes the demo accounts, and GitHub sign-in makes viewers).
    this.form.markAsPristine(); // ✅ Mark form as clean to prevent `canDeactivate`
    toast.info('Sign-up is closed in this demo', {
      description: 'Sign in as a demo account, or with GitHub.',
    });
    this.router.navigate(['/auth/sign-in']);
  }

  // Helper function to check form field validity
  hasError(controlName: string, errorType: string): boolean | undefined {
    const control = this.form.get(controlName);
    return control?.hasError(errorType) && control.touched;
  }

  logout() {
    void this.authStore.logout();
  }
}
