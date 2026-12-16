import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Booking } from '../../../core/models/api.models';
import { CheckoutPanel } from './checkout-panel';

const booking = (balance: string): Booking =>
  ({
    id: 7,
    hotel_id: 1,
    reference: 'SEA-X',
    guest_id: 1,
    check_in: '2026-12-16',
    check_out: '2026-12-17',
    adults: 1,
    children: 0,
    status: 'checked_in',
    total_price: '5000.00',
    balance_due: balance,
    rooms: [],
  }) as unknown as Booking;

function setup(role: string, balance: string, deskMay = false) {
  localStorage.setItem(
    'hotel-auth',
    JSON.stringify({
      token: 't',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      user: { id: 3, username: 'X', name: 'X', email: null, role, hotel_id: 1, must_change_password: false },
    }),
  );
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(CheckoutPanel);
  fixture.componentRef.setInput('booking', booking(balance));
  fixture.componentRef.setInput('frontDeskMayLeaveBalance', deskMay);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const buttons = () => [...el.querySelectorAll('button')].map((b) => ({ text: b.textContent!.trim(), disabled: b.disabled }));
  return { fixture, el, buttons, http: TestBed.inject(HttpTestingController) };
}

describe('CheckoutPanel', () => {
  afterEach(() => localStorage.clear());

  it('nothing owed: a plain Check out', () => {
    const { buttons } = setup('front_desk', '0.00');
    expect(buttons().map((b) => b.text)).toEqual(['Check out']);
  });

  it('front desk, setting off: collect first; the exception is disabled with the reason', () => {
    const { buttons, el } = setup('front_desk', '2500.00');
    expect(buttons()[0].text).toMatch(/^Collect .*2,500\.00 and check out$/);
    expect(buttons()[1]).toEqual({ text: 'Check out with balance', disabled: true });
    expect(el.textContent).toContain("doesn't allow front desk");
  });

  it('front desk with the setting on, and hotel admins, may leave a balance', () => {
    expect(setup('front_desk', '2500.00', true).buttons()[1].disabled).toBe(false);
    TestBed.resetTestingModule();
    expect(setup('hotel_admin', '2500.00').buttons()[1].disabled).toBe(false);
  });

  it('collect sends the balance as the payment', () => {
    const { el, fixture, http } = setup('front_desk', '2500.00');
    (el.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('form button[type=submit]') as HTMLButtonElement).click();
    const req = http.expectOne('/api/bookings/7/check-out');
    expect(req.request.body).toEqual({ payment: { amount: '2500.00', method: 'cash', reference_no: undefined } });
  });

  it('a reason is required before leaving a balance', () => {
    const { el, fixture, http } = setup('hotel_admin', '2500.00');
    ([...el.querySelectorAll('button')][1] as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('form button[type=submit]') as HTMLButtonElement).click();
    fixture.detectChanges();
    http.expectNone('/api/bookings/7/check-out');
    expect(el.textContent).toContain('Choose a reason.');
  });
});
