import { Body, Controller, Get, Param, Post, Query, Req, UnauthorizedException } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Request } from 'express';
import { Types } from 'mongoose';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { QueryBlogPostsDto } from './dto/query-blog-posts.dto';
import { BlogService } from './blog.service';

interface AuthenticatedRequest extends Request {
  user?: { _id?: Types.ObjectId | string };
}

@ApiTags('blog')
@Controller('blog')
export class BlogController {
  constructor(private readonly blogService: BlogService) {}

  @Get('posts')
  @ApiOperation({ summary: 'Browse published blog posts (BLG-02)' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; fixed page size is 10' })
  @ApiQuery({ name: 'tag', required: false, type: String, description: 'Filter by tag' })
  @ApiOkResponse({ description: 'Published posts and pagination metadata' })
  @ApiBadRequestResponse({ description: 'Invalid page number or tag filter' })
  async listPublishedPosts(@Query() query: QueryBlogPostsDto) {
    return this.blogService.listPublishedPosts(query);
  }

  @Get('posts/:id')
  @ApiOperation({ summary: 'View a published blog post (BLG-02)' })
  @ApiParam({ name: 'id', description: 'Post ObjectId' })
  @ApiOkResponse({ description: 'Post, like count, and chronological comments' })
  @ApiNotFoundResponse({ description: 'Published post not found' })
  async getPublishedPost(@Param('id') id: string) {
    return this.blogService.getPublishedPost(id);
  }

  @Post('posts')
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Create a blog post (BLG-01)',
    description: 'Creates a Draft by default or publishes immediately when status is Published.',
  })
  @ApiBody({ type: CreateBlogPostDto })
  @ApiCreatedResponse({ description: 'The created post' })
  @ApiBadRequestResponse({ description: 'Invalid post fields' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async createPost(@Req() request: AuthenticatedRequest, @Body() body: CreateBlogPostDto) {
    const authorId = request.user?._id;
    if (!authorId || !Types.ObjectId.isValid(authorId)) {
      throw new UnauthorizedException('Authentication is required to create a post');
    }
    return this.blogService.createPost(new Types.ObjectId(authorId), body);
  }
}