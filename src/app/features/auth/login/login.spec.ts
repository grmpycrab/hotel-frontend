import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { PublicSiteService } from '../../../core/services/public-site.service';
import { loginMemory } from '../../../core/utils/login-memory';
import { Login } from './login';

function render(
  site: Partial<PublicSiteService> = { hostSlug: null },
  login = vi.fn(() => of({ must_change_password: false })),
  slug: string | null = null,
) {
  TestBed.configureTestingModule({
    imports: [Login],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(slug ? { slug } : {}), queryParamMap: convertToParamMap({}) } } },
      { provide: PublicSiteService, useValue: site },
      { provide: AuthService, useValue: { login } },
    ],
  });
  const fixture = TestBed.createComponent(Login);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement, login };
}

const sealSrc = (el: HTMLElement) => el.querySelector('.seal img')?.getAttribute('src') ?? (el.querySelector('.seal app-brand-mark') ? 'mark' : 'none');

describe('Login: logo and remembered username', () => {
  it('shows the Innora mark and an unticked, empty form on a fresh browser', () => {
    const { el } = render();
    expect(sealSrc(el)).toBe('mark');
    expect((el.querySelector('.remember input') as HTMLInputElement).checked).toBe(false);
    expect((el.querySelector('#login') as HTMLInputElement).value).toBe('');
  });

  it('shows the Innora mark on the platform page and prefills its remembered login ID only', () => {
    localStorage.setItem('hotel-login-logo', '/uploads/seaside.png'); // what older builds stored: ignored
    loginMemory.setUsername('seaside', 'SEA-FD-001');
    loginMemory.setUsername('platform', 'SA-001');
    const { el } = render();
    expect(sealSrc(el)).toBe('mark');
    expect((el.querySelector('.remember input') as HTMLInputElement).checked).toBe(true);
    expect((el.querySelector('#login') as HTMLInputElement).value).toBe('SA-001');
  });

  it("on a hotel's development page (/h/:slug/login) shows its logo and sends the site", async () => {
    loginMemory.setUsername('mountain', 'MTN-FD-001');
    const hotel = new Subject<{ logo_url: string | null }>();
    const { fixture, el, login } = render({ hostSlug: null, hotel: () => hotel } as unknown as PublicSiteService, undefined, 'seaside');
    hotel.next({ logo_url: '/uploads/seaside.png' });
    fixture.detectChanges();
    expect(sealSrc(el)).toContain('/uploads/seaside.png');
    expect((el.querySelector('#login') as HTMLInputElement).value).toBe(''); // not Mountain's ID
    expect(el.querySelector('.actions a')!.getAttribute('href')).toBe('/h/seaside/forgot-password');

    const id = el.querySelector('#login') as HTMLInputElement;
    const password = el.querySelector('#password') as HTMLInputElement;
    id.value = 'SEA-FD-001';
    id.dispatchEvent(new Event('input'));
    password.value = 'pw';
    password.dispatchEvent(new Event('input'));
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(login).toHaveBeenCalledWith('SEA-FD-001', 'pw', undefined, 'seaside');
  });

  it("on a hotel's subdomain shows that hotel's logo", () => {
    const hotel = new Subject<{ logo_url: string | null }>();
    const { fixture, el } = render({ hostSlug: 'seaside', hotel: () => hotel } as unknown as PublicSiteService);
    expect(sealSrc(el)).toBe('none'); // loading
    hotel.next({ logo_url: '/uploads/seaside.png' });
    fixture.detectChanges();
    expect(sealSrc(el)).toContain('/uploads/seaside.png');
  });

  it('falls back to the mark when the subdomain hotel cannot be loaded', () => {
    const { fixture, el } = render({ hostSlug: 'hidden', hotel: () => throwError(() => new Error('404')) } as unknown as PublicSiteService);
    fixture.detectChanges();
    expect(sealSrc(el)).toBe('mark');
  });

  it('remembers only the login ID when ticked, and forgets it when not', async () => {
    const { fixture, el } = render();
    const login = el.querySelector('#login') as HTMLInputElement;
    const password = el.querySelector('#password') as HTMLInputElement;
    login.value = ' SEA-FD-001 ';
    login.dispatchEvent(new Event('input'));
    password.value = 'secret-pass';
    password.dispatchEvent(new Event('input'));
    (el.querySelector('.remember input') as HTMLInputElement).click();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(loginMemory.username('platform')).toBe('SEA-FD-001');
    const stored = Array.from({ length: localStorage.length }, (_, i) => localStorage.getItem(localStorage.key(i)!) ?? '');
    expect(stored.some((v) => v.includes('secret-pass'))).toBe(false);

    (el.querySelector('.remember input') as HTMLInputElement).click();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(loginMemory.username('platform')).toBeNull();
  });
});
