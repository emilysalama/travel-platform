import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { BUDGET_DESCRIPTION_MAX, BudgetCategory, MAX_AMOUNT } from '../itinerary.constants';

export class CreateBudgetEntryDto {
  @ApiProperty({ enum: BudgetCategory, example: BudgetCategory.FOOD })
  @IsEnum(BudgetCategory)
  category!: BudgetCategory;

  @ApiPropertyOptional({ example: 'Dinner near the Colosseum' })
  @IsOptional() @IsString() @MaxLength(BUDGET_DESCRIPTION_MAX)
  description?: string;

  @ApiProperty({ example: 25.5, description: 'Up to 2 decimals' })
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT)
  amount!: number;

  @ApiProperty({ example: 'EUR', description: '3-letter currency code' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString() @Length(3, 3)
  currency!: string;
}