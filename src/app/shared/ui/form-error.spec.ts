import { HttpErrorResponse } from '@angular/common/http';

import { formError } from './error-state';

const http = (status: number, body: object) => new HttpErrorResponse({ status, error: body });

describe('formError', () => {
  const err = http(422, { message: 'Validation failed' });

  it('uses the API message when there are no field errors', () => {
    expect(formError(http(409, { message: 'Room is booked' }), {}, ['name'])).toBe('Room is booked');
  });

  it('says nothing extra for one error shown next to its field', () => {
    expect(formError(err, { amount: 'Balance due is 4600.00' }, ['amount'])).toBeNull();
  });

  it('points at the fields when several are shown', () => {
    expect(formError(err, { name: 'x', email: 'y' }, ['name', 'email'])).toBe('Check the highlighted fields.');
  });

  it('spells out errors for keys the form has no input for', () => {
    expect(formError(err, { status: 'Booking is cancelled' }, ['amount'])).toBe('Booking is cancelled');
  });
});
