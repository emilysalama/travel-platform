import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiConsumes,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ACCESS_COOKIE } from '../common/constants';
import { Role } from '../common/enums';
import { CurrentUser, Public, Roles } from '../auth/decorators';
import type { AuthUser } from '../auth/auth-user.interface';
import { CreateAirlineDto } from './dto/create-airline.dto';
import { UpdateAirlineDto } from './dto/update-airline.dto';
import { AirlinesService } from './airlines.service';
import { PublicAirlineResponseDto } from './dto/public-airline-response.dto';
import { MAX_IMAGE_SIZE_BYTES } from '../uploads/uploads.constants';
import { SetAirlineBaggagePolicyDto } from './dto/set-airline-baggage-policy.dto';
import { SetAirlineCancellationPolicyDto } from './dto/set-airline-cancellation-policy.dto';

@ApiTags('Airlines')
@Controller('airlines')
export class AirlinesController {
  constructor(private readonly airlinesService: AirlinesService) {}

  @Post()
  @Roles(Role.ADMIN)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'Create an airline profile (FLT-01)' })
  @ApiCreatedResponse({ description: 'Airline profile created' })
  @ApiBadRequestResponse({ description: 'Invalid airline profile fields' })
  @ApiConflictResponse({ description: 'Airline code is already in use' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Only an admin can create an airline' })
  create(@Body() dto: CreateAirlineDto) {
    return this.airlinesService.create(dto);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get public airline profile details (FLT-01)' })
  @ApiParam({ name: 'id', description: 'Airline ObjectId' })
  @ApiOkResponse({
    description: 'Public airline profile',
    type: PublicAirlineResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid airline ID' })
  @ApiNotFoundResponse({ description: 'Airline not found' })
  getPublicById(@Param('id') id: string) {
    return this.airlinesService.getPublicById(id);
  }

  @Patch('me')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'Edit the signed-in moderator’s airline profile (FLT-01)',
  })
  @ApiOkResponse({ description: 'Airline profile updated' })
  @ApiBadRequestResponse({
    description: 'No fields supplied or invalid fields',
  })
  @ApiConflictResponse({ description: 'Airline code is already in use' })
  @ApiNotFoundResponse({ description: 'Assigned airline not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only an airline moderator can edit a profile',
  })
  updateMyAirline(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAirlineDto,
  ) {
    return this.airlinesService.updateMyAirline(user, dto);
  }

  @Patch('me/logo')
  @Roles(Role.AIRLINE_MODERATOR)
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_SIZE_BYTES } }),
  )
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'Upload a logo for the moderator’s airline (FLT-01)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: { image: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOkResponse({ description: 'Airline logo updated' })
  @ApiBadRequestResponse({
    description: 'Missing, invalid, or oversized image',
  })
  @ApiNotFoundResponse({ description: 'Assigned airline not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only the assigned airline moderator may upload this logo',
  })
  async uploadMyAirlineLogo(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file) throw new BadRequestException('An image is required');
    return this.airlinesService.uploadMyAirlineLogo(user, file);
  }

  @Put(':id/baggage-policy')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'Set the airline extra-baggage policy (FLT-08)',
    description:
      'Price per extra bag (> 0) and maximum extra bags per passenger (>= 0). Each extra bag has the cabin free-baggage weight limit. Applied to all future Scheduled flights of the airline and to flights created later.',
  })
  @ApiParam({ name: 'id', description: 'Airline ObjectId' })
  @ApiBody({ type: SetAirlineBaggagePolicyDto })
  @ApiOkResponse({ description: 'Airline with its policies', type: PublicAirlineResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid airline ID or baggage policy' })
  @ApiNotFoundResponse({ description: 'Airline not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Only this airline’s moderator may set its policies' })
  setBaggagePolicy(
    @Param('id') id: string,
    @Body() dto: SetAirlineBaggagePolicyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.airlinesService.setBaggagePolicy(id, dto, user);
  }

  @Put(':id/cancellation-policy')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'Set the airline cancellation tiers (FLT-09)',
    description:
      'Each tier has a unique whole-number days-before-departure threshold and a refund percentage (0-100). A cancellation uses the tier with the highest threshold not above the days remaining; no tier means 0%. Applied to all future Scheduled flights of the airline and to flights created later.',
  })
  @ApiParam({ name: 'id', description: 'Airline ObjectId' })
  @ApiBody({ type: SetAirlineCancellationPolicyDto })
  @ApiOkResponse({ description: 'Airline with its policies', type: PublicAirlineResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid airline ID or duplicate/invalid tiers' })
  @ApiNotFoundResponse({ description: 'Airline not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Only this airline’s moderator may set its policies' })
  setCancellationPolicy(
    @Param('id') id: string,
    @Body() dto: SetAirlineCancellationPolicyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.airlinesService.setCancellationPolicy(id, dto, user);
  }
}
