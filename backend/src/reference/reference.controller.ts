import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators';
import { ReferenceService } from './reference.service';

@Controller('airports')
export class ReferenceController {
  constructor(private readonly referenceService: ReferenceService) {}

  @Public()
  @Get()
  async getAirports() {
    return this.referenceService.getAirports();
  }
}