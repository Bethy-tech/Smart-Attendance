import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { MotionProvider } from "@/components/motion/motion-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { getPublicEnvStatus } from "@/lib/env";

import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans-loaded",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-loaded",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Smart Attendance — Institutional & Event Attendance Platform",
    template: "%s · Smart Attendance",
  },
  description:
    "Multi-tenant academic and event attendance platform engineered for AASTU and Ethiopian institutions.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#090d16" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const envStatus = getPublicEnvStatus();

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body>
        <ThemeProvider>
          <MotionProvider>
            <AppShell isSupabaseConfigured={envStatus.isSupabaseConfigured}>
              {children}
            </AppShell>
          </MotionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
