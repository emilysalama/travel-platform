// 403: requireUser({ roles }) sends users here when their role is not allowed.
import type { Metadata } from "next";
import Link from "next/link";
import { ShieldXIcon } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { PageContainer } from "@/components/common/page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Access denied", robots: { index: false } };

export default function ForbiddenPage() {
  return (
    <PageContainer>
      <EmptyState
        icon={<ShieldXIcon />}
        title="You don't have access to this page"
        description="Your account type cannot open this page. If you think this is a mistake, contact an administrator."
        action={
          <Button asChild>
            <Link href="/">Go to the home page</Link>
          </Button>
        }
      />
    </PageContainer>
  );
}
