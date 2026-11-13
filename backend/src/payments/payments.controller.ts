import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  Post,
  Req,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Public } from '../auth/decorators';
import type { AuthUser } from '../auth/auth-user.interface';
import { ACCESS_COOKIE } from '../common/constants';
import { AcceptPoliciesDto } from './dto/accept-policies.dto';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentBookingType } from './enums/payment.enums';
import { PaymentsService } from './payments.service';

@ApiTags('Payments & Refunds')
@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('bookings/:type/:id/policies')
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'PAY-02: Get provider policies for a booking' })
  @ApiParam({ name: 'type', enum: PaymentBookingType })
  @ApiResponse({ status: 200, description: 'Policies and acceptance status' })
  getPolicies(
    @Param('type', new ParseEnumPipe(PaymentBookingType))
    type: PaymentBookingType,
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.getBookingPolicies(type, id, user);
  }

  @Post('bookings/:type/:id/accept-policies')
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'PAY-02: Accept provider policies with timestamp' })
  @ApiParam({ name: 'type', enum: PaymentBookingType })
  @ApiResponse({ status: 201, description: 'Policy acceptance recorded' })
  acceptPolicies(
    @Param('type', new ParseEnumPipe(PaymentBookingType))
    type: PaymentBookingType,
    @Param('id') id: string,
    @Body() dto: AcceptPoliciesDto,
    @CurrentUser() user: AuthUser,
  ) {
    void dto;
    return this.paymentsService.acceptPolicies(type, id, user);
  }

  @Post('payments')
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'PAY-01: Create a Stripe PaymentIntent for a pending booking',
  })
  @ApiResponse({
    status: 201,
    description: 'Payment record and Stripe clientSecret returned',
  })
  createPayment(@Body() dto: CreatePaymentDto, @CurrentUser() user: AuthUser) {
    return this.paymentsService.createPayment(dto, user);
  }

  @Post('payments/:id/retry')
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'PAY-01: Retry payment for an unpaid booking before hold expires',
  })
  @ApiResponse({ status: 201, description: 'Retry clientSecret returned' })
  retryPayment(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.paymentsService.retryPayment(id, user);
  }

  @Get('payments/:id')
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'PAY-01: Inspect payment status' })
  @ApiResponse({ status: 200, description: 'Payment details' })
  getPayment(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.paymentsService.getPaymentById(id, user);
  }

  @Public()
  @Post('payments/webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'PAY-01: Stripe webhook listener (public)' })
  @ApiHeader({ name: 'stripe-signature', required: true })
  @ApiResponse({ status: 200, description: 'Webhook processed' })
  handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature?: string,
  ) {
    return this.paymentsService.handleWebhook(req.rawBody, signature);
  }

  @Get('refunds/:id')
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'PAY-03: Inspect refund status' })
  @ApiResponse({ status: 200, description: 'Refund details' })
  getRefund(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.paymentsService.getRefundById(id, user);
  }
}
