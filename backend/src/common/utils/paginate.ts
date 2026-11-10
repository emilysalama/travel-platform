import { PAGE_SIZE } from '../constants';

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export function buildPage<T>(data: T[], total: number, page = 1): Paginated<T> {
  return {
    data,
    meta: { page, limit: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
  };
}

// For simple Mongoose queries. For aggregations, run your own pipeline and call buildPage().
export async function paginate(
  model: any,
  filter: Record<string, any>,
  page = 1,
  options: { sort?: any; select?: any; populate?: any } = {},
): Promise<Paginated<any>> {
  let query = model.find(filter);
  if (options.select) query = query.select(options.select);
  if (options.sort) query = query.sort(options.sort);
  if (options.populate) query = query.populate(options.populate);
  const [data, total] = await Promise.all([
    query
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean()
      .exec(),
    model.countDocuments(filter).exec(),
  ]);
  return buildPage(data, total, page);
}
