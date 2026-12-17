import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TenantHotel } from '../../core/models/api.models';
import { TenantService } from '../../core/services/tenant.service';
import { ThemeService } from './theme.service';

describe('ThemeService branding', () => {
  let theme: ThemeService;
  let tenant: TenantService;
  const root = document.documentElement;
  const brand = () => root.getAttribute('data-brand');

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    theme = TestBed.inject(ThemeService);
    tenant = TestBed.inject(TenantService);
    theme.setMode('dark');
    TestBed.tick(); // TenantService's first run (signed out) sets hotel to null
  });

  afterEach(() => {
    root.removeAttribute('data-brand');
    root.removeAttribute('style');
  });

  it('no hotel in view (sign-in, super admin): platform brand', () => {
    TestBed.tick();
    expect(theme.isPlatform()).toBe(true);
    expect(brand()).toBe('platform');
  });

  it("a hotel's staff: the hotel's accent, never the platform brand", () => {
    tenant.hotel.set({ theme_color: '#0e7490' } as TenantHotel);
    TestBed.tick();
    expect(brand()).toBeNull();
    expect(root.style.getPropertyValue('--primary')).not.toBe('');
  });

  it("a hotel's public page is a hotel screen from the start, even with no accent", () => {
    theme.enterHotelPage(null);
    TestBed.tick();
    expect(brand()).toBeNull();
    theme.leaveHotelPage();
    TestBed.tick();
    expect(brand()).toBe('platform');
  });

  it('the directory is a platform screen even for a signed-in hotel user', () => {
    tenant.hotel.set({ theme_color: '#0e7490' } as TenantHotel);
    theme.setPlatformPage(true);
    TestBed.tick();
    expect(brand()).toBe('platform');
    expect(root.style.getPropertyValue('--primary')).toBe('');
    theme.setPlatformPage(false);
    TestBed.tick();
    expect(brand()).toBeNull();
  });
});
