import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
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
}
