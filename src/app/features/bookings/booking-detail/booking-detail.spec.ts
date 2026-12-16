import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Role } from '../../../core/models/api.models';
import { ToastService } from '../../../shared/ui';
import { BookingDetail } from './booking-detail';

const booking = {
  id: 5, hotel_id: 1, guest_id: 1, booked_by: 3,
  check_in: '2027-01-05', check_out: '2027-01-07', adults: 2, children: 0,
  status: 'pending', total_price: '5000.00', notes: null, created_at: '', updated_at: '',
  rooms: [{ room_id: 1, room_number: '101', room_type_id: 1, room_type_name: 'Standard', price: '5000.00' }],
};

function signInAs(role: Role): void {
  localStorage.setItem(
    'hotel-auth',
    JSON.stringify({
      token: 'x.y.z',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 3, username: 'SEA-FD-001', name: 'Test', email: 't@x.test', role, hotel_id: 1, must_change_password: false },
    }),
  );
}

describe('BookingDetail', () => {
  let fixture: ComponentFixture<BookingDetail>;
  let http: HttpTestingController;

  async function render(role: Role): Promise<HTMLElement> {
    localStorage.clear();
    signInAs(role);
    await TestBed.configureTestingModule({
      imports: [BookingDetail],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(BookingDetail);
    fixture.componentRef.setInput('id', '5');
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/bookings/5').flush({ message: 'OK', data: booking });
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    // the tenant's settings (currency, branding) load once a hotel user is signed in
    http.match('/api/hotel');
    // front desk and finance also load the payments (tests that need them flush them first)
    http.match('/api/bookings/5/payments');
    http.verify();
    localStorage.clear();
  });

  /** visible buttons (not the "⋯" trigger or its menu items) */
  const buttons = (el: HTMLElement) =>
    [...el.querySelectorAll('button')].filter((b) => !b.closest('app-overflow-menu')).map((b) => b.textContent?.trim());
  /** items in the "⋯" menu, red ones marked */
  const menu = (el: HTMLElement) =>
    [...el.querySelectorAll('app-overflow-menu [role="menuitem"]')].map((b) => (b.classList.contains('danger') ? '!' : '') + b.textContent?.trim());

  it('offers front desk the status actions allowed from pending', async () => {
    const el = await render('front_desk');
    await fixture.whenStable();
    // a future pending stay: Confirm is the next step; the rest, destructive ones in red, in the menu
    expect(buttons(el)).toEqual(['Confirm']);
    expect(menu(el)).toEqual(['Check in', '!Mark no-show', '!Cancel booking']);
  });

  it('lets a guest only cancel', async () => {
    const el = await render('guest');
    await fixture.whenStable();
    expect(buttons(el)).toEqual([]);
    expect(menu(el)).toEqual(['!Cancel booking']);
  });

  it('confirms through the API and shows the new status', async () => {
    const el = await render('front_desk');
    await fixture.whenStable();

    (el.querySelector('button') as HTMLButtonElement).click();
    http.expectOne({ method: 'POST', url: '/api/bookings/5/confirm' }).flush({
      message: 'Booking confirmed',
      data: { ...booking, status: 'confirmed' },
    });
    await fixture.whenStable();

    expect(TestBed.inject(ToastService).toasts().map((t) => t.message)).toContain('Booking #5 is now confirmed.');
    expect(el.querySelector('app-status-pill')?.textContent).toContain('Confirmed');
    expect(buttons(el)).not.toContain('Confirm');
  });

  it('shows payments to accounting, without status actions', async () => {
    const el = await render('accounting');
    http.expectOne('/api/bookings/5/payments').flush({
      message: 'OK',
      data: { items: [], total_price: '5000.00', net_paid: '1000.00', balance_due: '4000.00' },
    });
    await fixture.whenStable();

    expect(el.textContent).toContain('Balance due');
    expect(buttons(el)).toEqual(['Record deposit']);
  });
});
