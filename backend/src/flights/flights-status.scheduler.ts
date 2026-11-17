import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { FlightsService } from './flights.service';

@Injectable()
export class FlightsStatusScheduler {
  constructor(private readonly flightsService: FlightsService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async markDepartedFlights(): Promise<number> {
    return this.flightsService.markFlightsDeparted();
  }
}
