import { DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { API_BASE_URL } from '../../../core/config/api.config';
import { Role } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { CommandPalette } from './command-palette';

describe('CommandPalette', () => {
  function setup(role: Role) {
    const close = vi.fn();
    const user = signal({ role });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        { provide: DialogRef, useValue: { close } },
        { provide: AuthService, useValue: { user, hasRole: (...r: Role[]) => r.includes(role) } },
      ],
    });
    const fixture = TestBed.createComponent(CommandPalette);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    return { fixture, http, input, close };
  }

  function type(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  const labels = (el: HTMLElement) => [...el.querySelectorAll('[role=option] .label')].map((n) => n.textContent!.trim());

  beforeEach(() => {
    vi.useFakeTimers();
    Element.prototype.scrollIntoView ??= () => undefined; // not in jsdom
  });
  afterEach(() => vi.useRealTimers());

  it('lists the role pages first and filters them', () => {
    const { fixture, http, input } = setup('accounting');
    expect(labels(fixture.nativeElement)).toEqual(['Dashboard', 'Bookings', 'Payments', 'Outstanding balances']);
    type(input, 'pay');
    fixture.detectChanges();
    expect(labels(fixture.nativeElement)).toEqual(['Payments']);
    vi.advanceTimersByTime(250);
    http.verify(); // accounting has no guest or room lists: nothing requested
  });

  it('finds a booking by number, guests by name and rooms by number', () => {
    const { fixture, http, input } = setup('front_desk');
    http.expectOne('/api/rooms').flush({ data: [{ id: 3, room_number: '12', room_type_name: 'Deluxe', status: 'available' }] });

    type(input, '12');
    vi.advanceTimersByTime(250);
    http.expectOne('/api/bookings/12').flush({ data: { id: 12, guest_name: 'Ana Cruz', check_in: '2026-12-20', check_out: '2026-12-22', status: 'confirmed' } });
    http.expectOne((r) => r.url === '/api/guests' && r.params.get('q') === '12').flush({ data: { items: [], pagination: {} } });
    fixture.detectChanges();
    expect(labels(fixture.nativeElement)).toEqual(['Booking #12 · Ana Cruz', 'Room 12']);
    http.verify();
  });

  it('opens the highlighted result with Enter and closes', () => {
    const { fixture, http, input, close } = setup('front_desk');
    http.expectOne('/api/rooms').flush({ data: [] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(close).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/bookings']);
  });
});
