import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, MaxLength } from 'class-validator';

// ACC-07 (bonus)
export class ForgotPasswordDto {
  @ApiProperty({ example: 'emily@example.com' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Email is invalid' })
  @MaxLength(254)
  email: string;
}
