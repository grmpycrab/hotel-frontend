import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { API_BASE_URL } from '../config/api.config';
import { AuthService } from '../services/auth.service';

/**
 * Adds `Authorization: Bearer <token>` to requests for our own API (never to
 * third-party URLs), and signs the user out when the API answers 401
 * (expired/invalid token), sending them to /login and back afterwards.
 *
 * 403/500 handling (error pages) lives in error.interceptor.ts.
 */
export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const apiUrl = inject(API_BASE_URL);

  const isApiRequest = req.url === apiUrl || req.url.startsWith(`${apiUrl}/`);
  // The public hotel page signs guests in and up at /public/hotels/{slug}/auth/*
  // (no token; a 401 there is a wrong password or a used code, not an ended
  // session). Except auth/handoff, which needs the current guest's token.
  const isLoginRequest =
    req.url === `${apiUrl}/auth/login` || (/\/public\/hotels\/[^/]+\/auth\//.test(req.url) && !req.url.endsWith('/auth/handoff'));
  const token = auth.token();

  // On a hotel's address every request names that hotel (X-Innora-Site);
  // the API refuses a token of another hotel there (403 wrong_hotel).
  const site = auth.site();
  const headers: Record<string, string> = {};
  if (isApiRequest && !isLoginRequest && token) headers['Authorization'] = `Bearer ${token}`;
  if (isApiRequest && site) headers['X-Innora-Site'] = site;
  const authReq = Object.keys(headers).length ? req.clone({ setHeaders: headers }) : req;

  return next(authReq).pipe(
    catchError((error: unknown) => {
      // A 401 from login itself just means wrong credentials: let the form show it.
      // Only a 401 for the current session's token ends that session. A request
      // sent without a token (already signed out) or with an older token (a
      // second 401 racing the first, or one from before a re-login) must not
      // sign the user out again or send them back to the login page.
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        isApiRequest &&
        !isLoginRequest &&
        token !== null &&
        token === auth.token()
      ) {
        // Tell them why (deactivated account, suspended hotel, password changed, expired).
        const reason = typeof error.error?.message === 'string' ? error.error.message : undefined;
        auth.logout({ redirect: true, returnUrl: router.url, reason });
      }

      return throwError(() => error);
    }),
  );
};
