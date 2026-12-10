import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Res,
  StreamableFile,
  UploadedFiles,
  Body,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Public } from '../auth/decorators';
import { UploadImagesDto } from './dto/upload-images.dto';
import { ImageUploadContext, MAX_IMAGE_SIZE_BYTES, MAX_IMAGES_PER_REQUEST } from './uploads.constants';
import { UploadsService } from './uploads.service';

@ApiTags('uploads')
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('images')
  @UseInterceptors(
    FilesInterceptor('images', MAX_IMAGES_PER_REQUEST, {
      limits: { fileSize: MAX_IMAGE_SIZE_BYTES, files: MAX_IMAGES_PER_REQUEST },
    }),
  )
  @ApiOperation({
    summary: 'Upload JPG or PNG images (GEN-08)',
    description:
      'Accepts up to five JPG/PNG images, each up to 5 MB. The airline-logo context accepts one image. ' +
      'The returned URLs can be stored by the owning post, activity, hotel, or airline record.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['context', 'images'],
      properties: {
        context: { type: 'string', enum: Object.values(ImageUploadContext) },
        images: { type: 'array', items: { type: 'string', format: 'binary' } },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Stored images and their public URLs',
    schema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              filename: { type: 'string' },
              url: { type: 'string' },
              mimeType: { type: 'string', enum: ['image/jpeg', 'image/png'] },
              size: { type: 'integer' },
            },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Unsupported image, excessive size, or too many files' })
  async uploadImages(
    @Body() body: UploadImagesDto,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ): Promise<Awaited<ReturnType<UploadsService['saveImages']>>> {
    if (!files?.length) throw new BadRequestException('At least one image is required');
    return this.uploadsService.saveImages(body.context, files);
  }

  @Get('images/:filename')
  @Public()
  @ApiOperation({ summary: 'Retrieve an uploaded image (GEN-08)' })
  @ApiProduces('image/jpeg', 'image/png')
  @ApiOkResponse({ description: 'Image contents', schema: { type: 'string', format: 'binary' } })
  @ApiNotFoundResponse({ description: 'Image not found' })
  async getImage(
    @Param('filename') filename: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const image = await this.uploadsService.readImage(filename);
    response.set({
      'Content-Type': image.mimeType,
      'Content-Disposition': `inline; filename="${filename}"`,
      'X-Content-Type-Options': 'nosniff',
      // Filenames are random UUIDs and never reused, so the content never changes
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    return new StreamableFile(image.data);
  }
}
