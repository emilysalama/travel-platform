import { canHostGuests, cheapestPrice, escapeRegex, isStayCovered } from './room-coverage';

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const avail = (a: string, b: string) => ({ startDate: d(a), endDate: d(b), status: 'Available' as const });
const blocked = (a: string, b: string) => ({ startDate: d(a), endDate: d(b), status: 'Blocked' as const });

describe('isStayCovered', () => {
  it('true when one Available range covers the stay', () => {
    expect(isStayCovered([avail('2026-12-01', '2026-12-31')], d('2026-12-10'), d('2026-12-13'))).toBe(true);
  });
  it('true when adjacent Available ranges cover it together', () => {
    const r = [avail('2026-12-01', '2026-12-11'), avail('2026-12-11', '2026-12-20')];
    expect(isStayCovered(r, d('2026-12-09'), d('2026-12-14'))).toBe(true);
  });
  it('false with a gap, with no ranges, or when the range ends early', () => {
    const gap = [avail('2026-12-01', '2026-12-10'), avail('2026-12-12', '2026-12-20')];
    expect(isStayCovered(gap, d('2026-12-09'), d('2026-12-13'))).toBe(false);
    expect(isStayCovered([], d('2026-12-09'), d('2026-12-13'))).toBe(false);
    expect(isStayCovered([avail('2026-12-01', '2026-12-12')], d('2026-12-10'), d('2026-12-13'))).toBe(false);
  });
  it('false when any Blocked range touches the stay', () => {
    const r = [avail('2026-12-01', '2026-12-31'), blocked('2026-12-11', '2026-12-12')];
    expect(isStayCovered(r, d('2026-12-10'), d('2026-12-13'))).toBe(false);
  });
  it('a Blocked range that only starts at check-out does not matter', () => {
    const r = [avail('2026-12-01', '2026-12-31'), blocked('2026-12-13', '2026-12-15')];
    expect(isStayCovered(r, d('2026-12-10'), d('2026-12-13'))).toBe(true);
  });
});

describe('canHostGuests', () => {
  const rooms = [{ maxOccupancy: 2 }, { maxOccupancy: 4 }, { maxOccupancy: 3 }];
  it('needs at least the requested number of rooms', () => {
    expect(canHostGuests(rooms, 2, 4)).toBe(false);
  });
  it('uses the largest rooms for the capacity check', () => {
    expect(canHostGuests(rooms, 7, 2)).toBe(true); // 4 + 3
    expect(canHostGuests(rooms, 8, 2)).toBe(false);
    expect(canHostGuests(rooms, 4, 1)).toBe(true);
    expect(canHostGuests(rooms, 5, 1)).toBe(false);
  });
});

describe('cheapestPrice / escapeRegex', () => {
  it('takes the lowest price', () => {
    expect(cheapestPrice([{ pricePerNight: 90 }, { pricePerNight: 60 }, { pricePerNight: 75 }])).toBe(60);
  });
  it('escapes regex characters so user text is literal', () => {
    expect(new RegExp(`^${escapeRegex('St. (Paul)+')}$`, 'i').test('st. (paul)+')).toBe(true);
    expect(new RegExp(`^${escapeRegex('a.c')}$`).test('abc')).toBe(false);
  });
});
