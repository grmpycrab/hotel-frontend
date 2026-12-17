import { HttpEvent, HttpEventType, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { concat, of, tap } from 'rxjs';

import { ApiCache, cachePolicy, keepsCache } from '../cache/api-cache';
import { API_BASE_URL } from '../config/api.config';

/**
 * Caches our own API's list GETs (see cachePolicy in core/cache/api-cache.ts):
 *   swr  the cached response is emitted at once, then the fresh one. Use
 *        combineLatest (not forkJoin) to combine such requests, so the
 *        cached copy reaches the screen.
 *   ttl  the cached response is reused until it is CACHE_TTL_MS old.
 * Any successful write to the API (POST/PUT/PATCH/DELETE) empties the cache,
 * so this user's own changes always show on the next read; changes made by
 * someone else show at the next revalidation or when the TTL runs out.
 */
export const cacheInterceptor: HttpInterceptorFn = (req, next) => {
  const apiUrl = inject(API_BASE_URL);
  if (req.url !== apiUrl && !req.url.startsWith(`${apiUrl}/`)) return next(req);

  const cache = inject(ApiCache);

  const path = req.url.slice(apiUrl.length).split('?')[0];
  if (req.method !== 'GET') {
    if (keepsCache(path)) return next(req);
    return next(req).pipe(
      tap((event) => {
        if (event.type === HttpEventType.Response && event.ok) cache.clear();
      }),
    );
  }

  const policy = cachePolicy(path);
  if (!policy || req.responseType !== 'json') return next(req);

  const key = req.urlWithParams;
  const cached = cache.get(key);
  const store = tap((event: HttpEvent<unknown>) => {
    if (event instanceof HttpResponse && event.ok) cache.set(key, event.body);
  });

  if (cached && policy === 'ttl' && cached.fresh) {
    return of(new HttpResponse({ body: cached.value, status: 200, url: req.urlWithParams }));
  }
  if (cached && policy === 'swr') {
    return concat(of(new HttpResponse({ body: cached.value, status: 200, url: req.urlWithParams })), next(req).pipe(store));
  }
  return next(req).pipe(store);
};
