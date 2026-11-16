import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_REGEX } from '../../common/constants';

export class ChangePasswordDto {
  @ApiProperty({ example: 'OldPassw0rd' })
  @IsString()
  @IsNotEmpty({ message: 'Current password is required' })
  @MaxLength(72)
  currentPassword: string;

  @ApiProperty({ example: 'NewPassw0rd', minLength: 8 })
  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  // bcrypt only uses the first 72 bytes
  @MaxLength(72)
  newPassword: string;
}
