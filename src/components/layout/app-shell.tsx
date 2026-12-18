"use client";

import { LogIn, LogOut, Menu, PanelLeftClose, PanelLeftOpen, UserPlus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";

import { BrandMark } from "@/components/layout/brand-mark";
import { getVisibleNavItems } from "@/components/layout/navigation-config";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { SPRING_INDICATOR, TRANSITION_FAST } from "@/components/motion/motion-tokens";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { signOutAction } from "@/features/auth/actions";
import type { AuthSessionContext } from "@/lib/auth/session";
import { cn } from "@/lib/utils/cn";

interface AppShellProps {
  children: ReactNode;
  authContext: AuthSessionContext;
}

const MINIMAL_AUTH_PATHS = ["/login", "/register", "/forgot-password", "/reset-password"];

export function AppShell({ children, authContext }: AppShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleItems = useMemo(() => getVisibleNavItems(authContext), [authContext]);
  const mobileQuickItems = useMemo(
    () => visibleItems.filter((item) => item.mobilePrimary).slice(0, 4),
    [visibleItems],
  );

  const isMinimalAuthRoute = MINIMAL_AUTH_PATHS.some((path) => pathname.startsWith(path));

  if (isMinimalAuthRoute) {
    return (
      <div className="min-h-screen bg-canvas text-foreground">
        <header className="flex h-14 items-center justify-between border-b border-border bg-surface/90 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <BrandMark className="h-6 w-6" />
            <span>Smart Attendance</span>
          </Link>
          <ThemeToggle />
        </header>
        <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">{children}</main>
      </div>
    );
  }

  const activeInst =
    authContext.memberships.find((m) => m.status === "active")?.institutionShortName ??
    (authContext.user?.isSuperAdmin ? "Platform" : "AASTU Pilot");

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
                    {activeInst}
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

          <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);

              const linkNode = (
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
              );

              if (collapsed) {
                return (
                  <Tooltip key={item.id}>
                    <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
                    <TooltipContent side="right">{item.label}</TooltipContent>
                  </Tooltip>
                );
              }

              return <div key={item.id}>{linkNode}</div>;
            })}
          </nav>

          {/* Footer Account / Connection Summary */}
          <div className="border-t border-border p-3">
            {authContext.user ? (
              collapsed ? (
                <form action={signOutAction} className="flex justify-center">
                  <Button variant="ghost" size="icon-sm" type="submit" aria-label="Sign out">
                    <LogOut className="size-4" />
                  </Button>
                </form>
              ) : (
                <div className="space-y-2 rounded-md border border-border bg-muted/50 p-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-foreground">
                      {authContext.user.fullName}
                    </p>
                    <p className="truncate font-mono text-[10px] text-secondary-foreground">
                      {authContext.user.email}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href="/onboarding"
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      Memberships
                    </Link>
                    <form action={signOutAction}>
                      <Button variant="ghost" size="sm" type="submit" className="h-7 px-2 text-[11px]">
                        <LogOut className="size-3.5" />
                        Sign out
                      </Button>
                    </form>
                  </div>
                </div>
              )
            ) : collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex justify-center">
                    <span
                      className={cn(
                        "size-2.5 rounded-full",
                        authContext.databaseConfigured ? "bg-present" : "bg-warning",
                      )}
                    />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {authContext.databaseConfigured ? "Database connected" : "Awaiting database settings"}
                </TooltipContent>
              </Tooltip>
            ) : (
              <div className="flex items-center justify-between rounded-md border border-border bg-muted/60 px-2.5 py-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-foreground">Database</p>
                  <p className="truncate font-mono text-[10px] text-secondary-foreground">
                    {authContext.databaseConfigured ? "Database ready" : "Keys pending"}
                  </p>
                </div>
                <Badge variant={authContext.databaseConfigured ? "present" : "warning"}>
                  {authContext.databaseConfigured ? "Live" : "Setup"}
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
                <span className="font-mono text-[11px] text-muted-foreground uppercase">
                  {activeInst}
                </span>
                <span className="text-border-strong">/</span>
                <span className="text-xs font-medium text-foreground">
                  {visibleItems.find((item) =>
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href),
                  )?.label ?? "Workspace"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!authContext.user ? (
                <>
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/login">
                      <LogIn className="size-3.5" />
                      Sign in
                    </Link>
                  </Button>
                  <Button asChild size="sm" className="hidden sm:inline-flex">
                    <Link href="/register">
                      <UserPlus className="size-3.5" />
                      Register
                    </Link>
                  </Button>
                </>
              ) : (
                <Badge variant="default" className="hidden sm:inline-flex">
                  {authContext.user.isSuperAdmin
                    ? "Super Admin"
                    : authContext.memberships.find((m) => m.status === "active")?.role ??
                      "Pending Verification"}
                </Badge>
              )}
              <ThemeToggle />
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-6 pb-24 sm:px-6 lg:pb-10">
            {children}
          </main>
        </div>

        {/* Mobile Bottom Quick Nav */}
        {mobileQuickItems.length > 0 ? (
          <nav
            aria-label="Mobile quick navigation"
            className="fixed inset-x-0 bottom-0 z-30 flex h-15 items-stretch justify-around border-t border-border bg-surface/95 backdrop-blur-sm lg:hidden"
          >
            {mobileQuickItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={cn(
                    "relative flex flex-1 flex-col items-center justify-center gap-1 transition-colors",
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
        ) : null}

        {/* Mobile Drawer */}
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
                      <div className="font-mono text-[10px] text-muted-foreground">{activeInst}</div>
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

                <nav className="flex-1 space-y-1 overflow-y-auto p-3">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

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

                {authContext.user ? (
                  <div className="border-t border-border p-3">
                    <form action={signOutAction}>
                      <Button variant="outline" size="sm" type="submit" className="w-full">
                        <LogOut className="size-4" />
                        Sign out ({authContext.user.fullName})
                      </Button>
                    </form>
                  </div>
                ) : null}
              </motion.aside>
            </div>
          ) : null}
        </AnimatePresence>
      </div>
    </TooltipProvider>
  );
}
