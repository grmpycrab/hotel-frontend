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

  it('should render title', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Hotel Reservation System');
  });

  it('shows only the navigation links the signed-in role may use', async () => {
    localStorage.setItem(
      'hotel-auth',
      JSON.stringify({
        token: 'x.y.z',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 4, name: 'Accounts', email: 'a@x.test', role: 'accounting', hotel_id: 1 },
      }),
    );
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.main-nav a')].map((a) => a.textContent?.trim());
    expect(links).toEqual(['Bookings', 'Payments']);
    localStorage.clear();
  });
});
