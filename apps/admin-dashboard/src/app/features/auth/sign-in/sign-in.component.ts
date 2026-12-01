import { AccountRole } from '@admin-dashboard-nx-monorepo/models';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
} from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '@core/services/auth.service';
import { AuthStore } from '@core/state/auth.store';
import { SvgIconComponent } from 'angular-svg-icon';
import { ButtonComponent } from '../../../shared/button/button.component';

function githubMessage(error: string | null): string | null {
  if (!error) return null;
  if (error === 'github_unavailable') {
    return "Sign-in with GitHub isn't set up here. Sign in as a demo account.";
  }
  if (error === 'too_many_attempts') {
    return 'Too many GitHub sign-ins from here. Try again in 15 minutes.';
  }
  return "Sign-in with GitHub didn't work. Try again, or sign in as a demo account.";
}

@Component({
  selector: 'app-sign-in',
  imports: [SvgIconComponent, ButtonComponent, ReactiveFormsModule],
  templateUrl: './sign-in.component.html',
  styles: ``,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class SignInComponent {
  private readonly nnfb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  protected readonly authStore = inject(AuthStore);
  protected readonly githubUrl = inject(AuthService).githubUrl;

  /** The API sends people back here with `?error=` when GitHub sign-in fails. */
  protected readonly githubError = githubMessage(
    inject(ActivatedRoute).snapshot.queryParamMap.get('error')
  );

  protected readonly demoRoles: { role: AccountRole; can: string }[] = [
    { role: 'viewer', can: 'sees users and statistics' },
    { role: 'editor', can: 'also adds and changes users' },
    { role: 'admin', can: 'also deletes users and resets the demo' },
  ];

  submitted = false;
  passwordTextType = false;

  form = this.nnfb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  readonly handleRedirect = effect(() => {
    if (this.authStore.user()) this.router.navigate(['/']);
  });

  onSubmit() {
    this.submitted = true;
    if (this.form.invalid) return;
    const { email, password } = this.form.getRawValue();
    this.authStore.login({ email, password });
  }

  signInAs(role: AccountRole) {
    this.authStore.signInAs(role);
  }

  hasError(controlName: string, errorType: string): boolean | undefined {
    const control = this.form.get(controlName);
    return control?.hasError(errorType) && control.touched;
  }

  togglePasswordTextType() {
    this.passwordTextType = !this.passwordTextType;
  }
}
