import { PartialType } from '@nestjs/swagger';
import { CreateRoomAvailabilityDto } from './create-room-availability.dto';

export class UpdateRoomAvailabilityDto extends PartialType(
  CreateRoomAvailabilityDto,
) {}