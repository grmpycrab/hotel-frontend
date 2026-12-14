import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Booking } from '../models/api.models';
import { BookingsService } from './bookings.service';

describe('BookingsService.listAll', () => {
  let service: BookingsService;
  let httpMock: HttpTestingController;

  const page = (ids: number[], pageNo: number, total: number) => ({
    message: 'OK',
    data: { items: ids.map((id) => ({ id }) as Booking), pagination: { page: pageNo, per_page: 100, total } },
  });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BookingsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('stops after one request when everything fits on the first page', () => {
    let result: Booking[] = [];
    service.listAll({ from: '2027-01-01' }).subscribe((items) => (result = items));

    httpMock.expectOne((r) => r.params.get('per_page') === '100' && !r.params.has('page')).flush(page([1, 2], 1, 2));

    expect(result.map((b) => b.id)).toEqual([1, 2]);
  });

  it('fetches the remaining pages instead of stopping at 100', () => {
    let result: Booking[] = [];
    service.listAll({ from: '2027-01-01' }).subscribe((items) => (result = items));

    httpMock.expectOne((r) => !r.params.has('page')).flush(page([1], 1, 250));
    httpMock.expectOne((r) => r.params.get('page') === '2').flush(page([2], 2, 250));
    httpMock.expectOne((r) => r.params.get('page') === '3').flush(page([3], 3, 250));

    expect(result.map((b) => b.id)).toEqual([1, 2, 3]);
  });
});
