import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '@core/state/auth.store';
import { PATHS } from '../constants/routes';

/**
 * Sends a visitor without a session to the sign-in page. A convenience only:
 * the API refuses the data to anyone without a session whatever the UI does.
 */
export const AuthGuard: CanActivateFn = async () => {
  const authStore = inject(AuthStore);
  const router = inject(Router);
  const user = await authStore.loadSession();
  return user ? true : router.createUrlTree([PATHS.AUTH, PATHS.SIGN_IN]);
};
