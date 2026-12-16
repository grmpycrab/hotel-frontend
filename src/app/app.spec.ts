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
});
