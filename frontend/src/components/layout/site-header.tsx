"use client";
// Header for every page. It loads the user in the browser (useCurrentUser),
// so the root layout never reads cookies and public pages can stay
// static/ISR (PDF section 9).
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { MenuIcon, PlaneTakeoffIcon, UserIcon } from "lucide-react";
import { toast } from "sonner";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { MAIN_NAV, ROLE_AREA, USER_MENU, visibleTo, type NavItem } from "@/config/nav";
import { apiFetch } from "@/lib/api/client";
import { CURRENT_USER_KEY, useCurrentUser } from "@/lib/auth/use-current-user";
import { cn } from "@/lib/utils";

const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: user, isPending } = useCurrentUser();
  const role = user?.role ?? null;
  const area = role ? ROLE_AREA[role] : undefined;
  const links: NavItem[] = [...MAIN_NAV, ...(area ? [area] : [])];
  const menu = visibleTo(USER_MENU, role);
  const loginHref = `/login?next=${encodeURIComponent(pathname)}`;

  async function logout() {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // the backend clears the session even if this fails; carry on
    }
    queryClient.clear();
    queryClient.setQueryData(CURRENT_USER_KEY, null);
    toast.success("You have been logged out.");
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
        {/* Mobile menu */}
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
              <MenuIcon />
            </Button>
          </SheetTrigger>
          <SheetContent side="left">
            <SheetHeader>
              <SheetTitle>Travel Platform</SheetTitle>
            </SheetHeader>
            <nav className="flex flex-col gap-1 px-4">
              {[...links, ...(user ? menu : [])].map((item) => (
                <SheetClose asChild key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      "rounded-md px-2 py-2 text-sm",
                      isActive(pathname, item.href) ? "bg-muted font-medium text-primary" : "hover:bg-muted",
                    )}
                  >
                    {item.label}
                  </Link>
                </SheetClose>
              ))}
            </nav>
          </SheetContent>
        </Sheet>

        <Link href="/" className="flex shrink-0 items-center gap-2 font-heading text-lg font-semibold whitespace-nowrap">
          <PlaneTakeoffIcon className="size-5 text-primary" />
          <span>Travel Platform</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm transition-colors",
                isActive(pathname, item.href)
                  ? "font-medium text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          {isPending ? (
            <Skeleton className="h-8 w-24" />
          ) : user ? (
            <>
              <NotificationBell />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="gap-2">
                    <UserIcon />
                    <span className="hidden max-w-32 truncate sm:inline">{user.name}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {menu.map((item) => (
                    <DropdownMenuItem key={item.href} asChild>
                      <Link href={item.href}>{item.label}</Link>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={logout}>Log out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <>
              <Button variant="ghost" asChild className="max-[399px]:hidden">
                <Link href={loginHref}>Log in</Link>
              </Button>
              <Separator orientation="vertical" className="mx-1 hidden h-5 sm:block" />
              <Button asChild>
                <Link href="/register">Sign up</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
