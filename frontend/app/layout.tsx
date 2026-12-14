import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import AppShell from "./components/AppShell";
import AuthGate from "./components/AuthGate";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const DESCRIPTION =
  "AI job matching for Bangladesh: collects jobs from career sites, matches them to your CV, answers questions about them and reminds you before deadlines.";

export const metadata: Metadata = {
  // Lets link previews (LinkedIn, WhatsApp, Facebook) find the full image address
  metadataBase: new URL("https://jobpulse-umber.vercel.app"),
  title: "JobPulse — AI Job Matching & Alerts",
  description: DESCRIPTION,
  openGraph: {
    title: "JobPulse — AI Job Matching & Alerts",
    description: DESCRIPTION,
    siteName: "JobPulse",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

// Runs before the page paints, so a dark page never flashes white:
// your choice from the theme button, otherwise your system's setting.
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the script above adds the "dark" class before React starts
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full">
        {/* The menu only appears once you're logged in. It reads the current address (usePathname),
            which Next.js wants inside <Suspense>. */}
        <AuthGate>
          <Suspense fallback={null}>
            <AppShell>{children}</AppShell>
          </Suspense>
        </AuthGate>
      </body>
    </html>
  );
}
