import { TestBed } from '@angular/core/testing';

import { Booking, Room } from '../../../core/models/api.models';
import { BookingTimeline } from './booking-timeline';

const room = { id: 1, room_number: '101', room_type_name: 'Std' } as Room;
const booking = {
  id: 7, status: 'confirmed', check_in: '2026-12-14', check_out: '2026-12-16', guest_name: 'Maria',
  rooms: [{ room_id: 1, room_number: '101' }],
} as Booking;

describe('BookingTimeline', () => {
  it('labels days with their own date in every time zone (date-only strings are local)', () => {
    const fixture = TestBed.createComponent(BookingTimeline);
    fixture.componentRef.setInput('rooms', [room]);
    fixture.componentRef.setInput('bookings', [booking]);
    fixture.componentRef.setInput('start', '2026-12-14');
    fixture.componentRef.setInput('days', 3);
    fixture.detectChanges();
    const days = [...fixture.nativeElement.querySelectorAll('.header .day')].map((d: Element) => d.textContent!.replace(/\s+/g, ' ').trim());
    expect(days).toEqual(['Mon14', 'Tue15', 'Wed16']);
    const bar: HTMLElement = fixture.nativeElement.querySelector('.bar');
    expect(bar.style.gridColumn).toBe('1 / span 2'); // nights of the 14th and 15th
  });
});
