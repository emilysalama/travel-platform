import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { ImageUploadContext } from '../uploads.constants';

export class UploadImagesDto {
  @ApiProperty({ enum: ImageUploadContext, example: ImageUploadContext.POST })
  @IsEnum(ImageUploadContext)
  context: ImageUploadContext;
}