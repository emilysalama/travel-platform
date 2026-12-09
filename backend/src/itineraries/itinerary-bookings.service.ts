import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BookingStatus } from '../common/enums';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/schemas/hotel-booking.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { LinkBookingDto } from './dto/link-booking.dto';
import { ItinerariesService } from './itineraries.service';
import { ItineraryBookingLink } from './schemas/itinerary-booking-link.schema';
import { ItineraryDay } from './schemas/itinerary-day.schema';

@Injectable()
export class ItineraryBookingsService {
  constructor(
    @InjectModel(ItineraryBookingLink.name)
    private readonly linkModel: Model<ItineraryBookingLink>,
    @InjectModel(ItineraryDay.name)
    private readonly dayModel: Model<ItineraryDay>,
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBooking>,
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBooking>,
    @InjectModel(Hotel.name)
    private readonly hotelModel: Model<Hotel>,
    private readonly itineraries: ItinerariesService,
  ) {}

  async list(itineraryId: string, userId: string) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    const links = await this.linkModel
      .find({ itinerary: itinerary._id })
      .sort({ createdAt: 1 })
      .lean();
    return { bookings: links };
  }

  async link(itineraryId: string, userId: string, dto: LinkBookingDto) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);

    const day = await this.dayModel
      .findOne({ _id: new Types.ObjectId(dto.dayId), itinerary: itinerary._id })
      .lean();
    if (!day) {
      throw new NotFoundException('Itinerary day not found');
    }

    const existing = await this.linkModel
      .findOne({
        itinerary: itinerary._id,
        bookingType: dto.bookingType,
        bookingId: new Types.ObjectId(dto.bookingId),
      })
      .lean();
    if (existing) {
      throw new ConflictException('This booking is already linked to this itinerary');
    }

    let reference: string;
    let title: string;
    let amount: number;
    let currency = 'USD';

    if (dto.bookingType === 'flight') {
      const booking = await this.flightBookingModel
        .findOne({
          _id: new Types.ObjectId(dto.bookingId),
          user: new Types.ObjectId(userId),
        })
        .lean();
      if (!booking) {
        throw new NotFoundException('Flight booking not found');
      }
      if (booking.status !== BookingStatus.CONFIRMED) {
        throw new BadRequestException('Only Confirmed flight bookings can be linked');
      }
      const firstSeg = booking.segments?.[0];
      reference = booking.bookingReference;
      title = firstSeg
        ? `${firstSeg.airlineName} ${firstSeg.flightNumber} (${firstSeg.departureAirport} → ${firstSeg.arrivalAirport})`
        : `Flight ${booking.bookingReference}`;
      amount = Number(booking.totalAmount);
      currency = (booking.currency || 'USD').toUpperCase();
    } else {
      const booking = await this.hotelBookingModel
        .findOne({
          _id: new Types.ObjectId(dto.bookingId),
          userId: new Types.ObjectId(userId),
        })
        .lean();
      if (!booking) {
        throw new NotFoundException('Hotel reservation not found');
      }
      if (booking.status !== BookingStatus.CONFIRMED) {
        throw new BadRequestException('Only Confirmed hotel reservations can be linked');
      }
      const hotel = await this.hotelModel
        .findById(booking.hotelId)
        .select('name city')
        .lean();
      reference = booking.reference || String(booking._id);
      title = hotel
        ? `${hotel.name} (${booking.nights} ${booking.nights === 1 ? 'night' : 'nights'})`
        : `Hotel reservation (${booking.nights} ${booking.nights === 1 ? 'night' : 'nights'})`;
      amount = Number(booking.totalPrice);
      currency = 'USD';
    }

    const created = await this.linkModel.create({
      itinerary: itinerary._id,
      day: day._id,
      user: new Types.ObjectId(userId),
      bookingType: dto.bookingType,
      bookingId: new Types.ObjectId(dto.bookingId),
      reference,
      title,
      amount,
      currency,
    });

    return created.toObject();
  }

  async unlink(itineraryId: string, linkId: string, userId: string) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    const deleted = await this.linkModel
      .findOneAndDelete({
        _id: new Types.ObjectId(linkId),
        itinerary: itinerary._id,
      })
      .lean();
    if (!deleted) {
      throw new NotFoundException('Linked booking not found');
    }
    return { deleted: true, id: linkId };
  }
}
