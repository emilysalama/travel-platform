import { NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Itinerary } from '../itineraries/schemas/itinerary.schema';
import { UploadsService } from '../uploads/uploads.service';
import { User } from '../users/schemas/user.schema';
import { UsersService } from '../users/users.service';
import { BlogService } from './blog.service';
import { BlogComment } from './schemas/blog-comment.schema';
import { BlogPost, BlogPostStatus } from './schemas/blog-post.schema';

describe('BlogService attached itinerary (BLG-13)', () => {
  let service: BlogService;
  const authorId = new Types.ObjectId();
  const itineraryId = new Types.ObjectId();
  const postId = new Types.ObjectId();

  let blogPostModel: any;
  let blogCommentModel: any;
  let userModel: any;
  let itineraryModel: any;
  let usersService: any;

  beforeEach(async () => {
    blogPostModel = {
      create: jest.fn(),
      findOne: jest.fn(),
      findOneAndUpdate: jest.fn(),
    };
    blogCommentModel = { find: jest.fn() };
    userModel = {};
    itineraryModel = {
      findOne: jest.fn(),
      findById: jest.fn(),
    };
    usersService = { deactivatedUserIds: jest.fn().mockResolvedValue([]) };

    const module = await Test.createTestingModule({
      providers: [
        BlogService,
        { provide: getModelToken(BlogPost.name), useValue: blogPostModel },
        { provide: getModelToken(BlogComment.name), useValue: blogCommentModel },
        { provide: getModelToken(User.name), useValue: userModel },
        { provide: getModelToken(Itinerary.name), useValue: itineraryModel },
        { provide: UploadsService, useValue: { deleteFile: jest.fn() } },
        { provide: UsersService, useValue: usersService },
      ],
    }).compile();

    service = module.get(BlogService);
  });

  it('attaches an owned itinerary when creating a blog post', async () => {
    itineraryModel.findOne.mockReturnValue({
      select: () => ({ lean: () => Promise.resolve({ _id: itineraryId }) }),
    });
    blogPostModel.create.mockResolvedValue({
      _id: postId,
      itineraryId,
    });

    await service.createPost(authorId, {
      title: 'My Trip',
      body: 'Great trip details',
      itineraryId: itineraryId.toHexString(),
    });

    expect(blogPostModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        itineraryId,
      }),
    );
  });

  it('rejects attaching an itinerary not owned by the author', async () => {
    itineraryModel.findOne.mockReturnValue({
      select: () => ({ lean: () => Promise.resolve(null) }),
    });

    await expect(
      service.createPost(authorId, {
        title: 'My Trip',
        body: 'Great trip details',
        itineraryId: itineraryId.toHexString(),
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('includes attachedItinerary in getPublishedPost when public', async () => {
    blogPostModel.findOne.mockReturnValue({
      populate: () => ({
        exec: () =>
          Promise.resolve({
            _id: postId,
            author: { _id: authorId, name: 'Ziad', status: 'active' },
            toObject: () => ({
              _id: postId,
              title: 'Trip Story',
              body: 'Story body',
              status: BlogPostStatus.PUBLISHED,
              itineraryId,
              likes: [],
            }),
          }),
      }),
    });
    blogCommentModel.find.mockReturnValue({
      sort: () => ({
        populate: () => ({
          lean: () => ({ exec: () => Promise.resolve([]) }),
        }),
      }),
    });
    itineraryModel.findById.mockReturnValue({
      select: () => ({
        lean: () =>
          Promise.resolve({
            _id: itineraryId,
            title: 'Egypt Week',
            countries: ['Egypt'],
            startDate: new Date('2027-02-01T00:00:00Z'),
            isPublic: true,
            isHidden: false,
            owner: authorId,
          }),
      }),
    });

    const result: any = await service.getPublishedPost(postId.toHexString());
    expect(result.attachedItinerary).toEqual({
      id: itineraryId.toHexString(),
      title: 'Egypt Week',
      countries: ['Egypt'],
      startDate: new Date('2027-02-01T00:00:00Z'),
      isPublic: true,
    });
  });
});
