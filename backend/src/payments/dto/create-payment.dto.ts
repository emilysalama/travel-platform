import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsMongoId } from 'class-validator';
import { PaymentBookingType } from '../enums/payment.enums';

export class CreatePaymentDto {
  @ApiProperty({ enum: PaymentBookingType, example: PaymentBookingType.FLIGHT })
  @IsEnum(PaymentBookingType)
  bookingType: PaymentBookingType;

  @ApiProperty({ example: '6734a9f0c2e4b12345678901' })
  @IsMongoId()
  bookingId: string;
}
