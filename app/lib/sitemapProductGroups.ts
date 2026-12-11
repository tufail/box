// Parent product pages (sitemap-product-groups-en.xml / -ar.xml).
//
// Hybrid multi-page variant setup (see products.$slug.tsx): variant URLs are listed in
// sitemap-products-*.xml; this file lists the PARENT page (bare product URL) of every
// product that has one -- a self-canonical, indexable page for broad product-family
// searches. A product has a parent page when it has more than one variant with options to
// choose and every variant has its own slug, different from the product slug (the same rule as
// `hasParentPage` in products.$slug.tsx). Otherwise the bare URL is either a
// single-variant duplicate (canonicalized to the variant) or itself a variant page, and is
// already covered by the products sitemap.
import { graphqlRequest, urlEntryLocale, urlset, xmlResponse, type VendureEnv } from "~/lib/sitemap";
import { SITE_URL } from "~/lib/seo";
import { vendureImageUrl } from "~/components/VendureImage";

type SitemapGroupProduct = {
	slug: string;
	name: string;
	updatedAt: string | null;
	featuredAsset: { preview: string } | null;
	variants: { options: { id: string }[]; customFields: { slug: string | null } | null }[];
};

interface SitemapGroupProductsData {
	products: { totalItems: number; items: SitemapGroupProduct[] };
}

const SITEMAP_GROUP_PRODUCTS_QUERY = `
	query SitemapProductGroups($options: ProductListOptions) {
		products(options: $options) {
			totalItems
			items {
				slug
				name
				updatedAt
				featuredAsset { preview }
				variants { options { id } customFields { slug } }
			}
		}
	}
`;

// Parent pages went live as their own indexable pages (previously they redirected to a
// variant) on 2026-12-06, with the last PDP template change on 2026-12-07. The product's own
// updatedAt only tracks catalogue edits, so on its own it reported months-old dates and gave
// Google no reason to recrawl URLs it still had recorded as redirects. lastmod is never
// earlier than this date. Raise it whenever the parent page template changes substantially.
const PARENT_PAGE_TEMPLATE_UPDATED = "2026-12-07T00:00:00.000Z";

function parentPageLastmod(updatedAt: string | null): string {
	return updatedAt && updatedAt > PARENT_PAGE_TEMPLATE_UPDATED ? updatedAt : PARENT_PAGE_TEMPLATE_UPDATED;
}

// Smaller than the 100-item cap: each product also carries its variants.
const PAGE_SIZE = 50;
// Safety bound on the loop (PAGE_SIZE * MAX_PAGES products).
const MAX_PAGES = 200;

// A parent page exists only when there's something to choose (2+ variants carrying options)
// and every variant has its own page, distinct from the product URL.
export function hasParentPage(product: { slug: string; variants: { options: unknown[]; customFields: { slug: string | null } | null }[] }): boolean {
	return (
		product.variants.length > 1 &&
		product.variants.some((v) => v.options.length > 0) &&
		product.variants.every((v) => !!v.customFields?.slug && v.customFields.slug !== product.slug)
	);
}

export async function loadProductGroupsSitemap(env: VendureEnv, request: Request, locale: "en" | "ar"): Promise<Response> {
	const vendureBase = (env.VENDURE_SHOP_API ?? "").replace(/\/shop-api\/?$/, "");

	// Degrades to an empty (still valid) sitemap on a backend failure, like the other
	// sitemaps -- a transient blip should never become a 500 shown to Googlebot.
	const products: SitemapGroupProduct[] = [];
	try {
		for (let page = 0; page < MAX_PAGES; page++) {
			const result = await graphqlRequest<SitemapGroupProductsData>(env, SITEMAP_GROUP_PRODUCTS_QUERY, { options: { take: PAGE_SIZE, skip: page * PAGE_SIZE } }, { request, locale });
			const { items, totalItems } = result.data.products;
			products.push(...items);
			if (items.length === 0 || products.length >= totalItems) break;
		}
	} catch {
		return xmlResponse(urlset([]));
	}

	const entries = products.filter(hasParentPage).map((p) =>
		urlEntryLocale(SITE_URL, `/products/${p.slug}`, locale, parentPageLastmod(p.updatedAt), p.featuredAsset?.preview ? [{ src: vendureImageUrl(p.featuredAsset.preview, vendureBase, { preset: "xlarge", format: "jpg" }), title: p.name }] : []),
	);

	return xmlResponse(urlset(entries));
}
