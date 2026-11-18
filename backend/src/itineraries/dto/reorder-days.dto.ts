import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, ArrayUnique, IsArray, IsMongoId } from 'class-validator';

export class ReorderDaysDto {
  @ApiProperty({
    type: [String],
    description: 'ALL day ids of the itinerary, in the new order (first = Day 1)',
  })
  @IsArray() @ArrayNotEmpty() @ArrayUnique() @IsMongoId({ each: true })
  dayIds!: string[];
}