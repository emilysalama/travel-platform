import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { Report, ReportSchema } from './schemas/report.schema';
import { BlogModule } from '../blog/blog.module';
import { AuditModule } from '../audit/audit.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { ItinerariesModule } from '../itineraries/itineraries.module';
import { UsersModule } from '../users/users.module';
import { BlogComment, BlogCommentSchema } from '../blog/schemas/blog-comment.schema';

@Module({
  imports: [
    BlogModule,
    AuditModule,
    ReviewsModule,
    ItinerariesModule,
    UsersModule,
    MongooseModule.forFeature([
      { name: Report.name, schema: ReportSchema },
      { name: BlogComment.name, schema: BlogCommentSchema },
    ]),
  ],
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
