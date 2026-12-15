import { Environment } from './environment.model';

/**
 * Production settings. `ng build` (production) uses this file;
 * `ng serve` / development builds swap in environment.development.ts
 * (fileReplacements in angular.json).
 */
export const environment: Environment = {
  platformDomain: 'platform.com',
  hotelLinks: 'subdomain',
};
