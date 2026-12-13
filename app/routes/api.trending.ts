import type { Route } from "./+types/api.trending";
import { graphqlRequest, edgeCached } from "workers/graphqlClient";
import {
  TRENDING_PRODUCTS_QUERY,
  mapTrendingToSearchItem,
  GET_VARIANT_PREVIEWS,
  type TrendingProductsData,
  type TrendingProductsVariables,
  type VariantPreviewsData,
  type SearchProductItem,
} from "~/graphql/product";

// Deliberately client-fetched (not part of the home loader's SSR payload) --
// "trending" is meant to reflect live view activity, not a snapshot baked into
// the page's own 5-minute cache. A short 2-minute edge cache still spares the
// backend from every visitor while keeping the list close to live.
const CACHE_TTL = 120;

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.cloudflare.env;
  const url = new URL(request.url);
  const locale = url.searchParams.get("lang") === "ar" ? "ar" : "en";

  try {
    const { data } = await graphqlRequest<TrendingProductsData, TrendingProductsVariables>(
      env,
      TRENDING_PRODUCTS_QUERY,
      { limit: 10, days: 7, inStock: true },
      { ...edgeCached(request, CACHE_TTL), locale }
    );
    const trending = data.trendingProducts;

    const variantAssetPreviewById = new Map<string, string>();
    if (trending.length > 0) {
      const productIds = [...new Set(trending.map((t) => t.productId))];
      // Only each variant's photo — the trending row already carries name, price and stock.
      const variantAssetsResult = await graphqlRequest<VariantPreviewsData, { ids: string[] }>(
        env,
        GET_VARIANT_PREVIEWS,
        { ids: productIds },
        edgeCached(request, CACHE_TTL)
      ).catch(() => null);
      for (const product of variantAssetsResult?.data.products.items ?? []) {
        for (const variant of product.variants) {
          if (variant.featuredAsset?.preview) variantAssetPreviewById.set(variant.id, variant.featuredAsset.preview);
        }
      }
    }

    const items: SearchProductItem[] = trending.map((t) => mapTrendingToSearchItem(t, variantAssetPreviewById.get(t.productVariantId) ?? null));
    return Response.json({ items });
  } catch {
    return Response.json({ items: [] });
  }
}
