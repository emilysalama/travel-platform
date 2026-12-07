import { AuthorProfile, getAuthorMetadata } from "@/components/blog/author-profile";

export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/blog/authors/[id]">) {
  return getAuthorMetadata((await params).id);
}

export default async function AuthorPage({ params }: PageProps<"/blog/authors/[id]">) {
  return <AuthorProfile id={(await params).id} />;
}