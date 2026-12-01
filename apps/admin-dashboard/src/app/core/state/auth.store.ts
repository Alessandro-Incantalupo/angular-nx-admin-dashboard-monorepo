import { AccountRole, SessionUser } from '@admin-dashboard-nx-monorepo/models';
import { updateState } from '@angular-architects/ngrx-toolkit';
import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PATHS } from '@core/constants/routes';
import { AuthService } from '@core/services/auth.service';
import {
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { toast } from 'ngx-sonner';
import { firstValueFrom, Observable } from 'rxjs';

type AuthState = {
  /** The signed-in account, from the server. Null when signed out. */
  user: SessionUser | null;
  /** True once the server has been asked; the guard waits for it. */
  checked: boolean;
  error: string | null;
};

const initialState: AuthState = { user: null, checked: false, error: null };

const DESCRIPTIONS: Record<AccountRole, string> = {
  viewer: 'As a viewer, you can see users and statistics.',
  editor: 'As an editor, you can also add and change users.',
  admin: 'As an admin, you can also delete users and reset the demo data.',
};

/**
 * Who is signed in, as the server says. The `can*` signals only hide buttons
 * the server would refuse anyway: every route checks the role itself.
 */
export const AuthStore = signalStore(
  { providedIn: 'root' },
  withState<AuthState>(initialState),
  withComputed(({ user }) => {
    const role = computed(() => user()?.role ?? null);
    const atLeast = (min: AccountRole) =>
      computed(() => {
        const order: AccountRole[] = ['viewer', 'editor', 'admin'];
        const r = role();
        return r !== null && order.indexOf(r) >= order.indexOf(min);
      });
    return {
      isAuthenticated: computed(() => user() !== null),
      role,
      canEdit: atLeast('editor'),
      canCreate: atLeast('editor'),
      canDelete: atLeast('admin'),
      canReset: atLeast('admin'),
      roleDescription: computed(() => {
        const r = role();
        return r ? DESCRIPTIONS[r] : 'Sign in to see the users.';
      }),
    };
  }),

  withMethods(
    (store, authService = inject(AuthService), router = inject(Router)) => {
      let pending: Promise<SessionUser | null> | null = null;

      /** Asks the server once who is signed in; later calls share the answer. */
      const loadSession = (): Promise<SessionUser | null> => {
        if (store.checked()) return Promise.resolve(store.user());
        pending ??= firstValueFrom(authService.session())
          .catch(() => null)
          .then(user => {
            updateState(store, 'Session loaded', { user, checked: true });
            pending = null;
            return user;
          });
        return pending;
      };

      const signedIn = (user: SessionUser) => {
        updateState(store, 'Signed in', { user, checked: true, error: null });
        toast.success(`Signed in as ${user.name}`);
      };

      const failed = (err: unknown) => {
        // The server says the same thing for an unknown email and a wrong
        // password; show it as it is.
        const message =
          (err instanceof HttpErrorResponse &&
            (err.error?.title as string | undefined)) ||
          'Sign-in failed. Try again.';
        updateState(store, 'Sign-in failed', { error: message });
      };

      const run = async (call: Observable<SessionUser>) => {
        try {
          signedIn(await firstValueFrom(call));
        } catch (err) {
          failed(err);
        }
      };

      return {
        loadSession,
        login: ({ email, password }: { email: string; password: string }) =>
          run(authService.login(email, password)),
        signInAs: (role: AccountRole) => run(authService.signInAs(role)),
        logout: async () => {
          await firstValueFrom(authService.logout()).catch(() => undefined);
          updateState(store, 'Signed out', { user: null, error: null });
          await router.navigate([PATHS.AUTH, PATHS.SIGN_IN]);
        },
        /** The server answered 401: the session ended (expired or signed out elsewhere). */
        sessionEnded: () => {
          if (!store.user()) return;
          updateState(store, 'Session ended', { user: null });
          toast.info('Your session ended. Sign in again.');
          void router.navigate([PATHS.AUTH, PATHS.SIGN_IN]);
        },
        clearError: () => updateState(store, 'Clear error', { error: null }),
      };
    }
  )
);
