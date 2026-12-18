import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';

import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('renders without the sidebar shell when signed out', async () => {
    localStorage.clear();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.sidebar')).toBeNull();
  });

  it('shows only the navigation links the signed-in role may use', async () => {
    localStorage.setItem(
      'hotel-auth',
      JSON.stringify({
        token: 'x.y.z',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 4, username: 'SEA-AS-001', name: 'Accounts', email: 'a@x.test', role: 'accounting', hotel_id: 1, must_change_password: false },
      }),
    );
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.sidebar nav a')].map((a) => a.textContent?.trim());
    expect(links).toEqual(['Dashboard', 'Bookings', 'Payments', 'Outstanding balances']);
    localStorage.clear();
  });

  it('collapses the sidebar to the icon rail and remembers it per browser', async () => {
    localStorage.setItem(
      'hotel-auth',
      JSON.stringify({
        token: 'x.y.z',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 4, username: 'SEA-AS-001', name: 'Accounts', email: 'a@x.test', role: 'accounting', hotel_id: 1, must_change_password: false },
      }),
    );
    // desktop width, motion welcome; jsdom has no view transitions, so the change is instant
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q }));
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('[aria-label="Toggle navigation"]')!.click();
    el.querySelector<HTMLButtonElement>('[aria-label="Toggle navigation"]')!.click();
    el.querySelector<HTMLButtonElement>('[aria-label="Toggle navigation"]')!.click();
    await fixture.whenStable();

    expect(el.querySelector('.shell')!.classList).toContain('collapsed');
    expect(localStorage.getItem('hotel-sidebar-collapsed')).toBe('1');
    // collapsed links keep their name as a tooltip
    expect(el.querySelector('.sidebar nav a')!.getAttribute('title')).toBe('Dashboard');

    const again = TestBed.createComponent(App);
    await again.whenStable();
    expect((again.nativeElement as HTMLElement).querySelector('.shell')!.classList).toContain('collapsed');
    vi.unstubAllGlobals();
    localStorage.clear();
  });
});
