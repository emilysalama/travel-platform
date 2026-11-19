import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsString,
  Matches,
} from 'class-validator';

const UPLOAD_IMAGE_URL_REGEX =
  /^\/api\/uploads\/images\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png)$/i;

export class AttachActivityImagesDto {
  @ApiProperty({
    type: [String],
    example: ['/api/uploads/images/123e4567-e89b-42d3-a456-426614174000.jpg'],
    description: 'Image URLs returned by POST /api/uploads/images',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(UPLOAD_IMAGE_URL_REGEX, {
    each: true,
    message: 'Each image URL must be returned by the uploads endpoint',
  })
  imageUrls!: string[];
}