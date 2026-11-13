import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

@Injectable()
export class StripeService {
  private stripeClient: Stripe | null = null;

  constructor(private readonly config: ConfigService) {}

  private getClient(): Stripe {
    if (this.stripeClient) return this.stripeClient;

    const secretKey = this.config.get<string>('STRIPE_SECRET_KEY')?.trim();
    if (!secretKey || secretKey === 'sk_test_placeholder') {
      throw new ServiceUnavailableException(
        'Stripe is not configured. Set STRIPE_SECRET_KEY in backend/.env',
      );
    }

    this.stripeClient = new Stripe(secretKey);
    return this.stripeClient;
  }

  async createPaymentIntent(params: {
    amountMajorUnits: number;
    currency: string;
    metadata: Record<string, string>;
  }): Promise<Stripe.PaymentIntent> {
    const amountInMinorUnits = Math.round(params.amountMajorUnits * 100);
    if (amountInMinorUnits <= 0) {
      throw new BadRequestException('Payment amount must be greater than zero');
    }

    return this.getClient().paymentIntents.create({
      amount: amountInMinorUnits,
      currency: params.currency.toLowerCase(),
      automatic_payment_methods: {
        enabled: true,
        allow_redirects: 'never',
      },
      metadata: params.metadata,
    });
  }

  async retrievePaymentIntent(
    paymentIntentId: string,
  ): Promise<Stripe.PaymentIntent> {
    return this.getClient().paymentIntents.retrieve(paymentIntentId);
  }

  async cancelPaymentIntent(
    paymentIntentId: string,
  ): Promise<Stripe.PaymentIntent> {
    return this.getClient().paymentIntents.cancel(paymentIntentId);
  }

  async createRefund(params: {
    paymentIntentId: string;
    amountMajorUnits: number;
  }): Promise<Stripe.Refund> {
    const amountInMinorUnits = Math.round(params.amountMajorUnits * 100);
    return this.getClient().refunds.create({
      payment_intent: params.paymentIntentId,
      amount: amountInMinorUnits,
    });
  }

  constructWebhookEvent(rawBody: Buffer, signature: string): Stripe.Event {
    const webhookSecret = this.config
      .get<string>('STRIPE_WEBHOOK_SECRET')
      ?.trim();
    if (!webhookSecret || webhookSecret === 'whsec_placeholder') {
      throw new ServiceUnavailableException(
        'Stripe webhook secret is not configured',
      );
    }

    try {
      return this.getClient().webhooks.constructEvent(
        rawBody,
        signature,
        webhookSecret,
      );
    } catch {
      throw new BadRequestException('Invalid Stripe webhook signature');
    }
  }
}
