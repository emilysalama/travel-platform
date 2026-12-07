import { notFound } from "next/navigation";
import { AuthorProfile, getAuthorMetadata } from "@/components/blog/author-profile";

export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/blog/authors/[id]/page/[number]">) {
  const { id } = await params;
  return { ...await getAuthorMetadata(id), robots: { index: false, follow: true } };
}

export default async function AuthorArchivePage({ params }: PageProps<"/blog/authors/[id]/page/[number]">) {
  const { id, number } = await params;
  const page = Number(number);
  if (!Number.isSafeInteger(page) || page < 2 || String(page) !== number) notFound();
  return <AuthorProfile id={id} page={page} />;
}