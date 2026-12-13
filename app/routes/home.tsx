import type { Route } from "./+types/home";
import { Welcome } from "../welcome/welcome";
import { graphqlRequest } from "workers/graphqlClient";
import { SEARCH_NEW_ARRIVALS, SEARCH_HOME_BEST_SELLERS, homeBestSellerToSearchItem, type HomeBestSellerItem, type HomeBestSellersData, type SearchProductsData, type SearchTopSellingVariables } from "~/graphql/product";
import { GET_BANNER_BY_SLUG, type BannerData, type BannerVariables } from "~/graphql/banner";
import { HOME_COLLECTIONS_QUERY, type HomeCollectionsResult } from "~/graphql/collection";
import { DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL } from "~/lib/seo";
import { getLocaleFromPathname, localizePath, hreflangTags } from "~/lib/i18n";

// AI-translated (not yet reviewed by a native Arabic speaker) — fine as a
// starting point, but worth a marketing/native review pass before this is
// considered final customer-facing copy.
const COPY = {
	en: {
		title: "Qatar's Premium Protein & Supplements Store | NutriBox Qatar",
		description: "Premium protein, vitamins & sports nutrition delivered fast across Doha and all of Qatar. Buy whey protein, mass gainers & beauty products from NutriBox Qatar today.",
	},
	ar: {
		title: "متجر المكملات الغذائية والبروتين الفاخر في قطر | نوتري بوكس قطر",
		description: "بروتين ومكملات غذائية وتغذية رياضية بجودة عالية، مع توصيل سريع إلى الدوحة وجميع أنحاء قطر. أسعار تنافسية – تسوّق الآن من نوتري بوكس قطر.",
	},
} as const;

export function meta({ location }: Route.MetaArgs) {
	const locale = getLocaleFromPathname(location.pathname);
	const { title, description } = COPY[locale];
	const canonicalUrl = `${SITE_URL}${localizePath("/", locale)}`;
	return [{ title }, { name: "description", content: description }, { tagName: "link" as const, rel: "canonical", href: canonicalUrl }, ...hreflangTags(SITE_URL, "/"), { property: "og:type", content: "website" }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:url", content: canonicalUrl }, { property: "og:site_name", content: SITE_NAME }, { property: "og:image", content: DEFAULT_OG_IMAGE }, { property: "og:image:width", content: "1200" }, { property: "og:image:height", content: "630" }, { name: "twitter:card", content: "summary_large_image" }, { name: "twitter:title", content: title }, { name: "twitter:description", content: description }, { name: "twitter:image", content: DEFAULT_OG_IMAGE }];
}

// One card per product: the first in-stock variant the index lists for it (its
// best-selling in-stock variant, since the index sorts variants by their own sales),
// ranked by the product's total salesCount. Stable sort keeps the index order on ties.
function rankBestSellers(items: HomeBestSellerItem[], limit: number) {
	const firstVariantByProduct = new Map<string, HomeBestSellerItem>();
	for (const item of items) {
		if (!item.inStock) continue;
		if (!firstVariantByProduct.has(item.productId)) firstVariantByProduct.set(item.productId, item);
	}
	return [...firstVariantByProduct.values()]
		.sort((a, b) => (b.customProductMappings?.salesCount ?? 0) - (a.customProductMappings?.salesCount ?? 0))
		.slice(0, limit)
		.map(homeBestSellerToSearchItem);
}

export async function loader({ context, request }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	const vendureBase = (env.VENDURE_SHOP_API ?? "").replace(/\/shop-api\/?$/, "");

	const cacheOpts = { request, cf: { cacheTtl: 300, cacheEverything: true } } as const;

	// Best-sellers come from the search index with inStock filtered server-side,
	// one row per in-stock VARIANT, so no out-of-stock over-fetch and no follow-up
	// call for variant photos/stock (search items already carry both). This replaced
	// topSellers(limit: 200): that resolver can't filter by stock, so it pulled the
	// whole ranked list and then needed a second, sequential variant-assets request.
	// The index's own salesCount sort is per-variant and doesn't match the real
	// product ranking, so items are re-sorted below by the product-level
	// customProductMappings.salesCount (the same numbers topSellers returns).
	const [topSellingResult, newArrivalsResult, bannerResult, collectionsResult] = await Promise.allSettled([
		graphqlRequest<HomeBestSellersData, SearchTopSellingVariables>(env, SEARCH_HOME_BEST_SELLERS, { input: { take: 100, groupByProduct: false, inStock: true, sort: { salesCount: "DESC" } } }, cacheOpts),
		graphqlRequest<SearchProductsData, SearchTopSellingVariables>(env, SEARCH_NEW_ARRIVALS, { input: { take: 10, groupByProduct: false, inStock: true } }, cacheOpts),
		graphqlRequest<BannerData, BannerVariables>(env, GET_BANNER_BY_SLUG, { slug: "home-carousel" }, cacheOpts),
		graphqlRequest<HomeCollectionsResult>(
			env,
			HOME_COLLECTIONS_QUERY,
			{
				options: {
					take: 50,
					filter: { showOnHomepage: { eq: true } },
					sort: { homepageOrder: "ASC" },
				},
			},
			cacheOpts,
		),
	]);

	const bannerItems = bannerResult.status === "fulfilled" ? (bannerResult.value.data.getBannerBySlug?.items ?? []) : [];

	const homeCollections = collectionsResult.status === "fulfilled" ? collectionsResult.value.data.collections.items : [];

	const topSellingItems = topSellingResult.status === "fulfilled" ? topSellingResult.value.data.search.items : [];

	return {
		products: rankBestSellers(topSellingItems, 12),
		newProducts: newArrivalsResult.status === "fulfilled" ? newArrivalsResult.value.data.search.items : [],
		vendureBase,
		carouselItems: bannerItems,
		homeCollections,
	};
}

const WEBSITE_JSON_LD = {
	"@context": "https://schema.org",
	"@type": "WebSite",
	// Google's "site name" (the brand line above the URL in search results) is read from this
	// homepage markup: `name` is the preferred form, `alternateName` the shorter/other-language
	// forms it may fall back to. Keep them consistent with <title>, og:site_name and the
	// application-name meta tag.
	name: SITE_NAME,
	alternateName: ["NutriBox", "نوتري بوكس"],
	url: `${SITE_URL}/`,
	potentialAction: {
		"@type": "SearchAction",
		target: `${SITE_URL}/search?q={search_term_string}`,
		"query-input": "required name=search_term_string",
	},
};

export default function Home({ loaderData }: Route.ComponentProps) {
	return (
		<>
			<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(WEBSITE_JSON_LD) }} />
			<Welcome products={loaderData.products} newProducts={loaderData.newProducts} vendureBase={loaderData.vendureBase} carouselItems={loaderData.carouselItems} collections={loaderData.homeCollections} />
		</>
	);
}
