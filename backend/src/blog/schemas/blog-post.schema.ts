import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type BlogPostDocument = HydratedDocument<BlogPost>;

export enum BlogPostStatus {
  DRAFT = 'Draft',
  PUBLISHED = 'Published',
}

@Schema({ timestamps: true })
export class BlogPost {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  author: Types.ObjectId;

  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true, trim: true })
  body: string;

  @Prop({ type: String, enum: BlogPostStatus, default: BlogPostStatus.DRAFT, required: true, index: true })
  status: BlogPostStatus;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ type: [String], default: [] })
  images: string[];

  @Prop({ type: [Types.ObjectId], ref: 'User', default: [] })
  likes: Types.ObjectId[];

  @Prop({ type: Types.ObjectId, ref: 'Itinerary' })
  itineraryId?: Types.ObjectId;

  @Prop({ type: Boolean, default: false, index: true })
  isHidden: boolean;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  hiddenBy?: Types.ObjectId;

  @Prop({ type: Date })
  hiddenAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const BlogPostSchema = SchemaFactory.createForClass(BlogPost);
BlogPostSchema.index({ status: 1, createdAt: -1 });
BlogPostSchema.index({ status: 1, tags: 1, createdAt: -1 });
BlogPostSchema.index({ author: 1, createdAt: -1 });
