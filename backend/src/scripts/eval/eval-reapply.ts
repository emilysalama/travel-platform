import { randomInt } from 'crypto';
import { Types } from 'mongoose';

import { BookingStatus, FlightStatus } from '../../common/enums';
import {
  LOCKOUT_MINUTES,
  SESSION_INACTIVITY_MINUTES,
} from '../../common/constants';
import { CabinClass } from '../../flights/enums/cabin-class.enum';
import { PassengerType } from '../../flight-bookings/enums/passenger-type.enum';
import { ACCOUNTS, EXTRA_ACCOUNTS } from './eval-builder';
import { EvalModels, refreshFxCache } from './eval-common';

/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call -- seed rows are built from loosely typed mongoose documents */

export const HOLD_F5_FLIGHT = 'LT401';
export const HOLD_MINUTES = 10;

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Re-creates the rows that expire (Seed List "Re-apply"): U4 lock (15 min), HOLD-F5 (10 min),
 * S1 inactive U2 session (> 30 min), and refreshes FX1 for today.
 */
export async function reapplyExpiring(
  m: EvalModels,
  currencies: string[],
  now = new Date(),
): Promise<string[]> {
  const out: string[] = [];
  const time = (d: Date) =>
    d.toLocaleTimeString('en-GB', {
      timeZone: 'Africa/Cairo',
      hour: '2-digit',
      minute: '2-digit',
    });

  // U4: locked until now + 15 min (the app resets the counter when it locks)
  const lockUntil = new Date(now.getTime() + LOCKOUT_MINUTES * 60000);
  const u4 = await m.user.updateOne(
    { email: ACCOUNTS.U4.email },
    { $set: { lockUntil, failedLoginAttempts: 0 } },
  );
  out.push(
    u4.matchedCount
      ? `U4 ${ACCOUNTS.U4.email} locked until ${time(lockUntil)} (Cairo)`
      : 'U4 not found - run seed:eval first',
  );

  // HOLD-F5: a fresh Pending Payment hold on F5 (any older seeded hold is expired and its seat released)
  const flight: any = await m.flight
    .findOne({ flightNumber: HOLD_F5_FLIGHT, status: FlightStatus.SCHEDULED })
    .exec();
  const holder: any = await m.user
    .findOne({ email: EXTRA_ACCOUNTS[0].email })
    .exec();
  if (!flight || !holder) {
    out.push(
      `HOLD-F5 skipped: flight ${HOLD_F5_FLIGHT} (Scheduled) or ${EXTRA_ACCOUNTS[0].email} not found`,
    );
  } else {
    const old = await m.flightBooking
      .find({
        user: holder._id,
        'segments.flightId': flight._id,
        status: BookingStatus.PENDING_PAYMENT,
      })
      .exec();
    for (const b of old) {
      const flipped = await m.flightBooking.findOneAndUpdate(
        { _id: b._id, status: BookingStatus.PENDING_PAYMENT },
        { $set: { status: BookingStatus.EXPIRED } },
      );
      if (flipped) {
        await m.flight.updateOne(
          { _id: flight._id, 'cabins.cabinClass': CabinClass.ECONOMY },
          { $inc: { 'cabins.$.availableSeats': 1 } },
        );
      }
    }
    const reserved = await m.flight.findOneAndUpdate(
      {
        _id: flight._id,
        cabins: {
          $elemMatch: {
            cabinClass: CabinClass.ECONOMY,
            availableSeats: { $gte: 1 },
          },
        },
      },
      { $inc: { 'cabins.$.availableSeats': -1 } },
      { new: true },
    );
    if (!reserved) {
      out.push('HOLD-F5 skipped: no free Economy seat on F5');
    } else {
      const economy = flight.cabins.find(
        (c: any) => c.cabinClass === CabinClass.ECONOMY,
      );
      const expiresAt = new Date(now.getTime() + HOLD_MINUTES * 60000);
      const hold = await m.flightBooking.create({
        _id: new Types.ObjectId(),
        bookingReference: `FB-${Array.from({ length: 6 }, () => REF_CHARS[randomInt(REF_CHARS.length)]).join('')}`,
        user: holder._id,
        status: BookingStatus.PENDING_PAYMENT,
        isRoundTrip: false,
        segments: [
          {
            flightId: flight._id,
            flightNumber: flight.flightNumber,
            airlineId: flight.airlineId,
            airlineName: flight.airlineName,
            departureAirport: flight.departureAirport,
            arrivalAirport: flight.arrivalAirport,
            departureTime: flight.departureTimeUtc,
            arrivalTime: flight.arrivalTimeUtc,
            cabinClass: CabinClass.ECONOMY,
            seatPrice: economy.price,
            seatCount: 1,
          },
        ],
        passengers: [
          {
            fullName: holder.name,
            dateOfBirth: new Date('1994-09-03T00:00:00.000Z'),
            passportNumber: `A${randomInt(10000000, 99999999)}`,
            type: PassengerType.ADULT,
            extraBags: 0,
            extraBaggageWeightsKg: [],
            extraBaggageFee: 0,
          },
        ],
        totalSeats: 1,
        fareTotal: economy.price,
        baggageTotal: 0,
        totalAmount: economy.price,
        currency: 'EGP',
        expiresAt,
      });
      out.push(
        `HOLD-F5 ${hold.bookingReference} by ${holder.email} on ${HOLD_F5_FLIGHT}, expires ${time(expiresAt)} (Cairo)`,
      );
    }
  }

  // S1: U2's sessions last used more than 30 minutes ago
  const u2: any = await m.user
    .findOne({ email: ACCOUNTS.U2.email })
    .select('+refreshTokens')
    .exec();
  const tokens = u2?.refreshTokens?.length ?? 0;
  if (!u2) {
    out.push('S1 skipped: U2 not found');
  } else if (tokens === 0) {
    out.push(
      `S1: U2 has no session yet - log in as ${ACCOUNTS.U2.email} in the S1 browser at least 15 minutes before the slot, then run seed:eval:reapply again`,
    );
  } else {
    const lastActivity = new Date(
      now.getTime() - (SESSION_INACTIVITY_MINUTES + 1) * 60000,
    );
    const expiresAt = new Date(
      lastActivity.getTime() + SESSION_INACTIVITY_MINUTES * 60000,
    );
    await m.user.updateOne(
      { _id: u2._id },
      { $set: { 'refreshTokens.$[].expiresAt': expiresAt } },
    );
    out.push(
      `S1: ${tokens} U2 session(s) backdated (last activity ${time(lastActivity)} Cairo); the access cookie must also be > 15 min old`,
    );
  }

  out.push(...(await refreshFxCache(m, currencies)));
  return out;
}
