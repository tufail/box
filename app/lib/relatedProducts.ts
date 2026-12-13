import { graphqlRequest, edgeCached, type VendureEnv } from "workers/graphqlClient";
import {
	RELATED_PRODUCTS_QUERY,
	SEARCH_HOME_BEST_SELLERS,
	relatedProductToSearchItem,
	homeBestSellerToSearchItem,
	type RelatedProductsData,
	type HomeBestSellersData,
	type SearchTopSellingVariables,
	type SearchProductItem,
} from "~/graphql/product";
import type { Locale } from "~/lib/i18n";

const LIMIT = 8;
const CACHE_TTL = 300;

/**
 * Product page "You may also like", in-stock items only. Loader-only.
 *
 * Real co-purchase recommendations first. The backend's relatedProducts field has
 * no stock filter, so extra candidates are requested and filtered here (each one
 * shown via its first in-stock variant). For products with no co-purchase data yet
 * it falls back to in-stock products from the product's first collection, a search
 * that filters stock on the backend. Both lean queries run in parallel, so the
 * fallback never adds a second round trip, and both are edge-cached.
 */
export async function loadRelatedProducts(
	env: VendureEnv,
	request: Request,
	locale: Locale,
	product: { id: string; slug: string; collectionSlug: string | null },
): Promise<SearchProductItem[]> {
	const cache = { ...edgeCached(request, CACHE_TTL), locale };

	const [relatedResult, fallbackResult] = await Promise.allSettled([
		graphqlRequest<RelatedProductsData>(env, RELATED_PRODUCTS_QUERY, { id: product.id }, cache),
		product.collectionSlug
			? graphqlRequest<HomeBestSellersData, SearchTopSellingVariables>(
					env,
					SEARCH_HOME_BEST_SELLERS,
					{ input: { collectionSlug: product.collectionSlug, take: LIMIT + 1, groupByProduct: false, inStock: true } },
					cache,
				)
			: Promise.reject(new Error("no collection")),
	]);

	const related =
		relatedResult.status === "fulfilled"
			? (relatedResult.value.data.product?.relatedProducts ?? [])
					.map(relatedProductToSearchItem)
					.filter((p): p is SearchProductItem => p !== null && p.inStock)
					.slice(0, LIMIT)
			: [];
	if (related.length > 0) return related;

	return fallbackResult.status === "fulfilled"
		? fallbackResult.value.data.search.items
				.filter((i) => i.inStock && i.slug !== product.slug)
				.slice(0, LIMIT)
				.map(homeBestSellerToSearchItem)
		: [];
}
