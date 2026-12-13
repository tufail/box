import type { Route } from "./+types/api.bundle";
import { graphqlRequest, edgeCached } from "workers/graphqlClient";
import {
  PRODUCT_BUNDLE_OFFERS_QUERY,
  ACTIVE_BUNDLE_OFFERS_QUERY,
  ADD_BUNDLE_TO_CART_MUTATION,
  RESTORE_BUNDLE_MUTATION,
  type ProductBundleOffersData,
  type ActiveBundleOfferListData,
  type ActiveBundleOfferListVariables,
  type AddBundleToCartResult,
  type AddBundleToCartVariables,
  type RestoreBundleResult,
  type RestoreBundleVariables,
} from "~/graphql/bundle";
import type { Locale } from "~/lib/i18n";
import { withTriggerPrices } from "~/lib/bundlePricing";

function makeHeaders(token: string | null | undefined): Headers {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (token) {
    headers.append("Set-Cookie", `vendure-auth-token=${token}; Path=/; HttpOnly; SameSite=Lax`);
  }
  return headers;
}

// GET /api/bundle?productId=X → bundle offers for one product page
// GET /api/bundle?active=1    → active bundles marked "featured" in the admin (home page section, client-fetched)
export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.cloudflare.env;
  const url = new URL(request.url);
  const productId = url.searchParams.get("productId");
  // This route's own URL is never /ar/* (it's a fixed resource endpoint) —
  // the calling page passes its locale through explicitly instead.
  const locale: Locale = url.searchParams.get("lang") === "ar" ? "ar" : "en";

  if (url.searchParams.get("active") === "1") {
    try {
      const { data } = await graphqlRequest<ActiveBundleOfferListData, ActiveBundleOfferListVariables>(
        env,
        ACTIVE_BUNDLE_OFFERS_QUERY,
        // Featured only (admin toggle), and like the /bundles page, free-gift promos belong on their own product page.
        { options: { take: 8, excludeDiscountTypes: ["FREE_PRODUCT"], featuredOnly: true } },
        { ...edgeCached(request, 300), locale }
      );
      const bundles = await withTriggerPrices(env, data.activeBundleOffers.items ?? [], request);
      return Response.json({ activeBundleOffers: bundles });
    } catch {
      return Response.json({ activeBundleOffers: [] });
    }
  }

  if (!productId) return Response.json({ productBundleOffers: [] });

  try {
    const { data } = await graphqlRequest<ProductBundleOffersData>(
      env,
      PRODUCT_BUNDLE_OFFERS_QUERY,
      { productId },
      // Public catalogue data, same for every visitor — edge-cached 5 min.
      { ...edgeCached(request, 300), locale }
    );
    return Response.json({ productBundleOffers: data.productBundleOffers ?? [] });
  } catch {
    return Response.json({ productBundleOffers: [] });
  }
}

// POST /api/bundle
export async function action({ request, context }: Route.ActionArgs) {
  const env = context.cloudflare.env;
  try {
    const body = await request.json() as Record<string, unknown>;
    const intent = body._intent as string | undefined;

    if (intent === "addBundle") {
      const { bundleDefinitionId, triggerVariantId, selectedVariantIds } = body as unknown as AddBundleToCartVariables & { _intent: string };
      const variables: AddBundleToCartVariables = {
        bundleDefinitionId: String(bundleDefinitionId),
        triggerVariantId: String(triggerVariantId),
        selectedVariantIds: Array.isArray(selectedVariantIds) ? selectedVariantIds.map(String) : [],
      };
      console.log("[addBundle] payload:", JSON.stringify(variables));
      const { data, token } = await graphqlRequest<AddBundleToCartResult, AddBundleToCartVariables>(
        env,
        ADD_BUNDLE_TO_CART_MUTATION,
        variables,
        { request }
      );
      console.log("[addBundle] response:", JSON.stringify(data));
      return new Response(JSON.stringify({ addBundleToCart: data.addBundleToCart }), { headers: makeHeaders(token) });
    }

    if (intent === "restoreBundle") {
      const { bundleGroupId } = body as unknown as RestoreBundleVariables & { _intent: string };
      const { data, token } = await graphqlRequest<RestoreBundleResult, RestoreBundleVariables>(
        env,
        RESTORE_BUNDLE_MUTATION,
        { bundleGroupId: String(bundleGroupId) },
        { request }
      );
      return new Response(JSON.stringify({ restoreBundle: data.restoreBundle }), { headers: makeHeaders(token) });
    }

    return Response.json({ error: "Unknown intent" });
  } catch (e) {
    console.error("[api.bundle] error:", String(e));
    return Response.json({ error: String(e) });
  }
}
