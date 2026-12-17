import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';

/**
 * Sends the user to the 403 / 500 error pages when our API answers with
 * those statuses. 401 is the JWT interceptor's job; 404/409/422 are
 * ordinary answers the calling screen shows itself.
 *
 * skipLocationChange keeps the original URL in the address bar, so a
 * reload retries the page the user actually wanted.
 *
 * Login is excluded: its 403 ("account inactive", "hotel unavailable")
 * is a message for the login form, not a locked page.
 *
 * Requests sent with QUIET_ERRORS are excluded too: background widgets (the
 * notification bell's poll and panel) show their own failure and must never
 * replace the page the user is on.
 */
export const QUIET_ERRORS = new HttpContextToken<boolean>(() => false);

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const apiUrl = inject(API_BASE_URL);

  const isApiRequest = req.url === apiUrl || req.url.startsWith(`${apiUrl}/`);
  const isLoginRequest = req.url === `${apiUrl}/auth/login`;
  // The public hotel page shows its own error states (with retry) for every answer.
  const isPublicRequest = req.url.startsWith(`${apiUrl}/public/`);
  const isQuiet = req.context.get(QUIET_ERRORS);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && isApiRequest && !isLoginRequest && !isPublicRequest && !isQuiet) {
        // Role preview is read-only: let the screen show that message instead.
        const previewBlocked = error.error?.errors?.preview !== undefined;
        if (error.status === 403 && !previewBlocked) {
          void router.navigate(['/forbidden'], { skipLocationChange: true });
        } else if (error.status === 0 || error.status >= 500) {
          void router.navigate(['/server-error'], { skipLocationChange: true });
        }
      }

      return throwError(() => error);
    }),
  );
};
