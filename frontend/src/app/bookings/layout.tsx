// /bookings/** (M3 flights, M5 hotels): registered users only
// Guard for this section; the backend still enforces everything (GEN-13).
import { requireUser } from "@/lib/auth/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireUser({ roles: ["user"] });
  return children;
}
