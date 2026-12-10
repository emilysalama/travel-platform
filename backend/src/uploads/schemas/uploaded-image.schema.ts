import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UploadedImageDocument = HydratedDocument<UploadedImage>;

/**
 * GEN-08: uploaded images live in the shared database so every laptop / backend
 * that uses the same MongoDB serves the same images (each is at most 5 MB).
 */
@Schema({ timestamps: true, collection: 'uploadedimages' })
export class UploadedImage {
  @Prop({ required: true, unique: true, trim: true })
  filename: string;

  @Prop({ type: String, required: true, enum: ['image/jpeg', 'image/png'] })
  mimeType: 'image/jpeg' | 'image/png';

  @Prop({ required: true, min: 0 })
  size: number;

  @Prop({ trim: true })
  context?: string;

  @Prop({ type: Buffer, required: true })
  data: Buffer;
}

export const UploadedImageSchema = SchemaFactory.createForClass(UploadedImage);
