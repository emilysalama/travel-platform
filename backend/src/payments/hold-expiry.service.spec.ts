// @nestjs/schedule is an ES module that Jest can't load here. The unit test
// doesn't need the real scheduler, so replace @Cron with a no-op decorator.
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_MINUTE: '* * * * *' },
}));

import { Types } from 'mongoose';
import { BookingStatus } from '../common/enums';
import { HoldExpiryService } from './hold-expiry.service';

describe('HoldExpiryService.cancelOnStripe (PaymentIntent cancel on hold expiry)', () => {
  let stripe: any;
  let service: HoldExpiryService;
  let payment: any;

  beforeEach(() => {
    stripe = {
      cancelPaymentIntent: jest.fn(),
      retrievePaymentIntent: jest.fn(),
    };
    service = new HoldExpiryService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      stripe,
    );
    payment = {
      stripePaymentIntentId: 'pi_test_123',
      status: 'requires_payment_method',
      save: jest.fn(async () => payment),
    };
  });

  const run = () => (service as any).cancelOnStripe(payment);

  it('marks the payment canceled when Stripe cancels the intent', async () => {
    stripe.cancelPaymentIntent.mockResolvedValue({ status: 'canceled' });

    await run();

    expect(stripe.cancelPaymentIntent).toHaveBeenCalledWith('pi_test_123');
    expect(payment.status).toBe('canceled');
    expect(payment.save).toHaveBeenCalled();
  });

  it('leaves the payment open when Stripe cannot cancel it, so the next run retries', async () => {
    stripe.cancelPaymentIntent.mockRejectedValue(new Error('Network error'));
    stripe.retrievePaymentIntent.mockRejectedValue(new Error('Network error'));

    await run();

    expect(payment.status).toBe('requires_payment_method');
    expect(payment.save).not.toHaveBeenCalled();
  });

  it('treats Stripe resource_missing as nothing to cancel and stops retrying', async () => {
    const missingErr = Object.assign(new Error('No such payment_intent'), {
      code: 'resource_missing',
    });
    stripe.cancelPaymentIntent.mockRejectedValue(missingErr);

    await run();

    expect(stripe.retrievePaymentIntent).not.toHaveBeenCalled();
    expect(payment.status).toBe('canceled');
    expect(payment.save).toHaveBeenCalled();
  });

  it('syncs to canceled when the intent was already canceled on Stripe', async () => {
    stripe.cancelPaymentIntent.mockRejectedValue(new Error('already canceled'));
    stripe.retrievePaymentIntent.mockResolvedValue({ status: 'canceled' });

    await run();

    expect(payment.status).toBe('canceled');
    expect(payment.save).toHaveBeenCalled();
  });

  it('records succeeded instead of canceled when the intent was already paid', async () => {
    stripe.cancelPaymentIntent.mockRejectedValue(new Error('unexpected state'));
    stripe.retrievePaymentIntent.mockResolvedValue({ status: 'succeeded' });

    await run();

    expect(payment.status).toBe('succeeded');
    expect(payment.save).toHaveBeenCalled();
  });
});

describe('HoldExpiryService.expireStaleHolds', () => {
  it('expires flight and hotel holds and restores flight seats even when Stripe returns resource_missing', async () => {
    const flightBookingId = new Types.ObjectId();
    const hotelBookingId = new Types.ObjectId();
    const flightId = new Types.ObjectId();

    const paymentDoc = {
      stripePaymentIntentId: 'pi_other_account',
      status: 'requires_payment_method',
      save: jest.fn(async function (this: any) {
        return this;
      }),
    };

    const flightBookingModel = {
      find: jest.fn(() => ({
        select: () => ({
          lean: () => ({
            exec: async () => [{ _id: flightBookingId }],
          }),
        }),
      })),
      findOneAndUpdate: jest.fn().mockResolvedValue({
        _id: flightBookingId,
        segments: [{ flightId, cabinClass: 'Economy', seatCount: 2 }],
      }),
      exists: jest.fn().mockResolvedValue(false),
    };

    const flightModel = {
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };

    const hotelBookingModel = {
      find: jest.fn(() => ({
        select: () => ({
          lean: () => ({
            exec: async () => [{ _id: hotelBookingId }],
          }),
        }),
      })),
      findOneAndUpdate: jest.fn().mockResolvedValue({ _id: hotelBookingId }),
      exists: jest.fn().mockResolvedValue(false),
    };

    const paymentModel = {
      find: jest
        .fn()
        .mockImplementationOnce(() => ({ exec: async () => [paymentDoc] }))
        .mockImplementationOnce(() => ({ exec: async () => [] }))
        .mockImplementationOnce(() => ({
          limit: () => ({ exec: async () => [] }),
        })),
    };

    const stripe = {
      cancelPaymentIntent: jest.fn().mockRejectedValue(
        Object.assign(new Error('No such payment_intent'), {
          code: 'resource_missing',
        }),
      ),
      retrievePaymentIntent: jest.fn(),
    };

    const service = new HoldExpiryService(
      flightBookingModel as any,
      flightModel as any,
      hotelBookingModel as any,
      paymentModel as any,
      stripe as any,
    );

    await service.expireStaleHolds();

    expect(flightBookingModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: flightBookingId, status: BookingStatus.PENDING_PAYMENT },
      { $set: { status: BookingStatus.EXPIRED } },
    );
    expect(flightModel.updateOne).toHaveBeenCalledWith(
      { _id: flightId, 'cabins.cabinClass': 'Economy' },
      { $inc: { 'cabins.$.availableSeats': 2 } },
    );
    expect(hotelBookingModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: hotelBookingId, status: BookingStatus.PENDING_PAYMENT },
      { $set: { status: BookingStatus.EXPIRED } },
    );
    expect(paymentDoc.status).toBe('canceled');
    expect(paymentDoc.save).toHaveBeenCalled();
  });
});