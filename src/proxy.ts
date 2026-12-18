import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Everything under /app requires a signed-in user. Public pages (home,
// privacy, terms, SMS terms, sign-in, health check) stay open; carriers
// reviewing the SMS registration must be able to read them without an account.
const isPrivate = createRouteMatcher(["/app(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (isPrivate(req)) await auth.protect();
});

// /api/health is left out so Railway's health check tests the app and database
// without depending on the sign-in service.
export const config = {
  matcher: [
    "/((?!_next|api/health|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api(?!/health)|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
