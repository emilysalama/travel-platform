import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_REGEX } from '../../common/constants';

// ACC-07 (bonus)
export class ResetPasswordDto {
  @ApiProperty({ description: 'The token from the emailed reset link' })
  @IsString()
  @IsNotEmpty({ message: 'Reset token is required' })
  @MaxLength(200)
  token: string;

  @ApiProperty({ example: 'NewPassw0rd', minLength: 8 })
  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  // bcrypt only uses the first 72 bytes
  @MaxLength(72)
  newPassword: string;
}
