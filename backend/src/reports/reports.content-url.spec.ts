import { Types } from 'mongoose';
import { ReportsService } from './reports.service';

// GEN-10: every open report links to where the admin can see the content.
describe('ReportsService.listOpen content links', () => {
  const chain = <T>(value: T) => {
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'sort', 'populate', 'skip', 'limit', 'lean']) {
      q[m] = () => q;
    }
    q.exec = () => Promise.resolve(value);
    return q;
  };

  const postId = new Types.ObjectId();
  const commentId = new Types.ObjectId();
  const reviewId = new Types.ObjectId();
  const hotelId = new Types.ObjectId();
  const itineraryId = new Types.ObjectId();
  const missingCommentId = new Types.ObjectId();

  const reports = [
    { _id: 'r1', targetType: 'post', targetId: postId },
    { _id: 'r2', targetType: 'comment', targetId: commentId },
    { _id: 'r3', targetType: 'review', targetId: reviewId },
    { _id: 'r4', targetType: 'itinerary', targetId: itineraryId },
    { _id: 'r5', targetType: 'comment', targetId: missingCommentId },
  ];

  const reportModel = {
    find: jest.fn(() => chain(reports)),
    countDocuments: jest.fn(() => chain(reports.length)),
  };
  const commentModel = {
    find: jest.fn(() => chain([{ _id: commentId, post: postId }])),
  };
  const reviewModel = {
    find: jest.fn(() => chain([{ _id: reviewId, hotelId }])),
  };

  const service = new ReportsService(
    reportModel as never,
    reviewModel as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    commentModel as never,
  );

  it('adds a contentUrl for posts, comments, reviews and itineraries', async () => {
    const { data, meta } = await service.listOpen({ page: 1 } as never);

    expect(meta.total).toBe(5);
    expect(data.map((r) => r.contentUrl)).toEqual([
      `/blog/${String(postId)}`,
      `/blog/${String(postId)}`,
      `/hotels/${String(hotelId)}`,
      `/explore/itineraries/${String(itineraryId)}`,
      null,
    ]);
  });
});
