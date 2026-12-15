import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { HOTEL_LINKS, PLATFORM_DOMAIN } from '../config/api.config';
import { PublicSiteService } from './public-site.service';

describe('PublicSiteService.hotelPageUrl', () => {
  // The test page runs on localhost, so hostSlug is null (not on a hotel subdomain).
  const service = (links: 'subdomain' | 'path') => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        { provide: PLATFORM_DOMAIN, useValue: 'platform.com' },
        { provide: HOTEL_LINKS, useValue: links },
      ],
    });
    return TestBed.inject(PublicSiteService);
  };

  it('links to /h/{slug} in development', () => {
    const site = service('path');
    expect(site.hotelPageUrl('seaside')).toBe('/h/seaside');
    expect(site.hotelPageUrl('seaside', 'checkout')).toBe('/h/seaside/checkout');
  });

  it("links to the hotel's subdomain in production", () => {
    const site = service('subdomain');
    expect(site.hotelPageUrl('seaside')).toBe('https://seaside.platform.com/');
    expect(site.hotelPageUrl('seaside', 'checkout')).toBe('https://seaside.platform.com/checkout');
  });
});
