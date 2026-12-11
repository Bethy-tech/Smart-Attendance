import { NextResponse, type NextRequest } from "next/server";

import { getEnvStatus } from "@/lib/env";
import { getNeonAuth } from "@/lib/neon/auth";

const PROTECTED_PREFIXES = [
  "/super-admin",
  "/institution",
  "/department",
  "/lecturer",
  "/student",
  "/events",
  "/analytics",
  "/notifications",
  "/onboarding",
  "/sessions",
];

/**
 * Enforces authentication on protected routes. Neon Auth's middleware refreshes
 * the session cookie and redirects anonymous visitors to /login.
 */
export async function proxy(request: NextRequest) {
  if (!getEnvStatus().isDatabaseConfigured) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (!isProtected) {
    return NextResponse.next();
  }

  return getNeonAuth().middleware({ loginUrl: "/login" })(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static files and Next.js internals.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
