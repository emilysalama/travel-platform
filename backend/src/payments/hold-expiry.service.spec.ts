// @nestjs/schedule is an ES module that Jest can't load here. The unit test
// doesn't need the real scheduler, so replace @Cron with a no-op decorator.
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_MINUTE: '* * * * *' },
}));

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
    stripe.cancelPaymentIntent.mockRejectedValue(new Error('No such payment_intent'));
    stripe.retrievePaymentIntent.mockRejectedValue(new Error('No such payment_intent'));

    await run();

    expect(payment.status).toBe('requires_payment_method');
    expect(payment.save).not.toHaveBeenCalled();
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