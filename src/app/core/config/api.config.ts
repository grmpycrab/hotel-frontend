import { InjectionToken } from '@angular/core';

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
 * Parent domain of the hotel subdomains. The directory hands a guest off to
 * `https://{subdomain}.{PLATFORM_DOMAIN}`, where that hotel's own site lives.
 */
export const PLATFORM_DOMAIN = new InjectionToken<string>('PLATFORM_DOMAIN', {
  providedIn: 'root',
  factory: () => 'platform.com',
});
