import { hotelTime } from './cart';

describe('hotelTime', () => {
  it('shows 12-hour time by default (the PH norm)', () => {
    expect(hotelTime('14:00')).toBe('2:00 PM');
    expect(hotelTime('00:30', '12h')).toBe('12:30 AM');
    expect(hotelTime('12:00:00', '12h')).toBe('12:00 PM');
  });

  it('shows 24-hour time when the hotel asks for it', () => {
    expect(hotelTime('9:05', '24h')).toBe('09:05');
    expect(hotelTime('14:00', '24h')).toBe('14:00');
  });

  it('leaves anything it cannot read as it is', () => {
    expect(hotelTime(null)).toBe('');
    expect(hotelTime('noon')).toBe('noon');
  });
});
