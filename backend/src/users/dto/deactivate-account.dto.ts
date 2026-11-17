import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DeactivateAccountDto {
  @ApiProperty({
    example: 'Passw0rdX',
    description: 'Your current password, as confirmation that you want to deactivate the account.',
  })
  @IsString()
  @IsNotEmpty({ message: 'Password is required to confirm' })
  @MaxLength(72)
  password: string;
}
