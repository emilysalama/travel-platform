import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { BookingStatus } from '../common/enums';
import { ReferenceService } from '../reference/reference.service';
import { HotelsService } from './hotels.service';

const chain = (value: unknown) => {
  const q: any = {};
  for (const m of ['select', 'sort', 'lean']) q[m] = () => q;
  q.exec = async () => value;
  return q;
};

const COUNTRIES = [{ code: 'EG', name: 'Egypt', currency: 'EGP' }];
const CITIES = [
  { cityId: 'cairo', name: 'Cairo', countryCode: 'EG' },
  { cityId: 'luxor', name: 'Luxor', countryCode: 'EG' },
  { cityId: 'dubai', name: 'Dubai', countryCode: 'AE' },
];

/** The real ReferenceService over in-memory lists. */
const reference = () => {
  const match = (rx: RegExp, rows: any[], extra: (r: any) => boolean = () => true) =>
    rows.find((r) => rx.test(r.name) && extra(r)) ?? null;
  return new ReferenceService(
    {} as any,
    { findOne: (q: any) => chain(match(q.name, CITIES, (r) => !q.countryCode || r.countryCode === q.countryCode)) } as any,
    { findOne: (q: any) => chain(match(q.name, COUNTRIES)) } as any,
    {} as any,
  );
};

describe('ReferenceService official lists (GEN-12)', () => {
  it('finds countries and cities case-insensitively with their official spelling', async () => {
    const ref = reference();
    await expect(ref.requireCountry(' egypt ')).resolves.toMatchObject({ code: 'EG', name: 'Egypt' });
    await expect(ref.requireCity('LUXOR')).resolves.toMatchObject({ name: 'Luxor', countryCode: 'EG' });
  });

  it('rejects unknown names with a field error, and a city outside the given country', async () => {
    const ref = reference();
    await expect(ref.requireCountry('Atlantis', 'countries')).rejects.toMatchObject({
      response: { errors: [{ field: 'countries' }] },
    });
    await expect(ref.requireCity('Dubai', 'city', 'EG')).rejects.toThrow(BadRequestException);
    await expect(ref.requireCity('Cai.o')).rejects.toThrow(BadRequestException);
  });
});

describe('HotelsService official location (HTL-01) and room status (HTL-08)', () => {
  const hotelId = new Types.ObjectId();
  const r1 = { _id: new Types.ObjectId(), name: '101', type: 'Double', isActive: true };
  const r5 = { _id: new Types.ObjectId(), name: '105', type: 'Double', isActive: false };
  let hotelModel: any;
  let service: HotelsService;
  let booked: any[];
  let ranges: any[];

  beforeEach(() => {
    booked = [];
    ranges = [];
    hotelModel = {
      findById: jest.fn(() => ({ ...chain({ _id: hotelId, country: 'Egypt', city: 'Cairo', isActive: true }) })),
      findByIdAndUpdate: jest.fn((_id: any, update: any) => chain({ _id: hotelId, ...update.$set })),
    };
    service = new HotelsService(
      hotelModel,
      { find: () => chain([r1, r5]) } as any,
      { find: () => chain(ranges) } as any,
      {} as any,
      { getImage: async () => undefined } as any,
      { findBookedRooms: async () => booked } as any,
      reference(),
    );
  });

  it('stores the official country and city spelling and rejects a city outside the country', async () => {
    await service.updateHotel(String(hotelId), { country: 'egypt', city: 'luxor' } as any);
    expect(hotelModel.findByIdAndUpdate.mock.calls[0][1].$set).toMatchObject({
      country: 'Egypt',
      city: 'Luxor',
      cityId: 'luxor',
      countryCode: 'EG',
    });
    await expect(service.updateHotel(String(hotelId), { city: 'Dubai' } as any)).rejects.toMatchObject({
      response: { errors: [{ field: 'city' }] },
    });
    await expect(service.updateHotel(String(hotelId), { country: 'Narnia' } as any)).rejects.toMatchObject({
      response: { errors: [{ field: 'country' }] },
    });
  });

  it('splits the range into Available, Booked (with reference), Blocked and Not available periods', async () => {
    ranges = [
      { roomId: r1._id, status: 'Available', startDate: new Date('2027-01-01'), endDate: new Date('2027-02-01') },
      { roomId: r5._id, status: 'Blocked', startDate: new Date('2027-01-05'), endDate: new Date('2027-01-09') },
    ];
    booked = [
      {
        roomId: String(r1._id),
        reservationId: 'x',
        reference: 'HB-ABC123',
        status: BookingStatus.CONFIRMED,
        checkIn: new Date('2027-01-06'),
        checkOut: new Date('2027-01-08'),
      },
    ];
    const result = await service.getRoomStatus(String(hotelId), '2027-01-05', '2027-01-10');

    expect(result.rooms[0]).toMatchObject({ roomName: '101', isActive: true });
    expect(result.rooms[0].periods).toEqual([
      { from: '2027-01-05', to: '2027-01-06', status: 'Available' },
      {
        from: '2027-01-06',
        to: '2027-01-08',
        status: 'Booked',
        reference: 'HB-ABC123',
        reservationStatus: BookingStatus.CONFIRMED,
      },
      { from: '2027-01-08', to: '2027-01-10', status: 'Available' },
    ]);
    expect(result.rooms[1]).toMatchObject({ roomName: '105', isActive: false });
    expect(result.rooms[1].periods).toEqual([
      { from: '2027-01-05', to: '2027-01-09', status: 'Blocked' },
      { from: '2027-01-09', to: '2027-01-10', status: 'Not available' },
    ]);
  });

  it('rejects an end date not after the start date', async () => {
    await expect(service.getRoomStatus(String(hotelId), '2027-01-05', '2027-01-05')).rejects.toThrow(
      BadRequestException,
    );
  });
});
