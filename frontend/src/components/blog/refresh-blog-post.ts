"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";

export async function refreshBlogPost(postId: string) {
  if (!/^[a-f0-9]{24}$/i.test(postId)) return false;
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !["user", "admin"].includes(user.role)) return false;

  revalidatePath(`/blog/${postId}`);
  revalidatePath("/blog");
  revalidatePath("/blog/authors/[id]", "page");
  revalidatePath("/blog/authors/[id]/page/[number]", "page");
  return true;
}