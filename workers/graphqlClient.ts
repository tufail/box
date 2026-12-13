import { graphql as gql } from "gql.tada";
import type { TadaDocumentNode } from "gql.tada";
import { print } from "graphql";
import { getLocaleFromPathname, localeToLanguageCode, type Locale } from "~/lib/i18n";

export const DEFAULT_VENDURE_SHOP_API = "http://localhost:3000/shop-api";

const CHANNEL_HEADER = "vendure-token";
const AUTH_HEADER = "vendure-auth-token";

export interface VendureEnv {
  VENDURE_SHOP_API?: string;
  VENDURE_CHANNEL_TOKEN?: string;
}

interface GraphQLRequestOptions {
  request?: Request;
  channelToken?: string;
  authToken?: string | null;
  cf?: Record<string, unknown>;
  // Overrides auto-detection from `request`'s own URL — needed for internal
  // resource routes (e.g. /api/search), whose OWN url never has the /ar/*
  // prefix even when called from an Arabic page. Callers of those endpoints
  // pass the page's locale through explicitly (see e.g. api.search.ts).
  locale?: Locale;
  // Extra request headers, e.g. the shared storefront secret some public
  // mutations require (see api.stock-notification.ts).
  headers?: Record<string, string>;
}

function queryToString(query: string | TadaDocumentNode<unknown, unknown>): string {
  if (typeof query === "string") return query;
  return print(query);
}

function getAuthTokenFromCookie(request?: Request): string | null {
  if (!request) return null;
  const cookie = request.headers.get("cookie") ?? "";
  return cookie.match(/vendure-auth-token=([^;]+)/)?.[1] ?? null;
}

export async function graphqlRequest<
  TData = unknown,
  TVariables = Record<string, unknown>
>(
  env: VendureEnv,
  query: string | TadaDocumentNode<TData, TVariables>,
  variables?: TVariables,
  options?: GraphQLRequestOptions
): Promise<{ data: TData; token?: string }> {
  const baseApi =
    typeof env?.VENDURE_SHOP_API === "string"
      ? env.VENDURE_SHOP_API
      : DEFAULT_VENDURE_SHOP_API;

  // Vendure resolves the request's translation language from a `languageCode`
  // query string parameter on the shop-api HTTP request itself (not a GraphQL
  // arg, not a header) — derived here from the page's own URL (via the /ar/*
  // prefix) so every loader gets locale-correct data automatically, with zero
  // changes needed at each of the ~40 call sites.
  const locale = options?.locale ?? (options?.request ? getLocaleFromPathname(new URL(options.request.url).pathname) : "en");
  const api = locale === "en" ? baseApi : `${baseApi}${baseApi.includes("?") ? "&" : "?"}languageCode=${localeToLanguageCode(locale)}`;

  const bodyQuery = queryToString(query as TadaDocumentNode<unknown, unknown>);
  const authToken = options?.authToken ?? getAuthTokenFromCookie(options?.request);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    [CHANNEL_HEADER]:
      options?.channelToken ?? env?.VENDURE_CHANNEL_TOKEN ?? "jmnv08o4xjv1wk9dngg",
  };

  if (authToken) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }

  if (options?.headers) {
    Object.assign(headers, options.headers);
  }

  const fetchOptions: RequestInit & { cf?: Record<string, unknown> } = {
    method: "POST",
    headers,
    body: JSON.stringify({ query: bodyQuery, variables }),
  };

  // Cloudflare's fetch() cache (cf.cacheTtl / cacheEverything) never caches POST
  // requests — and every GraphQL call here is a POST — so those options alone were
  // a silent no-op: every "cached" loader still hit the backend on every request.
  // Cache explicitly with the Workers Cache API instead, under a synthetic GET key
  // per endpoint + locale + operation + variables + channel (so unrelated queries
  // never collide).
  const ttl = typeof options?.cf?.cacheTtl === "number" ? options.cf.cacheTtl : 0;
  const isMutation = /^\s*mutation\b/.test(bodyQuery);
  const edgeCache = ttl > 0 && !isMutation ? getEdgeCache() : null;
  let cacheKey: Request | null = null;
  if (edgeCache) {
    const operationName = bodyQuery.match(/(?:query|mutation)\s+(\w+)/)?.[1] ?? "anonymous";
    const keyUrl = `${api}${api.includes("?") ? "&" : "?"}__op=${operationName}&__ch=${encodeURIComponent(headers[CHANNEL_HEADER])}&__vars=${encodeURIComponent(JSON.stringify(variables ?? {}))}`;
    cacheKey = new Request(keyUrl, { method: "GET" });
    try {
      const hit = await edgeCache.match(cacheKey);
      if (hit) {
        const json = (await hit.json()) as { data?: TData };
        return { data: json.data as TData };
      }
    } catch {
      // Cache read failure — fall through to the backend.
    }
  }

  const res = await fetch(api, fetchOptions);
  const json = await res.json() as { data?: TData; errors?: unknown[] };

  if (!res.ok || json.errors) {
    throw new Error(JSON.stringify(json.errors ?? { status: res.status, statusText: res.statusText }));
  }

  if (edgeCache && cacheKey) {
    // Only clean, successful, session-free responses are stored (no errors thrown
    // above; a response that sets an auth token is per-visitor and never cached).
    // Awaited (a few ms): an un-awaited put can be dropped once the response is sent.
    if (!res.headers.get(AUTH_HEADER)) {
      await edgeCache
        .put(cacheKey, new Response(JSON.stringify({ data: json.data }), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${ttl}` } }))
        .catch(() => {});
    }
  }

  return {
    data: json.data as TData,
    token: res.headers.get(AUTH_HEADER) ?? undefined,
  };
}

function getEdgeCache(): Cache | null {
  // `caches.default` exists in the Workers runtime only (not in Node / vite dev
  // SSR), and the generated Workers types don't declare it on CacheStorage.
  try {
    return typeof caches !== "undefined" ? ((caches as CacheStorage & { default?: Cache }).default ?? null) : null;
  } catch {
    return null;
  }
}

// Request options that edge-cache a loader's GraphQL subrequest for `ttlSeconds` (Cloudflare's
// fetch cache, keyed per operation + variables + locale -- see the cacheKey above). Meant for
// public catalogue reads only. Skipped when the visitor carries an auth/session cookie: the cache
// key does not include the token, so a signed-in (or cart-holding) request must never read or
// write a shared entry. Those visitors simply go to the backend as before.
export function edgeCached(request: Request, ttlSeconds: number): { request: Request; cf?: Record<string, unknown> } {
  if (getAuthTokenFromCookie(request)) return { request };
  return { request, cf: { cacheTtl: ttlSeconds, cacheEverything: true } };
}

export { gql };
