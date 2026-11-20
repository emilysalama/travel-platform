import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const normalizeCode = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class UpdateAirlineDto {
  @ApiPropertyOptional({ example: 'Cairo Air' })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ApiPropertyOptional({ example: 'CA' })
  @Transform(normalizeCode)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  code?: string;
}
