import { getNeonAuth } from "@/lib/neon/auth";

// Proxies browser auth calls (sign-in, sign-up, sign-out, ...) to Neon Auth
// and manages the session cookies.
export const GET = (...args: Parameters<ReturnType<ReturnType<typeof getNeonAuth>["handler"]>["GET"]>) =>
  getNeonAuth().handler().GET(...args);
export const POST = (...args: Parameters<ReturnType<ReturnType<typeof getNeonAuth>["handler"]>["POST"]>) =>
  getNeonAuth().handler().POST(...args);
