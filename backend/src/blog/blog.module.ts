import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BlogController } from './blog.controller';
import { BlogService } from './blog.service';
import { BlogComment, BlogCommentSchema } from './schemas/blog-comment.schema';
import { BlogPost, BlogPostSchema } from './schemas/blog-post.schema';
import { UsersModule } from '../users/users.module';
import { UploadsModule } from '../uploads/uploads.module';
import { ItinerariesModule } from '../itineraries/itineraries.module';

@Module({
  imports: [
    UsersModule,
    UploadsModule,
    ItinerariesModule,
    MongooseModule.forFeature([
      { name: BlogPost.name, schema: BlogPostSchema },
      { name: BlogComment.name, schema: BlogCommentSchema },
    ]),
  ],
  controllers: [BlogController],
  providers: [BlogService],
  exports: [BlogService],
})
export class BlogModule {}
