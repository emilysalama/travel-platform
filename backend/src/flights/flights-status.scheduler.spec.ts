jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_MINUTE: '* * * * *' },
}));

import { BookingStatus } from '../common/enums';
import { FlightsService } from './flights.service';
import { FlightsStatusScheduler } from './flights-status.scheduler';

describe('FlightsStatusScheduler (FLT-30, GEN-11)', () => {
  it('marks departed flights, then completes bookings whose segments have all arrived', async () => {
    const flights = { markFlightsDeparted: jest.fn(async () => 2) };
    const bookingModel = {
      updateMany: jest.fn(() => ({ exec: async () => ({ modifiedCount: 3 }) })),
    };
    const scheduler = new FlightsStatusScheduler(
      flights as unknown as FlightsService,
      bookingModel as any,
    );

    await expect(scheduler.markDepartedFlights()).resolves.toBe(2);

    const [filter, update] = bookingModel.updateMany.mock.calls[0] as unknown as [any, any];
    expect(filter.status).toBe(BookingStatus.CONFIRMED);
    expect(filter['segments.0']).toEqual({ $exists: true });
    expect(filter.segments.$not.$elemMatch.arrivalTime.$gt).toBeInstanceOf(Date);
    expect(update).toEqual({ $set: { status: BookingStatus.COMPLETED } });
  });

});
