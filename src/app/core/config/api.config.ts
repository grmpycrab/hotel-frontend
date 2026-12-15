import { InjectionToken } from '@angular/core';

import { environment } from '../../../environments/environment';

/**
 * Base URL for the hotel-api REST endpoints.
 *
 * Relative ('/api') on purpose: in development `ng serve` proxies /api to
 * http://localhost:8080 (see proxy.conf.json), so the browser only ever
 * talks to one origin and no CORS setup is needed. In production each hotel
 * subdomain is expected to serve the API under the same origin as well.
 */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => '/api',
});

/**
 * Parent domain of the hotel subdomains, from the environment config. A
 * hotel's own site is `https://{subdomain}.{PLATFORM_DOMAIN}`.
 */
export const PLATFORM_DOMAIN = new InjectionToken<string>('PLATFORM_DOMAIN', {
  providedIn: 'root',
  factory: () => environment.platformDomain,
});

/**
 * How links to a hotel's public page are built (environment config):
 * 'subdomain' in production, 'path' (/h/{subdomain}) in development.
 */
export const HOTEL_LINKS = new InjectionToken<'subdomain' | 'path'>('HOTEL_LINKS', {
  providedIn: 'root',
  factory: () => environment.hotelLinks,
});
