import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isProtectedRoute = createRouteMatcher(["/dashboard(.*)"]);
const proxyHost = process.env.NEXT_PUBLIC_CLERK_PROXY_URL
  ? new URL(process.env.NEXT_PUBLIC_CLERK_PROXY_URL).hostname
  : null;

export default clerkMiddleware(
  async (auth, request) => {
    if (isProtectedRoute(request)) await auth.protect();
  },
  {
    signInUrl: "/sign-in",
    frontendApiProxy: {
      enabled: (url) => proxyHost !== null && url.hostname === proxyHost,
    },
  },
);

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/:path*",
  ],
};
