import { NextResponse, type NextRequest } from "next/server";

/**
 * Landing route after email verification. Neon Auth completes verification and
 * sets the session cookie itself, so this only forwards to a safe in-app path.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const next = searchParams.get("next") ?? "/onboarding";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/onboarding";
  return NextResponse.redirect(`${origin}${safeNext}`);
}
