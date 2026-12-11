import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { assertModeratorOf } from '../auth/ownership';
import { BookingStatus, ProviderType } from '../common/enums';
import { PAGE_SIZE } from '../common/constants';
import { buildPage } from '../common/utils/paginate';
import { Flight, FlightDocument } from './schemas/flight.schema';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../flight-bookings/schemas/flight-booking.schema';

type PassengerExportRow = {
  bookingReference: string;
  passengerName: string;
  cabinClass: string;
  seatNumber: string;
  status: BookingStatus;
};

type BookingReportRecord = Pick<
  FlightBooking,
  'bookingReference' | 'segments' | 'passengers' | 'status'
>;

@Injectable()
export class FlightAirlineBookingsService {
  constructor(
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    @InjectModel(FlightBooking.name)
    private readonly bookingModel: Model<FlightBookingDocument>,
  ) {}

  async listFlightBookings(flightId: string, page: number, user: AuthUser) {
    const { flight, filter } = await this.getOwnedFlightAndFilter(
      flightId,
      user,
    );
    if (!Number.isInteger(page) || page < 1) {
      throw new BadRequestException('page must be a positive integer');
    }

    const [bookings, total] = await Promise.all([
      this.bookingModel
        .find(filter)
        .select('bookingReference segments passengers status createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean<BookingReportRecord[]>()
        .exec(),
      this.bookingModel.countDocuments(filter).exec(),
    ]);

    return {
      ...buildPage(
        bookings.map((booking) => this.mapBooking(booking, flight._id)),
        total,
        page,
      ),
      remainingSeats: (flight.cabins ?? []).map((cabin) => ({
        cabinClass: cabin.cabinClass,
        seatsRemaining: cabin.availableSeats,
      })),
    };
  }

  async exportFlightBookings(
    flightId: string,
    user: AuthUser,
  ): Promise<string> {
    const { flight, filter } = await this.getOwnedFlightAndFilter(
      flightId,
      user,
    );
    const bookings = await this.bookingModel
      .find(filter)
      .select('bookingReference segments passengers status')
      .sort({ createdAt: -1 })
      .lean<BookingReportRecord[]>()
      .exec();
    const rows: PassengerExportRow[] = bookings.flatMap((booking) => {
      const segment = booking.segments?.find((item) =>
        item.flightId.equals(flight._id),
      );
      if (!segment) return [];
      return (booking.passengers ?? []).map((passenger) => ({
        bookingReference: booking.bookingReference,
        passengerName: passenger.fullName,
        cabinClass: segment.cabinClass,
        seatNumber: passenger.seatNumber ?? '',
        status: booking.status,
      }));
    });

    return [
      [
        'bookingReference',
        'passengerName',
        'cabinClass',
        'seatNumber',
        'status',
      ]
        .map(csvCell)
        .join(','),
      ...rows.map((row) =>
        [
          row.bookingReference,
          row.passengerName,
          row.cabinClass,
          row.seatNumber,
          row.status,
        ]
          .map(csvCell)
          .join(','),
      ),
    ].join('\r\n');
  }

  private async getOwnedFlightAndFilter(flightId: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(flightId)) {
      throw new BadRequestException('Invalid flight ID');
    }
    const flight = await this.flightModel.findById(flightId).exec();
    if (!flight) throw new NotFoundException('Flight not found');
    assertModeratorOf(user, ProviderType.AIRLINE, flight.airlineId);
    return {
      flight,
      filter: {
        'segments.flightId': flight._id,
        // FLT-29: Confirmed and Cancelled bookings (Completed once the flight has arrived).
        status: {
          $in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED, BookingStatus.CANCELLED],
        },
      },
    };
  }

  private mapBooking(booking: BookingReportRecord, flightId: Types.ObjectId) {
    const segment = booking.segments?.find((item) =>
      item.flightId.equals(flightId),
    );
    return {
      bookingReference: booking.bookingReference,
      cabinClass: segment?.cabinClass,
      seats: segment?.seatCount ?? 0,
      passengers: (booking.passengers ?? []).map((passenger) => ({
        name: passenger.fullName,
        seatNumber: passenger.seatNumber ?? null,
      })),
      status: booking.status,
    };
  }
}

function csvCell(value: string): string {
  const text = value;
  const safe = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
