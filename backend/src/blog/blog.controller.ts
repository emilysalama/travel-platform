import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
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
import { Types } from 'mongoose';
import { Role } from '../common/enums';
import { Public } from '../auth/decorators';
import type { AuthenticatedRequest } from '../auth/auth-user.interface';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { CreateBlogCommentDto } from './dto/create-blog-comment.dto';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { QueryBlogPostsDto } from './dto/query-blog-posts.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';
import { BlogService } from './blog.service';

@ApiTags('blog')
@Controller('blog')
export class BlogController {
  constructor(private readonly blogService: BlogService) {}

  @Get('posts')
  @Public()
  @ApiOperation({ summary: 'Browse published blog posts (BLG-02)' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; fixed page size is 10' })
  @ApiQuery({ name: 'tag', required: false, type: String, description: 'Filter by tag' })
  @ApiQuery({ name: 'keyword', required: false, type: String, description: 'Search title, tags, or author name' })
  @ApiOkResponse({ description: 'Published posts, excerpts for keyword results, and pagination metadata' })
  @ApiBadRequestResponse({ description: 'Invalid page number or tag filter' })
  async listPublishedPosts(@Req() request: AuthenticatedRequest, @Query() query: QueryBlogPostsDto) {
    return this.blogService.listPublishedPosts(query, this.getOptionalViewerId(request), request.user?.role === Role.ADMIN);
  }

  @Get('authors/:id')
  @Public()
  @ApiOperation({ summary: 'View an author profile and published posts (BLG-12)' })
  @ApiParam({ name: 'id', description: 'Author User ObjectId' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Published-post page number; page size is 10' })
  @ApiOkResponse({ description: 'Public author name, join date, published posts, and public itineraries' })
  @ApiNotFoundResponse({ description: 'Author not found' })
  async getPublicAuthorPage(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Query() query: PaginationQueryDto) {
    return this.blogService.getPublicAuthorPage(
      id,
      query,
      this.getOptionalViewerId(request),
      request.user?.role === Role.ADMIN,
    );
  }

  @Get('posts/:id')
  @Public()
  @ApiOperation({ summary: 'View a published blog post (BLG-02)' })
  @ApiParam({ name: 'id', description: 'Post ObjectId' })
  @ApiOkResponse({ description: 'Post, like count, viewer like state, and chronological comments' })
  @ApiNotFoundResponse({ description: 'Published post not found' })
  async getPublishedPost(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.blogService.getPublishedPost(id, this.getOptionalViewerId(request), request.user?.role === Role.ADMIN);
  }

  @Post('posts/:id/comments')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Comment on a published blog post (BLG-05)' })
  @ApiParam({ name: 'id', description: 'Published post ObjectId' })
  @ApiBody({ type: CreateBlogCommentDto })
  @ApiCreatedResponse({ description: 'The created comment, with its author' })
  @ApiBadRequestResponse({ description: 'Comment must contain 1 to 500 non-whitespace characters' })
  @ApiNotFoundResponse({ description: 'Published post not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async createComment(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: CreateBlogCommentDto,
  ) {
    return this.blogService.createComment(this.getAuthorId(request), id, body);
  }

  @Post('posts/:id/like')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Like a published blog post (BLG-06)' })
  @ApiParam({ name: 'id', description: 'Published post ObjectId' })
  @ApiOkResponse({ description: 'Like state and updated like count' })
  @ApiNotFoundResponse({ description: 'Published post not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async likePost(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.blogService.likePost(this.getAuthorId(request), id);
  }

  @Delete('posts/:id/like')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Unlike a published blog post (BLG-06)' })
  @ApiParam({ name: 'id', description: 'Published post ObjectId' })
  @ApiOkResponse({ description: 'Like state and updated like count' })
  @ApiNotFoundResponse({ description: 'Published post not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async unlikePost(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.blogService.unlikePost(this.getAuthorId(request), id);
  }

  @Patch('comments/:id')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Edit my blog comment (BLG-07)' })
  @ApiParam({ name: 'id', description: 'Comment ObjectId' })
  @ApiBody({ type: CreateBlogCommentDto })
  @ApiOkResponse({ description: 'Updated comment, including its author' })
  @ApiBadRequestResponse({ description: 'Comment must contain 1 to 500 non-whitespace characters' })
  @ApiNotFoundResponse({ description: 'Comment not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async updateOwnComment(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: CreateBlogCommentDto,
  ) {
    return this.blogService.updateOwnComment(this.getAuthorId(request), id, body);
  }

  @Delete('comments/:id')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Delete my blog comment (BLG-07)' })
  @ApiParam({ name: 'id', description: 'Comment ObjectId' })
  @ApiOkResponse({ description: 'Comment deleted' })
  @ApiNotFoundResponse({ description: 'Comment not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async deleteOwnComment(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.blogService.deleteOwnComment(this.getAuthorId(request), id);
  }

  @Get('my-posts')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'List my blog posts, including drafts (BLG-03)' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; fixed page size is 10' })
  @ApiOkResponse({ description: 'Own posts with status, date, like count, and comment count' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async listOwnPosts(@Req() request: AuthenticatedRequest, @Query() query: PaginationQueryDto) {
    return this.blogService.listOwnPosts(this.getAuthorId(request), query);
  }

  @Get('my-posts/:id')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Load my blog post for editing (BLG-04)' })
  @ApiParam({ name: 'id', description: 'Post ObjectId' })
  @ApiOkResponse({ description: 'Own post with its body, status, tags and images' })
  @ApiNotFoundResponse({ description: 'Post not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async getOwnPost(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.blogService.getOwnPost(this.getAuthorId(request), id);
  }

  @Patch('posts/:id')
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Edit my blog post and its images (BLG-04, BLG-10)',
    description:
      'Upload images first with POST /api/uploads/images using context=post. Supply the full images array to attach or remove images; removed files are deleted when no other blog post uses them.',
  })
  @ApiParam({ name: 'id', description: 'Post ObjectId' })
  @ApiBody({ type: UpdateBlogPostDto })
  @ApiOkResponse({ description: 'Updated post' })
  @ApiBadRequestResponse({ description: 'Invalid update fields' })
  @ApiNotFoundResponse({ description: 'Post not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async updateOwnPost(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateBlogPostDto,
  ) {
    return this.blogService.updateOwnPost(this.getAuthorId(request), id, body);
  }

  @Delete('posts/:id')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Delete my blog post (BLG-04)' })
  @ApiParam({ name: 'id', description: 'Post ObjectId' })
  @ApiOkResponse({ description: 'Post deleted; its comments are removed' })
  @ApiNotFoundResponse({ description: 'Post not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async deleteOwnPost(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.blogService.deleteOwnPost(this.getAuthorId(request), id);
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
    return this.blogService.createPost(this.getAuthorId(request), body);
  }

  private getAuthorId(request: AuthenticatedRequest): Types.ObjectId {
    const authorId = request.user?.id;
    if (!authorId || !Types.ObjectId.isValid(authorId)) {
      throw new UnauthorizedException('Authentication is required');
    }
    return new Types.ObjectId(authorId);
  }

  private getOptionalViewerId(request: AuthenticatedRequest): Types.ObjectId | undefined {
    const id = request.user?.id;
    return id && Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : undefined;
  }
}
