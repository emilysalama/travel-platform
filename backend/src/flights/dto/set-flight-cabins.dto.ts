import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsPositive,
  Min,
  ValidateNested,
} from 'class-validator';
import { CabinClass } from '../enums/cabin-class.enum';

export class CabinInventoryInputDto {
  @ApiProperty({ enum: CabinClass, example: CabinClass.ECONOMY })
  @IsEnum(CabinClass)
  cabinClass: CabinClass;

  @ApiProperty({ example: 250, minimum: 0, exclusiveMinimum: true })
  @IsNumber()
  @IsPositive()
  price: number;

  @ApiProperty({ example: 150, minimum: 1 })
  @IsInt()
  @Min(1)
  totalSeats: number;

  @ApiProperty({ example: 1, minimum: 0 })
  @IsInt()
  @Min(0)
  freeBaggageCount: number;

  @ApiProperty({
    example: 23,
    minimum: 0,
    description: 'Maximum weight in kilograms for each free bag.',
  })
  @IsNumber()
  @Min(0)
  baggageMaxWeightKg: number;
}

export class SetFlightCabinsDto {
  @ApiProperty({ type: [CabinInventoryInputDto] })
  @IsArray()
  @ArrayUnique((cabin: CabinInventoryInputDto) => cabin.cabinClass, {
    message: 'A cabin category can appear only once per flight',
  })
  @ValidateNested({ each: true })
  @Type(() => CabinInventoryInputDto)
  cabins: CabinInventoryInputDto[];
}
