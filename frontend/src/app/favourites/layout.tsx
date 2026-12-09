import { requireUser } from "@/lib/auth/session";

export default async function FavouritesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireUser({ roles: ["user"] });
  return children;
}
