"use client";

// The frame around every page once you're logged in:
//   computer (lg and up): a menu on the left, grouped like the app's parts (Jobs / You / Settings)
//   phone and tablet:     a bar on top, and the four most used pages as tabs at the bottom; the rest is under "More"
import {
  Bookmark,
  Briefcase,
  ChartColumnIncreasing,
  Link2,
  LogOut,
  MessageCircleQuestion,
  Moon,
  MoreHorizontal,
  Rss,
  Settings2,
  Sparkles,
  Sun,
  User,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ReactNode, useState, useSyncExternalStore } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { api, UNAUTHORIZED_EVENT } from "../lib/api";
import { useCurrentUser } from "./AuthGate";

// Pages that change what everyone sees: only the admin (the first account) has them
const ADMIN_PAGES = ["/sources", "/import"];

type NavLink = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean };

const GROUPS: { title: string; links: NavLink[] }[] = [
  {
    title: "Jobs",
    links: [
      { href: "/", label: "Find jobs", icon: Briefcase },
      { href: "/?matchesOnly=true", label: "My matches", icon: Sparkles },
      { href: "/saved", label: "Applications", icon: Bookmark },
    ],
  },
  {
    title: "You",
    links: [
      { href: "/profile", label: "My profile", icon: User },
      { href: "/skills", label: "Skill gap", icon: ChartColumnIncreasing },
      { href: "/ask", label: "Ask AI", icon: MessageCircleQuestion },
    ],
  },
  {
    title: "Settings",
    links: [
      { href: "/preferences", label: "Preferences", icon: Settings2 },
      { href: "/sources", label: "Sources", icon: Rss, adminOnly: true },
    ],
  },
];

// Phone tabs: the pages you open most
const TABS: NavLink[] = [
  { href: "/", label: "Jobs", icon: Briefcase },
  { href: "/saved", label: "Applied", icon: Bookmark },
  { href: "/ask", label: "Ask AI", icon: MessageCircleQuestion },
  { href: "/profile", label: "Profile", icon: User },
];

// ---------- light / dark ----------
// The class on <html> is the truth (set before paint by app/layout.tsx); this keeps React in step with it.
const themeListeners = new Set<() => void>();
function subscribeTheme(listener: () => void) {
  themeListeners.add(listener);
  return () => themeListeners.delete(listener);
}
const isDark = () => document.documentElement.classList.contains("dark");

function useTheme() {
  const dark = useSyncExternalStore(subscribeTheme, isDark, () => false);
  function toggle() {
    const next = !isDark();
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // private mode: the choice lasts until the page is closed
    }
    themeListeners.forEach((l) => l());
  }
  return { dark, toggle };
}

function useActive() {
  const pathname = usePathname();
  const matchesOnly = useSearchParams().get("matchesOnly") === "true";
  return (href: string) => {
    if (href === "/?matchesOnly=true") return pathname === "/" && matchesOnly;
    if (href === "/") return (pathname === "/" && !matchesOnly) || pathname.startsWith("/jobs/");
    return pathname === href || pathname.startsWith(`${href}/`);
  };
}

function useLogout() {
  const router = useRouter();
  return async () => {
    // This browser stops getting your notifications: the next person to log in here shouldn't see them
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await api("/api/push/subscribe", { method: "DELETE", body: { endpoint: subscription.endpoint } });
        await subscription.unsubscribe();
      }
    } catch {
      // no notifications here, or the browser doesn't have them
    }
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT)); // the login gate checks again and shows the login form
    router.push("/");
  };
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <Image src="/icon-192.png" alt="" width={28} height={28} className="rounded-md" />
      <span>JobPulse</span>
    </Link>
  );
}

function NavItem({ link, active, onClick }: { link: NavLink; active: boolean; onClick?: () => void }) {
  const Icon = link.icon;
  return (
    <Link
      href={link.href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-8 items-center gap-2 rounded-md px-2 text-sm transition-colors",
        active
          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
          : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      )}
    >
      <Icon className="size-4" aria-hidden />
      {link.label}
    </Link>
  );
}

function MenuGroups({ onNavigate }: { onNavigate?: () => void }) {
  const active = useActive();
  const { isAdmin } = useCurrentUser();
  return (
    <nav className="flex flex-col gap-4" aria-label="Main">
      {GROUPS.map((group) => (
        <div key={group.title} className="flex flex-col gap-0.5">
          <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">{group.title}</p>
          {group.links.filter((link) => isAdmin || !link.adminOnly).map((link) => (
            <NavItem key={link.href} link={link} active={active(link.href)} onClick={onNavigate} />
          ))}
        </div>
      ))}
    </nav>
  );
}

function FooterButtons({ onDone }: { onDone?: () => void }) {
  const { dark, toggle } = useTheme();
  const logout = useLogout();
  const itemClass =
    "flex h-8 w-full items-center gap-2 rounded-md px-2 text-sm text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
  return (
    <div className="flex flex-col gap-0.5">
      <button type="button" onClick={toggle} className={itemClass}>
        {dark ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
        {dark ? "Light mode" : "Dark mode"}
      </button>
      <button
        type="button"
        onClick={() => {
          onDone?.();
          void logout();
        }}
        className={itemClass}
      >
        <LogOut className="size-4" aria-hidden />
        Log out
      </button>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const active = useActive();
  const [moreOpen, setMoreOpen] = useState(false);
  const { isAdmin } = useCurrentUser();
  const pathname = usePathname();
  const adminPage = ADMIN_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      {/* ----- computer: menu on the left ----- */}
      <aside className="sticky top-0 hidden h-svh flex-col gap-4 border-r border-sidebar-border bg-sidebar p-3 text-sidebar-foreground lg:flex">
        <div className="px-2 pt-1">
          <Logo />
        </div>
        {isAdmin ? (
          <Link href="/import" className="btn btn-secondary btn-sm justify-start">
            <Link2 className="size-4" aria-hidden />
            Add a job from a link
          </Link>
        ) : null}
        <div className="flex-1 overflow-y-auto">
          <MenuGroups />
        </div>
        <FooterButtons />
      </aside>

      {/* ----- phone / tablet: bar on top ----- */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur lg:hidden">
        <Logo />
        {isAdmin ? (
          <Link href="/import" className="btn btn-secondary btn-sm ml-auto">
            <Link2 className="size-4" aria-hidden />
            Add job
          </Link>
        ) : null}
      </header>

      {/* bottom padding on phones so the tab bar never covers the end of a page */}
      <div className="flex min-w-0 flex-col pb-20 lg:pb-0">
        {adminPage && !isAdmin ? (
          <main className="page-narrow">
            <p className="alert alert-info">Only the admin can manage job sources and add jobs from a link.</p>
          </main>
        ) : (
          children
        )}
      </div>

      {/* ----- phone / tablet: tabs at the bottom ----- */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {TABS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(href) ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-1 py-2 text-[11px] font-medium",
              active(href) ? "text-foreground" : "text-muted-foreground"
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="flex flex-col items-center gap-1 py-2 text-[11px] font-medium text-muted-foreground"
        >
          <MoreHorizontal className="size-5" aria-hidden />
          More
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85svh] gap-0 overflow-y-auto rounded-t-xl p-4">
          <SheetHeader className="p-0 pb-4">
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <MenuGroups onNavigate={() => setMoreOpen(false)} />
          <div className="mt-4 border-t pt-3">
            <FooterButtons onDone={() => setMoreOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
