// 404, also used for private resources that are not yours (ACC-11):
// call notFound() from next/navigation when the backend returns 404.
import type { Metadata } from "next";
import Link from "next/link";
import { SearchXIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageContainer } from "@/components/common/page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <PageContainer>
      <EmptyState
        icon={<SearchXIcon />}
        title="Page not found"
        description="The page you are looking for does not exist or is not available to you."
        action={
          <Button asChild>
            <Link href="/">Go to the home page</Link>
          </Button>
        }
      />
    </PageContainer>
  );
}
