import { Environment } from './environment.model';

/**
 * e2e test server (ng serve --configuration test, port 4300): hotel
 * subdomains under localhost, so seaside.localhost:4300 opens Seaside's own
 * site. Chrome resolves *.localhost to the loopback address. Never used in
 * a production build.
 */
export const environment: Environment = {
  platformDomain: 'localhost',
  hotelLinks: 'path',
};
