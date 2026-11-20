import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import {
  BookingStatus,
  FlightStatus,
  ProviderType,
  Role,
} from '../common/enums';
import type { AuthUser } from '../auth/auth-user.interface';
import { RefundStatus as BookingRefundStatus } from '../flight-bookings/enums/refund-status.enum';
import {
  PaymentBookingType,
  RefundStatus,
} from '../payments/enums/payment.enums';
import { PaymentsService } from '../payments/payments.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Flight } from './schemas/flight.schema';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { FlightCancellationService } from './flight-cancellation.service';

const FLIGHT_ID = '65a1b2c3d4e5f67890123456';
const AIRLINE_ID = '65a1b2c3d4e5f67890123457';
const USER_ID = '65a1b2c3d4e5f67890123458';
const flight = (status = FlightStatus.SCHEDULED) => ({
  _id: new Types.ObjectId(FLIGHT_ID),
  airlineId: new Types.ObjectId(AIRLINE_ID),
  status,
  cancellationPolicy: [{ daysBeforeDeparture: 30, refundPercentage: 50 }],
});
const booking = (status: BookingStatus) => ({
  _id: new Types.ObjectId('65a1b2c3d4e5f67890123459'),
  user: new Types.ObjectId(USER_ID),
  bookingReference: 'FB-123',
  totalAmount: 120,
  status,
  segments: [
    {
      flightId: new Types.ObjectId(FLIGHT_ID),
      cabinClass: 'Economy',
      seatCount: 2,
      departureTime: new Date('2027-01-01T10:00:00Z'),
    },
  ],
});

type BookingStub = ReturnType<typeof booking>;
type FlightStub = ReturnType<typeof flight>;
type ExecQuery<T> = { exec: jest.Mock<Promise<T>, []> };
type BookingFindQuery = {
  session: jest.Mock<ExecQuery<BookingStub[]>, [SessionStub]>;
  limit: jest.Mock<BookingFindQuery, [number]>;
  exec: jest.Mock<Promise<BookingStub[]>, []>;
};
type UpdateDocument = {
  $set?: Record<string, unknown>;
  $inc?: Record<string, unknown>;
};
const bookingFindQuery = (rows: BookingStub[]): BookingFindQuery => {
  const query: BookingFindQuery = {
    session: jest
      .fn<ExecQuery<BookingStub[]>, [SessionStub]>()
      .mockReturnValue({
        exec: jest.fn<Promise<BookingStub[]>, []>().mockResolvedValue(rows),
      }),
    limit: jest.fn<BookingFindQuery, [number]>(),
    exec: jest.fn<Promise<BookingStub[]>, []>().mockResolvedValue(rows),
  };
  query.limit.mockReturnValue(query);
  return query;
};
type SessionStub = {
  withTransaction: jest.Mock<Promise<void>, [() => Promise<void>]>;
  endSession: jest.Mock<Promise<void>, []>;
};
type ProviderRefundParams = Parameters<PaymentsService['issueRefund']>[0];
type CancellationNotification = Parameters<
  NotificationsService['createForUser']
>[0];

describe('FlightCancellationService', () => {
  let service: FlightCancellationService;
  let flightModel: {
    findById: jest.Mock<ExecQuery<FlightStub | null>, [string]>;
    findOneAndUpdate: jest.Mock<
      ExecQuery<FlightStub | null>,
      [Record<string, unknown>, UpdateDocument, object]
    >;
    updateOne: jest.Mock<
      ExecQuery<{ modifiedCount: number }>,
      [Record<string, unknown>, UpdateDocument, object?]
    >;
  };
  let bookingModel: {
    find: jest.Mock<BookingFindQuery, [Record<string, unknown>]>;
    findOneAndUpdate: jest.Mock<
      ExecQuery<BookingStub | null>,
      [Record<string, unknown>, UpdateDocument, object]
    >;
    updateOne: jest.Mock<
      ExecQuery<{ modifiedCount: number }>,
      [Record<string, unknown>, UpdateDocument]
    >;
  };
  let paymentsService: {
    issueRefund: jest.Mock<
      Promise<{
        refundRequired: boolean;
        refundPercentage: number;
        refundAmount: number;
        refund: {
          _id?: Types.ObjectId;
          status: RefundStatus;
          stripeRefundId?: string;
        } | null;
      }>,
      [ProviderRefundParams]
    >;
  };
  let notificationsService: {
    createForUser: jest.Mock<Promise<unknown>, [CancellationNotification]>;
  };
  let connection: {
    startSession: jest.Mock<Promise<SessionStub>, []>;
  };
  let session: SessionStub;
  const moderator: AuthUser = {
    id: USER_ID,
    name: 'Moderator',
    email: 'moderator@example.test',
    role: Role.AIRLINE_MODERATOR,
    providerType: ProviderType.AIRLINE,
    providerId: AIRLINE_ID,
    mustChangePassword: false,
  };

  beforeEach(async () => {
    session = {
      withTransaction: jest
        .fn<Promise<void>, [() => Promise<void>]>()
        .mockImplementation(async (work) => work()),
      endSession: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    };
    connection = {
      startSession: jest
        .fn<Promise<SessionStub>, []>()
        .mockResolvedValue(session),
    };
    flightModel = {
      findById: jest
        .fn<ExecQuery<FlightStub | null>, [string]>()
        .mockReturnValue({
          exec: jest
            .fn<Promise<FlightStub | null>, []>()
            .mockResolvedValue(flight()),
        }),
      findOneAndUpdate: jest
        .fn<
          ExecQuery<FlightStub | null>,
          [Record<string, unknown>, UpdateDocument, object]
        >()
        .mockReturnValue({
          exec: jest
            .fn<Promise<FlightStub | null>, []>()
            .mockResolvedValue(flight(FlightStatus.CANCELLED)),
        }),
      updateOne: jest
        .fn<
          ExecQuery<{ modifiedCount: number }>,
          [Record<string, unknown>, UpdateDocument, object?]
        >()
        .mockReturnValue({
          exec: jest
            .fn<Promise<{ modifiedCount: number }>, []>()
            .mockResolvedValue({ modifiedCount: 1 }),
        }),
    };
    bookingModel = {
      find: jest
        .fn<BookingFindQuery, [Record<string, unknown>]>()
        .mockReturnValue({
          session: jest
            .fn<ExecQuery<BookingStub[]>, [SessionStub]>()
            .mockReturnValue({
              exec: jest.fn<Promise<BookingStub[]>, []>().mockResolvedValue([]),
            }),
        }),
      findOneAndUpdate: jest
        .fn<
          ExecQuery<BookingStub | null>,
          [Record<string, unknown>, UpdateDocument, object]
        >()
        .mockImplementation((filter) => ({
          exec: jest.fn<Promise<BookingStub | null>, []>().mockResolvedValue({
            ...booking(filter.status as BookingStatus),
            status: BookingStatus.CANCELLED,
          }),
        })),
      updateOne: jest
        .fn<
          ExecQuery<{ modifiedCount: number }>,
          [Record<string, unknown>, UpdateDocument]
        >()
        .mockReturnValue({
          exec: jest
            .fn<Promise<{ modifiedCount: number }>, []>()
            .mockResolvedValue({ modifiedCount: 1 }),
        }),
    };
    paymentsService = {
      issueRefund: jest
        .fn<
          Promise<{
            refundRequired: boolean;
            refundPercentage: number;
            refundAmount: number;
            refund: {
              _id?: Types.ObjectId;
              status: RefundStatus;
              stripeRefundId?: string;
            } | null;
          }>,
          [ProviderRefundParams]
        >()
        .mockResolvedValue({
          refundRequired: true,
          refundPercentage: 100,
          refundAmount: 120,
          refund: { status: RefundStatus.REFUNDED },
        }),
    };
    notificationsService = {
      createForUser: jest
        .fn<Promise<unknown>, [CancellationNotification]>()
        .mockResolvedValue({}),
    };
    const module = await Test.createTestingModule({
      providers: [
        FlightCancellationService,
        { provide: getModelToken(Flight.name), useValue: flightModel },
        {
          provide: getModelToken(FlightBooking.name),
          useValue: bookingModel,
        },
        { provide: getConnectionToken(), useValue: connection },
        { provide: PaymentsService, useValue: paymentsService },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();
    service = module.get(FlightCancellationService);
  });

  it('cancels a Scheduled flight, refunds confirmed bookings, releases pending holds, and notifies affected users', async () => {
    const confirmed = booking(BookingStatus.CONFIRMED);
    const pending = booking(BookingStatus.PENDING_PAYMENT);
    bookingModel.find.mockReturnValue(bookingFindQuery([confirmed, pending]));

    await expect(service.cancelFlight(FLIGHT_ID, moderator)).resolves.toEqual({
      flightId: FLIGHT_ID,
      status: FlightStatus.CANCELLED,
      alreadyCancelled: false,
      cancelledBookings: 2,
      failedRefunds: 0,
    });
    expect(flightModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: flight()._id, status: FlightStatus.SCHEDULED },
      { $set: { status: FlightStatus.CANCELLED } },
      { new: true, runValidators: true, session },
    );
    expect(paymentsService.issueRefund).toHaveBeenCalledWith({
      bookingType: PaymentBookingType.FLIGHT,
      bookingId: String(confirmed._id),
      userId: USER_ID,
      totalAmount: confirmed.totalAmount,
      eventDate: confirmed.segments[0].departureTime,
      tiers: [
        {
          daysBefore: 30,
          refundPercentage: 50,
        },
      ],
      isProviderCancellation: true,
    });
    const refundUpdate = bookingModel.updateOne.mock.calls[0][1];
    expect(refundUpdate.$set?.['cancellation.refundPercentage']).toBe(100);
    expect(flightModel.updateOne).toHaveBeenCalledTimes(2);
    expect(notificationsService.createForUser).toHaveBeenCalledTimes(2);
  });

  it('rejects a moderator who owns another airline flight', async () => {
    await expect(
      service.cancelFlight(FLIGHT_ID, {
        ...moderator,
        providerId: '65a1b2c3d4e5f67890129999',
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('validates flight IDs and reports missing flights', async () => {
    await expect(service.cancelFlight('invalid', moderator)).rejects.toThrow(
      BadRequestException,
    );
    flightModel.findById.mockReturnValue({
      exec: jest.fn<Promise<FlightStub | null>, []>().mockResolvedValue(null),
    });
    await expect(service.cancelFlight(FLIGHT_ID, moderator)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('rejects Departed flights and is idempotent for an already Cancelled flight', async () => {
    flightModel.findById.mockReturnValueOnce({
      exec: jest
        .fn<Promise<FlightStub | null>, []>()
        .mockResolvedValue(flight(FlightStatus.DEPARTED)),
    });
    await expect(service.cancelFlight(FLIGHT_ID, moderator)).rejects.toThrow(
      BadRequestException,
    );
    flightModel.findById.mockReturnValueOnce({
      exec: jest
        .fn<Promise<FlightStub | null>, []>()
        .mockResolvedValue(flight(FlightStatus.CANCELLED)),
    });
    await expect(
      service.cancelFlight(FLIGHT_ID, moderator),
    ).resolves.toMatchObject({ alreadyCancelled: true });
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(paymentsService.issueRefund).not.toHaveBeenCalled();
  });

  it('does not process bookings when another request wins the status transition', async () => {
    flightModel.findOneAndUpdate.mockReturnValue({
      exec: jest.fn<Promise<FlightStub | null>, []>().mockResolvedValue(null),
    });
    await expect(service.cancelFlight(FLIGHT_ID, moderator)).rejects.toThrow(
      ConflictException,
    );
    expect(bookingModel.find).not.toHaveBeenCalled();
  });

  it('records a failed provider refund while completing booking cancellation', async () => {
    const confirmed = booking(BookingStatus.CONFIRMED);
    bookingModel.find.mockReturnValue(bookingFindQuery([confirmed]));
    paymentsService.issueRefund.mockRejectedValue(
      new Error('payment unavailable'),
    );
    await expect(
      service.cancelFlight(FLIGHT_ID, moderator),
    ).resolves.toMatchObject({ failedRefunds: 1, cancelledBookings: 1 });
    expect(bookingModel.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ _id: confirmed._id }),
      { $set: { 'cancellation.refundStatus': BookingRefundStatus.FAILED } },
    );
  });

  it('does not issue refunds when the cancellation database transaction fails', async () => {
    const failedSession = {
      withTransaction: jest
        .fn()
        .mockRejectedValue(new Error('transaction failed')),
      endSession: jest.fn().mockResolvedValue(undefined),
    };
    connection.startSession.mockResolvedValue(failedSession);
    await expect(service.cancelFlight(FLIGHT_ID, moderator)).rejects.toThrow(
      'transaction failed',
    );
    expect(paymentsService.issueRefund).not.toHaveBeenCalled();
    expect(notificationsService.createForUser).not.toHaveBeenCalled();
  });
  it('rejects non-airline moderators', async () => {
    await expect(
      service.cancelFlight(FLIGHT_ID, { ...moderator, role: Role.USER }),
    ).rejects.toThrow(ForbiddenException);
  });
});
