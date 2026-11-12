import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type BlogCommentDocument = HydratedDocument<BlogComment>;

@Schema({ timestamps: true })
export class BlogComment {
  @Prop({ type: Types.ObjectId, ref: 'BlogPost', required: true, index: true })
  post: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  author: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 500 })
  body: string;

  @Prop({ type: Boolean, default: false, index: true })
  isHidden: boolean;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  hiddenBy?: Types.ObjectId;

  @Prop({ type: Date })
  hiddenAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const BlogCommentSchema = SchemaFactory.createForClass(BlogComment);
BlogCommentSchema.index({ post: 1, createdAt: 1 });
