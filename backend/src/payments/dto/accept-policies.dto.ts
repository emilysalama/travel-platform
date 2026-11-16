import { ApiProperty } from '@nestjs/swagger';
import { Equals, IsBoolean } from 'class-validator';

export class AcceptPoliciesDto {
  @ApiProperty({
    example: true,
    description: 'Must be true to accept the provider policies before payment',
  })
  @IsBoolean()
  @Equals(true, {
    message: 'Provider policies must be accepted before payment',
  })
  accepted: boolean;
}
