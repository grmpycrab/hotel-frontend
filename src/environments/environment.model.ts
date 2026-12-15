/** Shape of environment.ts / environment.development.ts. */
export interface Environment {
  /**
   * Parent domain of the hotel subdomains. Must match the API's
   * Config\Hotel::$platformDomain.
   */
  platformDomain: string;

  /**
   * Where links to a hotel's public page point (see PublicSiteService.hotelPageUrl()):
   * 'subdomain' -> https://{subdomain}.{platformDomain}/ (production)
   * 'path'      -> /h/{subdomain} on the current host (development, no wildcard DNS)
   */
  hotelLinks: 'subdomain' | 'path';
}
