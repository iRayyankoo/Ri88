import NextAuth, { type NextAuthRequest } from "next-auth";
import {
  NextResponse,
  type NextFetchEvent,
  type NextMiddleware,
  type NextRequest,
} from "next/server";
import { authConfig } from "./auth.config";
import {
  extractOwnerSessionCookie,
  getRi88ControlState,
  parseRi88ThemePreference,
  renderMaintenanceHtml,
  verifyRi88OwnerCookie,
} from "./lib/ri88-control";

export const { auth } = NextAuth(authConfig);

const proAuthMiddleware: NextMiddleware = auth(
  (req: NextAuthRequest, _event: NextFetchEvent) => {
    void _event;
    const isLoggedIn = !!req.auth;
    const { nextUrl } = req;
    const isAdminPath = nextUrl.pathname.startsWith("/pro/admin");

    if (isAdminPath) {
      if (!isLoggedIn) return Response.redirect(new URL("/auth", nextUrl));
      if (req.auth?.user?.role !== "ADMIN") {
        return Response.redirect(new URL("/", nextUrl));
      }
    }
    return NextResponse.next();
  }
);

function withOwnerBypassHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Ri88-Owner-Bypass", "1");
  headers.set("Cache-Control", "private, no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function isMiddlewarePassThrough(response: Response): boolean {
  const isRedirect =
    (response.status >= 300 && response.status < 400) ||
    response.headers.has("location");
  return !isRedirect && response.headers.get("x-middleware-next") === "1";
}

function rebuildPassThroughWithRequestHeaders(
  sourceRes: Response,
  requestHeaders: Headers,
  ownerBypass: boolean
): NextResponse {
  const nextRes = NextResponse.next({ request: { headers: requestHeaders } });

  const hasGetSetCookie = typeof sourceRes.headers.getSetCookie === "function";
  if (hasGetSetCookie) {
    for (const cookie of sourceRes.headers.getSetCookie()) {
      nextRes.headers.append("set-cookie", cookie);
    }
  }

  sourceRes.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (
      (hasGetSetCookie && lower === "set-cookie") ||
      lower === "x-middleware-next" ||
      lower === "x-middleware-override-headers" ||
      lower.startsWith("x-middleware-request-")
    ) {
      return;
    }
    nextRes.headers.append(key, value);
  });

  if (ownerBypass) {
    nextRes.headers.set("X-Ri88-Owner-Bypass", "1");
    nextRes.headers.set("Cache-Control", "private, no-store");
  }

  return nextRes;
}

export default async function middleware(
  request: NextRequest,
  event: NextFetchEvent
): Promise<Response> {
  const reqHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.hostname ||
    ""
  )
    .toLowerCase()
    .split(",")[0]
    .trim()
    .split(":")[0];

  if (reqHost === "ri88.info" || reqHost === "www.ri88.info") {
    const safePath = `/${request.nextUrl.pathname.replace(/^[/\\]+/, "")}`;
    const target = new URL("https://www.ri88.org");
    target.pathname = safePath;
    target.search = request.nextUrl.search;
    return NextResponse.redirect(target, 308);
  }

  const pathname = request.nextUrl.pathname;
  const ownerToken = extractOwnerSessionCookie(request.headers.get("cookie"));

  const control = await getRi88ControlState({ bypassCache: Boolean(ownerToken) });
  const wwwMaint = control.maintenance.www;

  let ownerBypass = false;
  if (wwwMaint?.enabled) {
    const isOwner = ownerToken
      ? await verifyRi88OwnerCookie(ownerToken, control)
      : false;
    if (!isOwner) {
      const theme = parseRi88ThemePreference(request.cookies.get("ri88_theme")?.value);
      const retryAfter = wwwMaint.retryAfter || 300;
      return new NextResponse(
        request.method === "HEAD"
          ? null
          : renderMaintenanceHtml({
              message: wwwMaint.message,
              theme,
              retryAfter,
            }),
        {
          status: 503,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Retry-After": String(retryAfter),
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow",
            "X-Content-Type-Options": "nosniff",
          },
        }
      );
    }
    ownerBypass = true;
  }

  // Always strip untrusted incoming owner-bypass headers before forwarding.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("x-ri88-owner-bypass");
  if (ownerBypass) {
    requestHeaders.set("x-ri88-owner-bypass", "1");
  }

  if (pathname === "/pro" || pathname.startsWith("/pro/")) {
    const proRes = await proAuthMiddleware(request, event);
    if (!proRes) {
      const fallback = NextResponse.next({ request: { headers: requestHeaders } });
      if (ownerBypass) {
        fallback.headers.set("X-Ri88-Owner-Bypass", "1");
        fallback.headers.set("Cache-Control", "private, no-store");
      }
      return fallback;
    }
    if (isMiddlewarePassThrough(proRes)) {
      return rebuildPassThroughWithRequestHeaders(proRes, requestHeaders, ownerBypass);
    }
    return ownerBypass ? withOwnerBypassHeaders(proRes) : proRes;
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  if (ownerBypass) {
    res.headers.set("X-Ri88-Owner-Bypass", "1");
    res.headers.set("Cache-Control", "private, no-store");
  }
  return res;
}

export const config = {
  matcher: [
    "/((?!api(?:/|$)|_next/static/|_next/image|favicon[.]ico$|ads[.]txt$|robots[.]txt$|sitemap[.]xml$|manifest[.]webmanifest$|sw[.]js$|service-worker[.]js$|ri88-app(?:/|$)|pdfjs/|ocr/|bg-remove/|wasm/|avatars/|uploads/|mockup/|privacy[.]html$|privacy[.]css$|.*[.](?:svg|png|jpg|jpeg|gif|webp|ico|css|js|mjs|map|woff2?|ttf|pfb|eot|apk|mp4|txt|xml|json|webmanifest|wasm|onnx|bcmap|gz)$).*)",
  ],
};
