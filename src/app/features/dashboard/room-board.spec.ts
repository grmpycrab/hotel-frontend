import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Booking, Room } from '../../core/models/api.models';
import { RoomBoard } from './room-board';

const room = (id: number, num: string, status: Room['status'] = 'available'): Room =>
  ({ id, room_number: num, status, room_type_id: 1, room_type_name: 'Std', floor: null, base_rate: '1', capacity: 2 }) as Room;
const booking = (id: number, roomId: number, status: Booking['status'], check_in: string, check_out: string): Booking =>
  ({ id, status, check_in, check_out, guest_name: 'Ana Cruz', rooms: [{ room_id: roomId, room_number: '', room_type_id: 1, room_type_name: '', price: '1' }] }) as Booking;

describe('RoomBoard', () => {
  it('colours each room by what happens in it today', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(RoomBoard);
    fixture.componentRef.setInput('today', '2027-01-10');
    fixture.componentRef.setInput('rooms', [room(1, '101'), room(2, '102'), room(3, '103'), room(4, '104', 'maintenance'), room(5, '10')]);
    fixture.componentRef.setInput('bookings', [
      booking(7, 1, 'checked_in', '2027-01-09', '2027-01-12'),
      booking(8, 2, 'checked_in', '2027-01-08', '2027-01-10'),
      booking(9, 3, 'confirmed', '2027-01-10', '2027-01-11'),
    ]);
    fixture.detectChanges();

    const tiles = [...fixture.nativeElement.querySelectorAll('.tile')] as HTMLButtonElement[];
    expect(tiles.map((t) => [t.textContent?.trim(), t.dataset['state']])).toEqual([
      ['10', 'available'],
      ['101', 'occupied'],
      ['102', 'departing'],
      ['103', 'arriving'],
      ['104', 'blocked'],
    ]);
    let opened: unknown = null;
    fixture.componentInstance.open.subscribe((t) => (opened = t));
    tiles[1].click();
    expect(opened).toMatchObject({ state: 'occupied', booking: { id: 7 } });
    expect(tiles[1].getAttribute('aria-label')).toContain('Ana Cruz');
  });
});
