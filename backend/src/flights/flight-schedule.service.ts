import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { assertModeratorOf } from '../auth/ownership';
import { BookingStatus, FlightStatus, ProviderType } from '../common/enums';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../flight-bookings/schemas/flight-booking.schema';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { Airport, AirportDocument } from '../reference/schemas/airport.schema';
import { localAirportTimeToUtc } from './utils/local-time';
import { Flight, FlightDocument } from './schemas/flight.schema';
import { UpdateScheduledFlightDto } from './dto/update-scheduled-flight.dto';

@Injectable()
export class FlightScheduleService {
  constructor(
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    @InjectModel(Airport.name)
    private readonly airportModel: Model<AirportDocument>,
    @InjectModel(FlightBooking.name)
    private readonly bookingModel: Model<FlightBookingDocument>,
    private readonly notificationsService: NotificationsService,
  ) {}

  async updateScheduledFlight(
    flightId: string,
    dto: UpdateScheduledFlightDto,
    user: AuthUser,
  ) {
    if (!Types.ObjectId.isValid(flightId))
      throw new BadRequestException('Invalid flight ID');
    const flight = await this.flightModel.findById(flightId).exec();
    if (!flight) throw new NotFoundException('Flight not found');
    assertModeratorOf(user, ProviderType.AIRLINE, flight.airlineId);
    if (flight.status !== FlightStatus.SCHEDULED) {
      throw new BadRequestException('Only Scheduled flights are editable');
    }

    const hasAirportChange =
      (dto.departureAirport &&
        dto.departureAirport.toUpperCase() !== flight.departureAirport) ||
      (dto.arrivalAirport &&
        dto.arrivalAirport.toUpperCase() !== flight.arrivalAirport);
    if (hasAirportChange) {
      const hasAnyBooking = await this.bookingModel.exists({
        'segments.flightId': flight._id,
      });
      if (hasAnyBooking)
        throw new BadRequestException(
          'Airports cannot be changed after a flight has a booking',
        );
    }

    const departureCode =
      dto.departureAirport?.toUpperCase() ?? flight.departureAirport;
    const arrivalCode =
      dto.arrivalAirport?.toUpperCase() ?? flight.arrivalAirport;
    if (departureCode === arrivalCode)
      throw new BadRequestException(
        'Departure and arrival airports must be different',
      );
    if (
      dto.departureAirport &&
      departureCode !== flight.departureAirport &&
      !dto.departureLocalDateTime
    ) {
      throw new BadRequestException(
        'A new local departure time is required when changing the departure airport',
      );
    }
    if (
      dto.arrivalAirport &&
      arrivalCode !== flight.arrivalAirport &&
      !dto.arrivalLocalDateTime
    ) {
      throw new BadRequestException(
        'A new local arrival time is required when changing the arrival airport',
      );
    }

    const [departureAirport, arrivalAirport] = await Promise.all([
      this.airportModel.findOne({ iataCode: departureCode }).lean().exec(),
      this.airportModel.findOne({ iataCode: arrivalCode }).lean().exec(),
    ]);
    if (!departureAirport || !arrivalAirport)
      throw new BadRequestException(
        'Both airports must exist in the airport reference list',
      );

    const departureTimeUtc = dto.departureLocalDateTime
      ? localAirportTimeToUtc(
          dto.departureLocalDateTime,
          departureAirport.timeZone,
        )
      : flight.departureTimeUtc;
    const arrivalTimeUtc = dto.arrivalLocalDateTime
      ? localAirportTimeToUtc(dto.arrivalLocalDateTime, arrivalAirport.timeZone)
      : flight.arrivalTimeUtc;
    if (arrivalTimeUtc <= departureTimeUtc)
      throw new BadRequestException(
        'Arrival time must be after departure time in UTC',
      );

    const updatedCabins = this.updateCabins(flight.cabins ?? [], dto.cabins);
    const changes: Record<string, unknown> = {};
    if (departureCode !== flight.departureAirport)
      changes.departureAirport = departureCode;
    if (arrivalCode !== flight.arrivalAirport)
      changes.arrivalAirport = arrivalCode;
    if (departureTimeUtc.getTime() !== flight.departureTimeUtc.getTime()) {
      changes.departureTimeUtc = departureTimeUtc;
    }
    if (dto.departureLocalDateTime)
      changes.departureLocalDate = dto.departureLocalDateTime.slice(0, 10);
    if (arrivalTimeUtc.getTime() !== flight.arrivalTimeUtc.getTime())
      changes.arrivalTimeUtc = arrivalTimeUtc;
    if (updatedCabins) changes.cabins = updatedCabins;
    if (Object.keys(changes).length === 0)
      throw new BadRequestException('No flight changes supplied');

    const updateTime = new Date();
    if (flight.departureTimeUtc <= updateTime) {
      throw new BadRequestException('Departed flights cannot be edited');
    }

    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          _id: flight._id,
          airlineId: flight.airlineId,
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $gt: updateTime },
          cabins: flight.cabins,
        },
        { $set: changes },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated)
      throw new ConflictException(
        'Flight changed while this update was being prepared; reload and retry',
      );

    if (changes.departureTimeUtc || changes.arrivalTimeUtc) {
      await this.notifyConfirmedPassengers(updated, changes);
    }
    return updated.toObject();
  }

  private updateCabins(
    current: FlightDocument['cabins'],
    requested?: UpdateScheduledFlightDto['cabins'],
  ) {
    if (!requested) return undefined;
    if (requested.length === 0)
      throw new BadRequestException('At least one cabin change is required');
    const known = new Map(current.map((cabin) => [cabin.cabinClass, cabin]));
    const requestedClasses = new Set(
      requested.map((cabin) => cabin.cabinClass),
    );
    if (requestedClasses.size !== requested.length)
      throw new BadRequestException('Cabin categories must be unique');
    for (const change of requested) {
      if (!known.has(change.cabinClass))
        throw new BadRequestException(
          `Cabin ${change.cabinClass} does not exist on this flight`,
        );
      if (change.price === undefined && change.totalSeats === undefined) {
        throw new BadRequestException(
          `Cabin ${change.cabinClass} has no editable values`,
        );
      }
    }
    return current.map((cabin) => {
      const change = requested.find(
        (item) => item.cabinClass === cabin.cabinClass,
      );
      if (!change) return cabin;
      const occupied = cabin.totalSeats - cabin.availableSeats;
      const totalSeats = change.totalSeats ?? cabin.totalSeats;
      if (totalSeats < occupied)
        throw new BadRequestException(
          'Seat capacity cannot be reduced below booked or held seats',
        );
      return {
        cabinClass: cabin.cabinClass,
        price: change.price ?? cabin.price,
        totalSeats,
        availableSeats: totalSeats - occupied,
        freeBaggageCount: cabin.freeBaggageCount,
        baggageMaxWeightKg: cabin.baggageMaxWeightKg,
      };
    });
  }

  private async notifyConfirmedPassengers(
    flight: FlightDocument,
    changes: Record<string, unknown>,
  ) {
    const bookings = await this.bookingModel
      .find({
        'segments.flightId': flight._id,
        status: BookingStatus.CONFIRMED,
      })
      .select('user')
      .lean<Array<Pick<FlightBooking, 'user'>>>()
      .exec();
    const recipients = [
      ...new Map(
        bookings.map((booking) => [String(booking.user), booking.user]),
      ).values(),
    ];
    await Promise.all(
      recipients.map((recipientId) =>
        this.notificationsService.createForUser({
          recipientId,
          type: NotificationType.FLIGHT_SCHEDULE_CHANGED,
          title: 'Flight schedule changed',
          message: `The schedule for flight ${flight.flightNumber} has changed. Please review your booking.`,
          data: {
            flightId: String(flight._id),
            departureTimeUtc:
              changes.departureTimeUtc ?? flight.departureTimeUtc,
            arrivalTimeUtc: changes.arrivalTimeUtc ?? flight.arrivalTimeUtc,
          },
        }),
      ),
    );
  }
}
