import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { PaymentReport } from './payment-report';

const totals = (net: string, days: { day: string; net: string; count: number }[] = []) => ({
  message: 'OK',
  data: { totals: { received: net, refunded: '0.00', net, count: days.reduce((n, d) => n + d.count, 0) }, days },
});
const page = (page: number, total: number, ids: number[]) => ({
  message: 'OK',
  data: {
    items: ids.map((id) => ({ id, booking_id: 100 + id, amount: '500.00', method: 'cash', type: 'deposit', reference_no: null, paid_at: '2027-01-02 10:00:00' })),
    pagination: { page, per_page: 50, total },
  },
});

describe('PaymentReport', () => {
  let fixture: ComponentFixture<PaymentReport>;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [PaymentReport],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(PaymentReport);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** answers the three requests of a full load */
  function answerLoad(total: number): void {
    http.expectOne((r) => r.url === '/api/payments').flush(page(1, total, [1, 2]));
    const [range, week] = http.match((r) => r.url === '/api/payments/summary');
    range.flush(totals('1000.00', [{ day: '2027-01-02', net: '1000.00', count: 2 }]));
    week.flush(totals('1000.00'));
  }

  it('loads one page of rows plus SQL totals, never every payment', async () => {
    fixture.detectChanges();
    const list = http.expectOne((r) => r.url === '/api/payments');
    expect(list.request.params.get('page')).toBe('1');
    expect(list.request.params.get('per_page')).toBe('50');
    list.flush(page(1, 120, [1, 2]));
    const summaries = http.match((r) => r.url === '/api/payments/summary');
    expect(summaries.length).toBe(2); // selected range + this week
    summaries.forEach((s) => s.flush(totals('1000.00')));

    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('#101');
  });

  it('a page change asks only for that page; totals stay', () => {
    fixture.detectChanges();
    answerLoad(120);

    (fixture.componentInstance as unknown as { goTo(p: number): void }).goTo(3);

    const req = http.expectOne((r) => r.url === '/api/payments');
    expect(req.request.params.get('page')).toBe('3');
    req.flush(page(3, 120, [101]));
    http.expectNone((r) => r.url === '/api/payments/summary');
  });

  it('exports the whole range from the streaming endpoint', () => {
    fixture.detectChanges();
    answerLoad(2);
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    (fixture.componentInstance as unknown as { exportCsv(): void }).exportCsv();

    const req = http.expectOne((r) => r.url === '/api/payments/export');
    expect(req.request.params.get('from')).toBeTruthy();
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['Date,Booking\r\n'], { type: 'text/csv' }));
    expect(createUrl).toHaveBeenCalled();
    createUrl.mockRestore();
    revoke.mockRestore();
  });
});
