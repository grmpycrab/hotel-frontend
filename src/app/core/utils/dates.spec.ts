import { addDaysIso, isoDate } from './dates';

describe('dates', () => {
  it("gives the date in the hotel's time zone, not the browser's", () => {
    const moment = new Date('2026-12-14T20:30:00Z'); // 04:30 next day in Manila
    expect(isoDate(moment, 'Asia/Manila')).toBe('2026-12-15');
    expect(isoDate(moment, 'America/New_York')).toBe('2026-12-14');
  });

  it('adds days across month and year ends', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2027-03-01', -1)).toBe('2027-02-28');
  });
});
