
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsMongoId,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import { ProviderType } from '../../common/enums';

export class CreateProviderModeratorDto {
  @ApiProperty({
    example: 'Hotel Manager',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiProperty({
    example: 'manager@example.com',
  })
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value.trim().toLowerCase()
      : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({
    enum: ProviderType,
    example: ProviderType.HOTEL,
  })
  @IsEnum(ProviderType)
  providerType!: ProviderType;

  @ApiProperty({
    description: 'ID of the hotel or airline to manage',
  })
  @IsMongoId()
  providerId!: string;
}
