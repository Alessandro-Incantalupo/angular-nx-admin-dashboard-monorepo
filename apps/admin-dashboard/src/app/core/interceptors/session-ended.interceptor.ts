import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthStore } from '@core/state/auth.store';
import { catchError, throwError } from 'rxjs';

/**
 * A 401 from the API means the session is gone (expired, or signed out in
 * another tab): back to the sign-in page. No token to attach: the browser
 * sends the session cookie by itself, on the same origin.
 */
export const sessionEndedInterceptor: HttpInterceptorFn = (req, next) => {
  const authStore = inject(AuthStore);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (
        err instanceof HttpErrorResponse &&
        err.status === 401 &&
        !req.url.includes('/auth/')
      ) {
        authStore.sessionEnded();
      }
      return throwError(() => err);
    })
  );
};
