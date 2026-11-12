import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { paginate } from '../common/utils/paginate';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { QueryBlogPostsDto } from './dto/query-blog-posts.dto';
import { BlogComment } from './schemas/blog-comment.schema';
import { BlogPost, BlogPostDocument, BlogPostStatus } from './schemas/blog-post.schema';

@Injectable()
export class BlogService {
  constructor(
    @InjectModel(BlogPost.name) private readonly blogPostModel: Model<BlogPost>,
    @InjectModel(BlogComment.name) private readonly blogCommentModel: Model<BlogComment>,
  ) {}

  async createPost(authorId: Types.ObjectId, dto: CreateBlogPostDto): Promise<BlogPostDocument> {
    const title = dto.title.trim();
    const body = dto.body.trim();
    if (!title || !body) throw new BadRequestException('Title and body are required');
    if ((dto.images?.length ?? 0) > 5) throw new BadRequestException('A post can have at most 5 images');
    if ((dto.tags?.length ?? 0) > 5 || dto.tags?.some((tag) => tag.length > 30)) {
      throw new BadRequestException('A post can have at most 5 tags, each 30 characters or fewer');
    }

    return this.blogPostModel.create({
      author: authorId,
      title,
      body,
      status: dto.status ?? BlogPostStatus.DRAFT,
      tags: dto.tags?.map((tag) => tag.trim()) ?? [],
      images: dto.images ?? [],
    });
  }

  async listPublishedPosts(query: QueryBlogPostsDto) {
    const filter: Record<string, unknown> = { status: BlogPostStatus.PUBLISHED };
    if (query.tag) {
      const escapedTag = query.tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.tags = { $regex: `^${escapedTag}$`, $options: 'i' };
    }

    return paginate(this.blogPostModel, filter, query.page, {
      select: 'title author createdAt tags',
      sort: { createdAt: -1 },
      populate: { path: 'author', select: 'name' },
    });
  }

  async getPublishedPost(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Post not found');

    const post = await this.blogPostModel
      .findOne({ _id: id, status: BlogPostStatus.PUBLISHED })
      .populate({ path: 'author', select: 'name' })
      .exec();
    if (!post) throw new NotFoundException('Post not found');

    const comments = await this.blogCommentModel
      .find({ post: post._id })
      .sort({ createdAt: 1 })
      .populate({ path: 'author', select: 'name' })
      .lean()
      .exec();

    const { likes = [], ...publicPost } = post.toObject();
    return { ...publicPost, likeCount: likes.length, comments };
  }
}