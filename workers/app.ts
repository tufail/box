import { createRequestHandler } from "react-router";
import { graphqlRequest } from "./graphqlClient";
import { GET_BANNER_BY_SLUG, type BannerData, type BannerVariables } from "~/graphql/banner";

declare module "react-router" {
  export interface AppLoadContext {
    cloudflare: {
      env: Env;
      ctx: ExecutionContext;
    };
  }
}

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE
);

const BANNER_ROUTE = /^\/api\/banner\/([^/]+)$/;

// The homepage's loader already CDN-caches its own GraphQL subrequests
// (cacheTtl/cacheEverything in home.tsx), but that only saves network/backend
// load -- the Worker still fully re-renders the whole page (React SSR) on
// every single request, and that render is the real CPU cost. Confirmed live
// via `wrangler tail`: this repeatedly trips Cloudflare's per-request CPU time
// limit ("Worker exceeded CPU time limit"), which the Free plan can't raise
// via config (see wrangler.jsonc history -- a `limits.cpu_ms` override was
// tried and reverted, since custom CPU limits are a paid-plan-only feature).
// Caching the fully-rendered HTML response itself, not just its inputs, is
// the actual fix: most requests then skip SSR entirely. Bypassed whenever an
// auth cookie is present, so no cached anonymous page is ever served back to
// (or captures) a signed-in state, even though the homepage loader itself
// carries no per-user data today.
const FULL_PAGE_CACHE_PATHS = new Set(["/", "/ar"]);
const FULL_PAGE_CACHE_TTL_SECONDS = 60;

function isFullPageCacheable(request: Request, url: URL): boolean {
  return (
    request.method === "GET" &&
    FULL_PAGE_CACHE_PATHS.has(url.pathname) &&
    !request.headers.get("cookie")?.includes("vendure-auth-token")
  );
}

// Baseline security headers for every Worker-rendered response (pages and APIs; static files
// are served by the assets binding and never reach this code). Deliberately no strict
// Content-Security-Policy: Google Ads/Analytics, Google sign-in, payment and map scripts load
// from many origins and a CSP would need a careful allow-list. Permissions-Policy keeps
// geolocation for this origin (DeliveryEstimate, MapPinPicker use it) and leaves alone the
// features the embedded product videos ask for. HSTS has no includeSubDomains/preload so it
// can never lock out a subdomain that isn't HTTPS-only.
const SECURITY_HEADERS: Record<string, string> = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(self), usb=()",
};

// Responses from cache.match() and Response.redirect() have immutable headers, so copy into a
// new Response rather than mutating in place.
function withSecurityHeaders(response: Response, extra?: Record<string, string>): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  if (extra) for (const [name, value] of Object.entries(extra)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/.well-known/")) {
      return new Response(null, { status: 404 });
    }

    // Static-file folders: a request only reaches the Worker when the file doesn't exist (existing
    // files are served from the assets binding first). Letting it fall into React Router meant a
    // full SSR render of the 404 page plus a logged "No routes matched" error for every miss -- and
    // the storefront probes for icon files by name on purpose (public/icons/<slug>.svg, falling back
    // when absent, see ProductHighlights / HomeFeaturedCollections). Answer these directly, cached,
    // so a missing icon costs almost nothing.
    if (url.pathname.startsWith("/icons/") || url.pathname.startsWith("/images/") || url.pathname.startsWith("/assets/")) {
      // Build files (/assets/) are never cached as misses: during a deploy a new page can ask for a
      // new hashed file before it has reached every edge, and a cached 404 would then stick.
      const cacheControl = url.pathname.startsWith("/assets/") ? "no-store" : "public, max-age=3600";
      return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": cacheControl } });
    }

    // A doubled locale prefix ("/ar/ar/search?q=...") has no route and 404s, yet such URLs
    // got crawled. Collapse any repeat of "/ar" to a single prefix, keeping the query string.
    const doubledLocale = /^\/ar(?:\/ar)+(?=\/|$)/.exec(url.pathname);
    if (doubledLocale) {
      const fixed = new URL(url.toString());
      fixed.pathname = "/ar" + url.pathname.slice(doubledLocale[0].length);
      return Response.redirect(fixed.toString(), 301);
    }

    const bannerMatch = BANNER_ROUTE.exec(url.pathname);
    if (bannerMatch) {
      try {
        const result = await graphqlRequest<BannerData, BannerVariables>(
          env,
          GET_BANNER_BY_SLUG,
          { slug: bannerMatch[1] }
        );
        return Response.json({ items: result.data.getBannerBySlug?.items ?? [] });
      } catch {
        return Response.json({ items: [] });
      }
    }

    const cacheable = isFullPageCacheable(request, url);
    // `caches.default` is a real, documented Cloudflare Workers API, but this
    // project's generated Workers types don't declare it on CacheStorage.
    const cache = (caches as CacheStorage & { default: Cache }).default;
    const cacheKey = new Request(url.toString(), request);

    if (cacheable) {
      const cached = await cache.match(cacheKey);
      if (cached) return withSecurityHeaders(cached);
    }

    const response = await requestHandler(request, {
      cloudflare: { env, ctx },
    });

    // Never cache a response carrying Set-Cookie -- this page is meant to be
    // identical for every anonymous visitor, and caching a session-setting
    // response would leak one visitor's cookie to everyone served from cache.
    // Rather than trust the platform to strip it, check and skip explicitly.
    if (cacheable && response.status === 200 && !response.headers.has("set-cookie")) {
      const toCache = response.clone();
      const cacheHeaders = new Headers(toCache.headers);
      cacheHeaders.set("Cache-Control", `public, max-age=${FULL_PAGE_CACHE_TTL_SECONDS}`);
      ctx.waitUntil(
        cache.put(cacheKey, new Response(toCache.body, { status: toCache.status, statusText: toCache.statusText, headers: cacheHeaders })),
      );
    }

    // Preview/staging deploys (*.workers.dev, before a real custom domain is wired
    // up) should never be indexed or surfaced by search engines — this catches every
    // route uniformly, on top of the belt-and-suspenders robots.txt Disallow below.
    if (url.hostname.endsWith(".workers.dev")) {
      return withSecurityHeaders(response, { "X-Robots-Tag": "noindex, nofollow, noarchive" });
    }

    return withSecurityHeaders(response);
  },
} satisfies ExportedHandler<Env>;
