import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User } from '../users/schemas/user.schema';
import { AccountStatus } from '../common/enums';
import { UsersService } from '../users/users.service';
import { publicUserName } from '../users/user-display';
import { Itinerary } from '../itineraries/schemas/itinerary.schema';
import { toItineraryView } from '../itineraries/utils/itinerary-view';
import { PAGE_SIZE } from '../common/constants';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { buildPage, paginate } from '../common/utils/paginate';
import { ImageUploadContext } from '../uploads/uploads.constants';
import { assertCanAttachImages, UploadsService } from '../uploads/uploads.service';
import { CreateBlogCommentDto } from './dto/create-blog-comment.dto';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { QueryBlogPostsDto } from './dto/query-blog-posts.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';
import { BlogComment } from './schemas/blog-comment.schema';
import { BlogPost, BlogPostDocument, BlogPostStatus } from './schemas/blog-post.schema';

@Injectable()
export class BlogService {
  constructor(
    @InjectModel(BlogPost.name) private readonly blogPostModel: Model<BlogPost>,
    @InjectModel(BlogComment.name) private readonly blogCommentModel: Model<BlogComment>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Itinerary.name) private readonly itineraryModel: Model<Itinerary>,
    private readonly uploadsService: UploadsService,
    private readonly usersService: UsersService,
  ) {}

  private async assertOwnedItinerary(authorId: Types.ObjectId, itineraryId: string): Promise<Types.ObjectId> {
    if (!Types.ObjectId.isValid(itineraryId)) {
      throw new BadRequestException('Invalid itineraryId');
    }
    const found = await this.itineraryModel
      .findOne({ _id: new Types.ObjectId(itineraryId), owner: authorId })
      .select('_id')
      .lean();
    if (!found) {
      throw new NotFoundException('Itinerary not found');
    }
    return new Types.ObjectId(itineraryId);
  }

  async createPost(authorId: Types.ObjectId, dto: CreateBlogPostDto): Promise<BlogPostDocument> {
    const title = dto.title.trim();
    const body = dto.body.trim();
    if (!title || !body) throw new BadRequestException('Title and body are required');
    if ((dto.images?.length ?? 0) > 5) throw new BadRequestException('A post can have at most 5 images');
    if (dto.images?.length) {
      this.assertUniqueImages(dto.images);
      assertCanAttachImages(ImageUploadContext.POST, 0, dto.images.length);
      await this.assertStoredImages(dto.images);
    }
    if ((dto.tags?.length ?? 0) > 5 || dto.tags?.some((tag) => tag.length > 30)) {
      throw new BadRequestException('A post can have at most 5 tags, each 30 characters or fewer');
    }

    const itineraryObjectId = dto.itineraryId
      ? await this.assertOwnedItinerary(authorId, dto.itineraryId)
      : undefined;

    return this.blogPostModel.create({
      author: authorId,
      title,
      body,
      status: dto.status ?? BlogPostStatus.DRAFT,
      tags: dto.tags?.map((tag) => tag.trim()) ?? [],
      images: dto.images ?? [],
      ...(itineraryObjectId ? { itineraryId: itineraryObjectId } : {}),
    });
  }

  async listPublishedPosts(query: QueryBlogPostsDto, viewerId?: Types.ObjectId, isAdmin = false) {
    const hiddenAuthorIds = await this.usersService.deactivatedUserIds();
    const filter: Record<string, unknown> = {
      status: BlogPostStatus.PUBLISHED,
      author: { $nin: hiddenAuthorIds },
    };
    if (!isAdmin) {
      filter.$or = viewerId
        ? [{ isHidden: { $ne: true } }, { author: viewerId }]
        : [{ isHidden: { $ne: true } }];
    }
    if (query.tag) {
      const escapedTag = query.tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.tags = { $regex: `^${escapedTag}$`, $options: 'i' };
    }

    if (query.keyword) {
      const escapedKeyword = query.keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const keywordPattern = { $regex: escapedKeyword, $options: 'i' };
      const offset = (query.page - 1) * PAGE_SIZE;
      const [result] = await this.blogPostModel
        .aggregate([
          { $match: filter },
          {
            $lookup: {
              from: this.userModel.collection.name,
              localField: 'author',
              foreignField: '_id',
              as: 'authorProfile',
            },
          },
          { $unwind: { path: '$authorProfile', preserveNullAndEmptyArrays: true } },
          {
            $match: {
              $or: [
                { title: keywordPattern },
                { tags: keywordPattern },
                { 'authorProfile.name': keywordPattern },
              ],
              'authorProfile.status': { $ne: AccountStatus.DEACTIVATED },
            },
          },
          {
            $lookup: {
              from: this.blogCommentModel.collection.name,
              let: { postId: '$_id' },
              pipeline: [
                { $match: { $expr: { $eq: ['$post', '$$postId'] } } },
                { $match: { isHidden: { $ne: true } } },
                { $count: 'count' },
              ],
              as: 'commentStats',
            },
          },
          {
            $addFields: {
              likeCount: { $size: { $ifNull: ['$likes', []] } },
              commentCount: { $ifNull: [{ $arrayElemAt: ['$commentStats.count', 0] }, 0] },
              excerpt: { $substrCP: [{ $ifNull: ['$body', ''] }, 0, 200] },
              author: {
                $cond: [
                  { $ifNull: ['$authorProfile._id', false] },
                  { _id: '$authorProfile._id', name: '$authorProfile.name' },
                  null,
                ],
              },
            },
          },
          {
            $addFields: {
              interactionScore: { $add: ['$likeCount', '$commentCount'] },
            },
          },
          { $sort: { interactionScore: -1, createdAt: -1 } },
          {
            $facet: {
              data: [
                { $skip: offset },
                { $limit: PAGE_SIZE },
                {
                  $project: {
                    title: 1,
                    author: 1,
                    createdAt: 1,
                    excerpt: 1,
                    tags: 1,
                    likeCount: 1,
                    commentCount: 1,
                    interactionScore: 1,
                  },
                },
              ],
              total: [{ $count: 'count' }],
            },
          },
        ])
        .exec();
      const data = result?.data ?? [];
      const total = result?.total?.[0]?.count ?? 0;
      return buildPage(data, total, query.page);
    }

    return paginate(this.blogPostModel, filter, query.page, {
      select: 'title author createdAt tags',
      sort: { createdAt: -1 },
      populate: { path: 'author', select: 'name' },
    });
  }

  async getPublishedPost(id: string, viewerId?: Types.ObjectId, isAdmin = false) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Post not found');

    const hiddenAuthorIds = await this.usersService.deactivatedUserIds();
    const filter: Record<string, unknown> = {
      _id: id,
      status: BlogPostStatus.PUBLISHED,
      author: { $nin: hiddenAuthorIds },
    };
    if (!isAdmin) {
      filter.$or = viewerId
        ? [{ isHidden: { $ne: true } }, { author: viewerId }]
        : [{ isHidden: { $ne: true } }];
    }
    const post = await this.blogPostModel
      .findOne(filter)
      .populate({ path: 'author', select: 'name status' })
      .exec();
    if (!post) throw new NotFoundException('Post not found');

    const commentFilter: Record<string, unknown> = { post: post._id };
    if (!isAdmin) {
      commentFilter.$or = viewerId
        ? [{ isHidden: { $ne: true } }, { author: viewerId }]
        : [{ isHidden: { $ne: true } }];
    }
    const comments = await this.blogCommentModel
      .find(commentFilter)
      .sort({ createdAt: 1 })
      .populate({ path: 'author', select: 'name status' })
      .lean()
      .exec();

    const { likes = [], ...publicPost } = post.toObject();

    let attachedItinerary: {
      id: string;
      title: string;
      countries: string[];
      startDate: Date;
      isPublic: boolean;
    } | null = null;

    if (publicPost.itineraryId) {
      const it = await this.itineraryModel
        .findById(publicPost.itineraryId)
        .select('title countries country startDate isPublic isHidden owner')
        .lean();
      if (it && !it.isHidden) {
        const isOwner = viewerId && String(it.owner) === String(viewerId);
        if (it.isPublic || isOwner || isAdmin) {
          const view = toItineraryView(it);
          attachedItinerary = {
            id: String(it._id),
            title: view.title,
            countries: view.countries,
            startDate: view.startDate,
            isPublic: Boolean(it.isPublic),
          };
        }
      }
    }

    return {
      ...publicPost,
      author: this.publicAuthor(post.author),
      attachedItinerary,
      likeCount: likes.length,
      liked: viewerId ? likes.some((id) => String(id) === String(viewerId)) : false,
      comments: comments.map((comment: any) => ({
        ...comment,
        author: this.publicAuthor(comment.author),
      })),
    };
  }

  async getPublicAuthorPage(
    authorId: string,
    query: PaginationQueryDto,
    viewerId?: Types.ObjectId,
    isAdmin = false,
  ) {
    if (!Types.ObjectId.isValid(authorId)) throw new NotFoundException('Author not found');

    const author = await this.userModel
      .findOne({ _id: authorId, status: { $ne: AccountStatus.DEACTIVATED } })
      .select('name createdAt')
      .lean()
      .exec();
    if (!author) throw new NotFoundException('Author not found');

    const publishedPosts = await paginate(
      this.blogPostModel,
      {
        author: author._id,
        status: BlogPostStatus.PUBLISHED,
        ...(isAdmin || (viewerId && String(viewerId) === String(author._id))
          ? {}
          : { isHidden: { $ne: true } }),
      },
      query.page,
      { select: 'title createdAt tags images', sort: { createdAt: -1 } },
    );
    const deactivatedOwnerIds = await this.usersService.deactivatedUserIds();
    const itineraryPage = await paginate(
      this.itineraryModel,
      {
        owner: { $eq: author._id, $nin: deactivatedOwnerIds },
        isPublic: true,
        isHidden: { $ne: true },
      },
      query.page,
      { select: 'title countries country startDate createdAt', sort: { startDate: 1, createdAt: -1 } },
    );
    // ITN-01: always `countries`, also for itineraries saved with the legacy single `country`
    const publicItineraries = { ...itineraryPage, data: itineraryPage.data.map(toItineraryView) };

    return {
      author: { id: author._id, name: author.name, joinedAt: author.createdAt },
      publishedPosts,
      publicItineraries,
    };
  }

  async reportTargetExists(targetType: 'post' | 'comment', targetId: Types.ObjectId): Promise<boolean> {
    const hiddenAuthorIds = await this.usersService.deactivatedUserIds();
    if (targetType === 'post') {
      return !!(await this.blogPostModel.exists({
        _id: targetId,
        status: BlogPostStatus.PUBLISHED,
        isHidden: { $ne: true },
        author: { $nin: hiddenAuthorIds },
      }).exec());
    }

    const comment = await this.blogCommentModel
      .findOne({ _id: targetId, isHidden: { $ne: true } })
      .select('post')
      .lean()
      .exec();
    if (!comment) return false;
    return !!(await this.blogPostModel.exists({
      _id: comment.post,
      status: BlogPostStatus.PUBLISHED,
      isHidden: { $ne: true },
      author: { $nin: hiddenAuthorIds },
    }).exec());
  }

  async createComment(authorId: Types.ObjectId, postId: string, dto: CreateBlogCommentDto) {
    if (!Types.ObjectId.isValid(postId)) throw new NotFoundException('Published post not found');

    const hiddenAuthorIds = await this.usersService.deactivatedUserIds();
    const post = await this.blogPostModel
      .findOne({
        _id: postId,
        status: BlogPostStatus.PUBLISHED,
        isHidden: { $ne: true },
        author: { $nin: hiddenAuthorIds },
      })
      .select('_id')
      .exec();
    if (!post) throw new NotFoundException('Published post not found');

    const comment = await this.blogCommentModel.create({
      post: post._id,
      author: authorId,
      body: dto.body.trim(),
    });
    await comment.populate({ path: 'author', select: 'name status' });
    return { ...comment.toObject(), author: this.publicAuthor(comment.author) };
  }

  async likePost(userId: Types.ObjectId, postId: string) {
    if (!Types.ObjectId.isValid(postId)) throw new NotFoundException('Published post not found');

    const hiddenAuthorIds = await this.usersService.deactivatedUserIds();
    const post = await this.blogPostModel
      .findOneAndUpdate(
        {
          _id: postId,
          status: BlogPostStatus.PUBLISHED,
          isHidden: { $ne: true },
          author: { $nin: hiddenAuthorIds },
        },
        { $addToSet: { likes: userId } },
        { new: true, projection: { likes: 1 } },
      )
      .lean()
      .exec();
    if (!post) throw new NotFoundException('Published post not found');

    return { liked: true, likeCount: post.likes?.length ?? 0 };
  }

  async unlikePost(userId: Types.ObjectId, postId: string) {
    if (!Types.ObjectId.isValid(postId)) throw new NotFoundException('Published post not found');

    const hiddenAuthorIds = await this.usersService.deactivatedUserIds();
    const post = await this.blogPostModel
      .findOneAndUpdate(
        {
          _id: postId,
          status: BlogPostStatus.PUBLISHED,
          isHidden: { $ne: true },
          author: { $nin: hiddenAuthorIds },
        },
        { $pull: { likes: userId } },
        { new: true, projection: { likes: 1 } },
      )
      .lean()
      .exec();
    if (!post) throw new NotFoundException('Published post not found');

    return { liked: false, likeCount: post.likes?.length ?? 0 };
  }

  async updateOwnComment(authorId: Types.ObjectId, commentId: string, dto: CreateBlogCommentDto) {
    if (!Types.ObjectId.isValid(commentId)) throw new NotFoundException('Comment not found');

    const comment = await this.blogCommentModel
      .findOneAndUpdate(
        { _id: commentId, author: authorId },
        { $set: { body: dto.body.trim() } },
        { new: true, runValidators: true },
      )
      .populate({ path: 'author', select: 'name status' })
      .exec();
    if (!comment) throw new NotFoundException('Comment not found');
    return { ...comment.toObject(), author: this.publicAuthor(comment.author) };
  }

  async deleteOwnComment(authorId: Types.ObjectId, commentId: string): Promise<{ deleted: true }> {
    if (!Types.ObjectId.isValid(commentId)) throw new NotFoundException('Comment not found');

    const comment = await this.blogCommentModel.findOneAndDelete({ _id: commentId, author: authorId }).exec();
    if (!comment) throw new NotFoundException('Comment not found');
    return { deleted: true };
  }

  async getOwnPost(authorId: Types.ObjectId, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Post not found');

    const post = await this.blogPostModel
      .findOne({ _id: id, author: authorId })
      .select('title body status tags images')
      .lean()
      .exec();
    if (!post) throw new NotFoundException('Post not found');
    return post;
  }

  async listOwnPosts(authorId: Types.ObjectId, query: PaginationQueryDto) {
    const page = await paginate(
      this.blogPostModel,
      { author: authorId },
      query.page,
      { select: 'title status createdAt likes isHidden hiddenAt', sort: { createdAt: -1 } },
    );

    if (page.data.length === 0) return page;

    const postIds = page.data.map((post: any) => post._id);
    const commentCounts = await this.blogCommentModel
      .aggregate<{ _id: Types.ObjectId; count: number }>([
        { $match: { post: { $in: postIds } } },
        { $group: { _id: '$post', count: { $sum: 1 } } },
      ])
      .exec();
    const commentsByPost = new Map(commentCounts.map((row) => [String(row._id), row.count]));

    return {
      ...page,
      data: page.data.map((post: any) => {
        const { likes = [], ...postSummary } = post;
        return {
          ...postSummary,
          likeCount: likes.length,
          commentCount: commentsByPost.get(String(post._id)) ?? 0,
        };
      }),
    };
  }

  async updateOwnPost(
    authorId: Types.ObjectId,
    id: string,
    dto: UpdateBlogPostDto,
  ): Promise<BlogPostDocument> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Post not found');

    let removedImages: string[] = [];
    if (dto.images !== undefined) {
      const existingPost = await this.blogPostModel
        .findOne({ _id: id, author: authorId })
        .select('images')
        .exec();
      if (!existingPost) throw new NotFoundException('Post not found');

      const existingImages = existingPost.images ?? [];
      const nextImages = dto.images;
      if (nextImages.length > 5) throw new BadRequestException('A post can have at most 5 images');
      this.assertUniqueImages(nextImages);

      const nextImageSet = new Set(nextImages);
      removedImages = existingImages.filter((image) => !nextImageSet.has(image));
      const retainedCount = existingImages.filter((image) => nextImageSet.has(image)).length;
      const newImages = nextImages.filter((image) => !existingImages.includes(image));
      if (newImages.length) {
        assertCanAttachImages(ImageUploadContext.POST, retainedCount, newImages.length);
      }
      await this.assertStoredImages(nextImages);
    }

    const update: Record<string, unknown> = {};
    if (dto.title !== undefined) {
      const title = dto.title.trim();
      if (!title) throw new BadRequestException('Title cannot be empty');
      update.title = title;
    }
    if (dto.body !== undefined) {
      const body = dto.body.trim();
      if (!body) throw new BadRequestException('Body cannot be empty');
      update.body = body;
    }
    if (dto.status !== undefined) update.status = dto.status;
    if (dto.tags !== undefined) {
      const tags = dto.tags.map((tag) => tag.trim());
      if (tags.length > 5 || tags.some((tag) => !tag || tag.length > 30)) {
        throw new BadRequestException('A post can have at most 5 non-empty tags, each 30 characters or fewer');
      }
      update.tags = tags;
    }
    if (dto.images !== undefined) {
      update.images = dto.images;
    }
    if (dto.itineraryId !== undefined) {
      update.itineraryId = dto.itineraryId
        ? await this.assertOwnedItinerary(authorId, dto.itineraryId)
        : null;
    }
    if (Object.keys(update).length === 0) throw new BadRequestException('At least one field must be provided');

    const post = await this.blogPostModel
      .findOneAndUpdate(
        { _id: id, author: authorId },
        { $set: update },
        { new: true, runValidators: true },
      )
      .exec();
    if (!post) throw new NotFoundException('Post not found');
    if (removedImages.length) await this.removeUnreferencedImages(removedImages);
    return post;
  }

  async deleteOwnPost(authorId: Types.ObjectId, id: string): Promise<{ deleted: true }> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Post not found');

    const post = await this.blogPostModel.findOneAndDelete({ _id: id, author: authorId }).exec();
    if (!post) throw new NotFoundException('Post not found');
    await this.blogCommentModel.deleteMany({ post: post._id }).exec();
    await this.removeUnreferencedImages(post.images ?? []);
    return { deleted: true };
  }

  async moderatePost(id: string, adminId: Types.ObjectId, action: 'hide' | 'delete') {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Post not found');
    if (action === 'hide') {
      const post = await this.blogPostModel.findByIdAndUpdate(
        id,
        { $set: { isHidden: true, hiddenBy: adminId, hiddenAt: new Date() } },
        { new: true },
      ).exec();
      if (!post) throw new NotFoundException('Post not found');
      return post;
    }
    const post = await this.blogPostModel.findByIdAndDelete(id).exec();
    if (!post) throw new NotFoundException('Post not found');
    await this.blogCommentModel.deleteMany({ post: post._id }).exec();
    await this.removeUnreferencedImages(post.images ?? []);
    return { deleted: true as const };
  }

  async moderateComment(id: string, adminId: Types.ObjectId, action: 'hide' | 'delete') {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Comment not found');
    if (action === 'hide') {
      const comment = await this.blogCommentModel.findByIdAndUpdate(
        id,
        { $set: { isHidden: true, hiddenBy: adminId, hiddenAt: new Date() } },
        { new: true },
      ).exec();
      if (!comment) throw new NotFoundException('Comment not found');
      return comment;
    }
    const comment = await this.blogCommentModel.findByIdAndDelete(id).exec();
    if (!comment) throw new NotFoundException('Comment not found');
    return { deleted: true as const };
  }

  private assertUniqueImages(images: string[]): void {
    if (new Set(images).size !== images.length) {
      throw new BadRequestException('A post cannot attach the same image more than once');
    }
  }

  private publicAuthor(author: any): { _id?: Types.ObjectId; name: string } {
    if (!author || !author._id) return { name: publicUserName(null) };
    return { _id: author._id, name: publicUserName(author) };
  }

  private async assertStoredImages(images: string[]): Promise<void> {
    for (const imageUrl of images) {
      await this.uploadsService.getImage(this.getImageFilename(imageUrl));
    }
  }

  private getImageFilename(imageUrl: string): string {
    const prefix = '/api/uploads/images/';
    if (!imageUrl.startsWith(prefix)) throw new BadRequestException('Images must come from the upload service');
    return imageUrl.slice(prefix.length);
  }

  private async removeUnreferencedImages(imageUrls: string[]): Promise<void> {
    for (const imageUrl of new Set(imageUrls)) {
      const stillAttached = await this.blogPostModel.exists({ images: imageUrl }).exec();
      if (!stillAttached) {
        await this.uploadsService.removeImage(this.getImageFilename(imageUrl));
      }
    }
  }
}
