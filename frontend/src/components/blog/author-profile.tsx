import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/common/empty-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { ItineraryCard } from "@/components/itineraries/itinerary-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError } from "@/lib/api";
import { publicFetch } from "@/lib/api/server";

type Page<T> = { data: T[]; meta: { total: number; totalPages: number } };
type AuthorResponse = {
  author: { name: string; joinedAt: string };
  publishedPosts: Page<{ _id: string; title: string; createdAt: string; tags: string[] }>;
  publicItineraries: Page<{ _id: string; title: string; countries: string[]; startDate: string }>;
};

const formatDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export async function getAuthorPage(id: string, page = 1) {
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();

  try {
    return await publicFetch<AuthorResponse>(`/blog/authors/${id}`, { query: { page }, revalidate: 60 });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}

export async function getAuthorMetadata(id: string) {
  const { author } = await getAuthorPage(id);
  return {
    title: author.name,
    description: `Explore travel blog posts and public itineraries by ${author.name}.`,
  };
}

export async function AuthorProfile({ id, page = 1 }: { id: string; page?: number }) {
  const { author, publishedPosts, publicItineraries } = await getAuthorPage(id, page);
  const totalPages = Math.max(1, publishedPosts.meta.totalPages, publicItineraries.meta.totalPages);
  if (page > totalPages) notFound();

  const base = `/blog/authors/${id}`;
  const pageHref = (number: number) => number === 1 ? base : `${base}/page/${number}`;

  return (
    <PageContainer>
      <Link href="/blog" className="mb-3 inline-block text-sm text-primary hover:underline">Back to blog</Link>
      <PageHeader title={author.name} description={
        <>Joined <time dateTime={author.joinedAt}>{formatDate.format(new Date(author.joinedAt))}</time></>
      } />
      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="published-posts" className="space-y-4">
          <h2 id="published-posts" className="text-2xl font-medium">Published posts</h2>
          {publishedPosts.data.length ? (
            <ul className="space-y-3">
              {publishedPosts.data.map((post) => (
                <li key={post._id}>
                  <Card>
                    <CardHeader>
                      <CardTitle><Link href={`/blog/${post._id}`} className="text-primary hover:underline">{post.title}</Link></CardTitle>
                      <time dateTime={post.createdAt} className="text-sm text-muted-foreground">
                        {formatDate.format(new Date(post.createdAt))}
                      </time>
                      {post.tags.length > 0 && (
                        <ul className="flex flex-wrap gap-2" aria-label="Tags">
                          {[...new Set(post.tags)].map((tag) => (
                            <li key={tag}><Badge asChild variant="secondary"><Link href={`/blog?${new URLSearchParams({ tag })}`}>{tag}</Link></Badge></li>
                          ))}
                        </ul>
                      )}
                    </CardHeader>
                  </Card>
                </li>
              ))}
            </ul>
          ) : <EmptyState title={publishedPosts.meta.total ? "No posts on this page" : "No published posts yet"} />}
        </section>
        <section aria-labelledby="public-itineraries" className="space-y-4">
          <h2 id="public-itineraries" className="text-2xl font-medium">Public itineraries</h2>
          {publicItineraries.data.length ? (
            <ul className="space-y-3">
              {publicItineraries.data.map(({ _id, title, countries, startDate }) => (
                <li key={_id}>
                  <ItineraryCard
                    itinerary={{ id: _id, title, countries, startDate }}
                    href={`/explore/itineraries/${_id}`}
                  />
                </li>
              ))}
            </ul>
          ) : <EmptyState title={publicItineraries.meta.total ? "No itineraries on this page" : "No public itineraries yet"} />}
        </section>
      </div>
      {totalPages > 1 && (
        <nav aria-label="Author page pagination" className="mt-6 flex flex-wrap items-center gap-3">
          {page > 1 && <Button asChild variant="outline"><Link href={pageHref(page - 1)}>Previous</Link></Button>}
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && <Button asChild variant="outline"><Link href={pageHref(page + 1)}>Next</Link></Button>}
        </nav>
      )}
    </PageContainer>
  );
}