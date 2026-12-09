"use client";

import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { BrandMark } from "@/components/layout/brand-mark";
import { PRIMARY_NAV_ITEMS } from "@/components/layout/navigation-config";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { SPRING_INDICATOR, TRANSITION_FAST } from "@/components/motion/motion-tokens";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils/cn";

interface AppShellProps {
  children: ReactNode;
  isSupabaseConfigured: boolean;
}

export function AppShell({ children, isSupabaseConfigured }: AppShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const mobileQuickItems = PRIMARY_NAV_ITEMS.filter((item) => item.mobilePrimary);

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-canvas text-foreground">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Primary navigation"
          className={cn(
            "fixed inset-y-0 left-0 z-30 hidden border-r border-border bg-surface transition-[width] duration-200 ease-out lg:flex lg:flex-col",
            collapsed ? "w-[72px]" : "w-[256px]",
          )}
        >
          {/* Brand Header */}
          <div className="flex h-14 items-center justify-between border-b border-border px-3.5">
            <Link
              href="/"
              className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
            >
              <BrandMark />
              {!collapsed ? (
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold tracking-tight text-foreground">
                    Smart Attendance
                  </div>
                  <div className="truncate font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
                    AASTU Pilot · v0.1
                  </div>
                </div>
              ) : null}
            </Link>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
              className="shrink-0"
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </Button>
          </div>

          {/* Navigation Items */}
          <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

              const linkContent = item.availableInPhase0 ? (
                <Link
                  href={item.href}
                  className={cn(
                    "group relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                    isActive
                      ? "text-primary"
                      : "text-secondary-foreground hover:bg-muted/70 hover:text-foreground",
                    collapsed && "justify-center px-0",
                  )}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="desktop-nav-active-pill"
                      transition={SPRING_INDICATOR}
                      className="absolute inset-0 rounded-md border border-primary-soft-border bg-primary-soft"
                    />
                  ) : null}
                  <Icon className="relative z-10 size-4 shrink-0" />
                  {!collapsed ? (
                    <span className="relative z-10 flex-1 truncate">{item.label}</span>
                  ) : null}
                </Link>
              ) : (
                <div
                  aria-disabled="true"
                  className={cn(
                    "flex h-9 cursor-not-allowed items-center gap-2.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground/75 select-none",
                    collapsed && "justify-center px-0",
                  )}
                >
                  <Icon className="size-4 shrink-0 opacity-65" />
                  {!collapsed ? (
                    <>
                      <span className="flex-1 truncate">{item.label}</span>
                      <span className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {item.phase}
                      </span>
                    </>
                  ) : null}
                </div>
              );

              if (collapsed) {
                return (
                  <Tooltip key={item.id}>
                    <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                    <TooltipContent side="right">
                      {item.label}
                      {!item.availableInPhase0 ? ` (${item.phase})` : ""}
                    </TooltipContent>
                  </Tooltip>
                );
              }

              return <div key={item.id}>{linkContent}</div>;
            })}
          </nav>

          {/* Footer Connection Indicator */}
          <div className="border-t border-border p-3">
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex justify-center">
                    <span
                      className={cn(
                        "size-2.5 rounded-full",
                        isSupabaseConfigured ? "bg-present" : "bg-warning",
                      )}
                      aria-label={
                        isSupabaseConfigured ? "Supabase configured" : "Supabase awaiting keys"
                      }
                    />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {isSupabaseConfigured
                    ? "Hosted Supabase connected"
                    : "Hosted Supabase keys pending"}
                </TooltipContent>
              </Tooltip>
            ) : (
              <div className="flex items-center justify-between rounded-md border border-border bg-muted/60 px-2.5 py-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-foreground">Platform Status</p>
                  <p className="truncate font-mono text-[10px] text-secondary-foreground">
                    {isSupabaseConfigured ? "Supabase env ready" : "Phase 0 · Local shell"}
                  </p>
                </div>
                <Badge variant={isSupabaseConfigured ? "present" : "warning"}>
                  {isSupabaseConfigured ? "Ready" : "Pending"}
                </Badge>
              </div>
            )}
          </div>
        </aside>

        {/* Main Content Frame */}
        <div
          className={cn(
            "flex min-h-screen flex-col transition-[padding-left] duration-200 ease-out",
            collapsed ? "lg:pl-[72px]" : "lg:pl-[256px]",
          )}
        >
          {/* Sticky Top Bar */}
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-surface/90 px-4 backdrop-blur-sm sm:px-6">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="icon-sm"
                className="lg:hidden"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu className="size-4" />
              </Button>
              <div className="flex items-center gap-2 lg:hidden">
                <BrandMark className="h-6 w-6" />
                <span className="text-sm font-semibold tracking-tight">Smart Attendance</span>
              </div>
              <div className="hidden items-center gap-2 lg:flex">
                <span className="font-mono text-[11px] text-muted-foreground">
                  PLATFORM FOUNDATION
                </span>
                <span className="text-border-strong">/</span>
                <span className="text-xs font-medium text-foreground">
                  {PRIMARY_NAV_ITEMS.find((item) =>
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href),
                  )?.label ?? "Workspace"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Badge variant={isSupabaseConfigured ? "present" : "neutral"} className="hidden sm:inline-flex">
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    isSupabaseConfigured ? "bg-present" : "bg-muted-foreground",
                  )}
                />
                {isSupabaseConfigured ? "Supabase Env Configured" : "Phase 0 · Foundation"}
              </Badge>
              <ThemeToggle />
            </div>
          </header>

          {/* Workspace Container */}
          <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-6 pb-24 sm:px-6 lg:pb-10">
            {children}
          </main>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid h-15 grid-cols-4 border-t border-border bg-surface/95 backdrop-blur-sm lg:hidden"
        >
          {mobileQuickItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

            if (!item.availableInPhase0) {
              return (
                <div
                  key={item.id}
                  aria-disabled="true"
                  className="flex flex-col items-center justify-center gap-1 text-muted-foreground/60"
                >
                  <Icon className="size-4" />
                  <span className="text-[10px] font-medium">{item.label}</span>
                </div>
              );
            }

            return (
              <Link
                key={item.id}
                href={item.href}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-1 transition-colors",
                  isActive ? "text-primary" : "text-secondary-foreground",
                )}
              >
                {isActive ? (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={SPRING_INDICATOR}
                    className="absolute top-0 h-0.5 w-10 rounded-full bg-primary"
                  />
                ) : null}
                <Icon className="size-4" />
                <span className="text-[10px] font-medium">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Mobile Slide-Over Drawer */}
        <AnimatePresence>
          {mobileMenuOpen ? (
            <div className="fixed inset-0 z-50 lg:hidden">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={TRANSITION_FAST}
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
              />
              <motion.aside
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={TRANSITION_FAST}
                className="fixed inset-y-0 left-0 flex w-72 flex-col border-r border-border bg-surface shadow-md"
              >
                <div className="flex h-14 items-center justify-between border-b border-border px-4">
                  <div className="flex items-center gap-2.5">
                    <BrandMark />
                    <div>
                      <div className="text-sm font-semibold">Smart Attendance</div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        AASTU Pilot · Phase 0
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                  >
                    <X className="size-4" />
                  </Button>
                </div>

                <nav className="flex-1 space-y-1 p-3">
                  {PRIMARY_NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

                    if (!item.availableInPhase0) {
                      return (
                        <div
                          key={item.id}
                          aria-disabled="true"
                          className="flex h-10 items-center justify-between rounded-md px-3 text-xs font-medium text-muted-foreground/75"
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="size-4 opacity-65" />
                            {item.label}
                          </span>
                          <span className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                            {item.phase}
                          </span>
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={cn(
                          "flex h-10 items-center gap-2.5 rounded-md px-3 text-xs font-medium transition-colors",
                          isActive
                            ? "border border-primary-soft-border bg-primary-soft text-primary"
                            : "text-secondary-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <Icon className="size-4" />
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              </motion.aside>
            </div>
          ) : null}
        </AnimatePresence>
      </div>
    </TooltipProvider>
  );
}
