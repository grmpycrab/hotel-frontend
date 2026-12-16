import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Stay } from '../models/api.models';
import { BookingsService } from './bookings.service';

describe('BookingsService', () => {
  let service: BookingsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BookingsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('sends day filters to the API in one paged request', () => {
    service.list({ arriving: '2027-01-01', page: 2, per_page: 20 }).subscribe();

    const req = httpMock.expectOne((r) => r.url.endsWith('/bookings'));
    expect(req.request.params.get('arriving')).toBe('2027-01-01');
    expect(req.request.params.get('page')).toBe('2');
    req.flush({ message: 'OK', data: { items: [], pagination: { page: 2, per_page: 20, total: 0 } } });
  });

  it('loads the calendar window from the slim endpoint in one request', () => {
    let result: Stay[] = [];
    service.calendar('2027-01-01', '2027-01-14').subscribe((items) => (result = items));

    const req = httpMock.expectOne((r) => r.url.endsWith('/bookings/calendar'));
    expect(req.request.params.get('from')).toBe('2027-01-01');
    expect(req.request.params.get('to')).toBe('2027-01-14');
    req.flush({ message: 'OK', data: [{ id: 7, check_in: '2027-01-02', check_out: '2027-01-04', status: 'confirmed', rooms: [] }] });

    expect(result.map((s) => s.id)).toEqual([7]);
  });
});
