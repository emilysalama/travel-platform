import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_REGEX } from '../../common/constants';

export class ResetPasswordDto {
  @ApiPropertyOptional({
    example: 'Temp1234Pass',
    description:
      'Temporary password chosen by the admin (same rules as any password). If omitted, one is generated and returned once.',
  })
  @IsOptional()
  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  // bcrypt only uses the first 72 bytes
  @MaxLength(72)
  temporaryPassword?: string;
}
