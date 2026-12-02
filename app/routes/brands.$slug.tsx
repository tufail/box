import type { Route } from "./+types/brands.$slug";
import { useSearchParams } from "react-router";
import { useState } from "react";
import { SlidersHorizontal, X, Check, ChevronDown, ArrowUpRight } from "lucide-react";
import { graphqlRequest } from "workers/graphqlClient";
import ProductCard from "~/components/ProductCard";
import { vendureImageUrl } from "~/components/VendureImage";
import Breadcrumb from "~/components/Breadcrumb";
import SortDropdown from "~/components/SortDropdown";
import Pagination from "~/components/Pagination";
import BrandNavBar from "~/components/BrandNavBar";
import BrandLogo from "~/components/BrandLogo";
import {
	GET_BRAND_FACET_QUERY,
	BRAND_PRODUCTS_QUERY,
	GET_BRAND_PAGE_CONTENT_QUERY,
	BRAND_CATEGORIES_QUERY,
	brandCategoryPath,
	topBrandCategories,
	type BrandCategoriesData,
	type BrandCategory,
	type BrandFacetData,
	type BrandPageData,
	type BrandPageVariables,
	type BrandPageFacetValue,
	type BrandPageContentData,
	type BrandPageContent,
} from "~/graphql/brand";
import { COLLECTION_FACETS_QUERY, type CollectionFacetsData } from "~/graphql/collection";
import type { SortKey } from "~/graphql/product";
import { SITE_NAME, SITE_URL, cleanInternalLinks, withPagePrefix, withPageSuffix } from "~/lib/seo";
import { getLocaleFromPathname, localizePath, stripLocalePrefix, hreflangTags, type Locale } from "~/lib/i18n";
import { SHOP_COPY, productCountLabel, sortFacetGroups } from "~/lib/shopCopy";

const PAGE_SIZE = 24;

// AI-translated (not yet reviewed by a native Arabic speaker) — fine as a
// starting point, but worth a marketing/native review pass before this is
// considered final customer-facing copy.
const COPY = {
	en: { breadcrumbHome: "Home", breadcrumbBrands: "Brands", faqs: "Frequently Asked Questions" },
	ar: { breadcrumbHome: "الرئيسية", breadcrumbBrands: "الماركات", faqs: "الأسئلة الشائعة" },
} as const;

function getSortOptions(locale: Locale): { value: SortKey; label: string }[] {
	const t = SHOP_COPY[locale];
	return [
		{ value: "default", label: t.sortLatest },
		{ value: "sales_desc", label: t.sortBestSellers },
		{ value: "name_asc", label: t.sortNameAsc },
		{ value: "price_asc", label: t.sortPriceAsc },
		{ value: "price_desc", label: t.sortPriceDesc },
	];
}

function sortToInput(sort: SortKey): BrandPageVariables["input"]["sort"] {
	if (sort === "sales_desc") return { salesCount: "DESC" };
	if (sort === "name_asc") return { name: "ASC" };
	if (sort === "price_asc") return { price: "ASC" };
	if (sort === "price_desc") return { price: "DESC" };
	return undefined;
}

// ── Types ──────────────────────────────────────────────────────────────────

interface FacetGroup {
	facetId: string;
	facetName: string;
	values: { id: string; name: string; count: number }[];
}

// "Brand" is excluded from the sidebar — the page is already scoped to one
// brand, so re-showing it as a filterable group would just be a no-op.
function groupFacets(facetValues: BrandPageFacetValue[]): FacetGroup[] {
	const map = new Map<string, FacetGroup>();
	for (const { facetValue, count } of facetValues) {
		const { id: facetId, name: facetName } = facetValue.facet;
		if (facetName.toLowerCase() === "brand") continue;
		if (!map.has(facetId)) map.set(facetId, { facetId, facetName, values: [] });
		map.get(facetId)!.values.push({ id: facetValue.id, name: facetValue.name, count });
	}
	return sortFacetGroups([...map.values()]);
}

// The brand's most specific categories, biggest first ("Whey Protein",
// "Creatine"), not the broad parents ("Sports Nutrition", "Protein") that
// topBrandCategories' count sort puts on top — the specific ones are what
// people actually search alongside a brand name. A category is a leaf here if
// no other category in the list has it as an ancestor.
function leafCategoryNames(categories: BrandCategory[], limit: number): string[] {
	const ancestorSlugs = new Set<string>();
	for (const c of categories) {
		for (const b of c.collection.breadcrumbs ?? []) if (b.slug !== c.collection.slug) ancestorSlugs.add(b.slug);
	}
	return categories.filter((c) => !ancestorSlugs.has(c.collection.slug)).slice(0, limit).map((c) => c.collection.name);
}

// "A", "A & B", "A, B & C" / Arabic "أ، ب و ج".
function joinNames(names: string[], locale: Locale): string {
	if (names.length <= 1) return names[0] ?? "";
	const sep = locale === "ar" ? "، " : ", ";
	const last = locale === "ar" ? " و" : " & ";
	return `${names.slice(0, -1).join(sep)}${last}${names[names.length - 1]}`;
}

// Short intro shown under the H1, above the products (the admin's
// metaDescription when set, since that's already a hand-written summary).
// SITE_NAME already ends in "Qatar", so the delivery clause says
// "Doha and nationwide" rather than repeating "Qatar".
function brandIntro(brandName: string, leafNames: string[], metaDescription: string | null | undefined, locale: Locale): string {
	if (metaDescription) return metaDescription;
	const list = leafNames.length ? joinNames(leafNames, locale) : "";
	return locale === "ar"
		? `تسوق منتجات ${brandName} الأصلية${list ? `: ${list}` : ""} من ${SITE_NAME}، مع توصيل سريع إلى الدوحة وجميع أنحاء الدولة.`
		: `Shop authentic ${brandName}${list ? ` ${list}` : " products"} at ${SITE_NAME}, with fast delivery to Doha and nationwide. 100% original, sourced through verified distributors.`;
}

// ── Meta ───────────────────────────────────────────────────────────────────

export function meta({ loaderData }: Route.MetaArgs) {
	const brandName = loaderData?.brandName ?? "Brand";
	const locale = loaderData?.locale ?? "en";
	const brandContent = loaderData?.brandContent ?? null;
	const categoryNames = leafCategoryNames(loaderData?.categories ?? [], 3);
	// Editorial metaTitle/metaDescription (admin-authored, per brand) win when
	// set; the generic template is the fallback for the many brands that don't
	// have this content filled in yet, not an error case.
	const baseTitle = brandContent?.metaTitle || brandContent?.title || `${brandName} - ${SITE_NAME}`;
	const page = loaderData?.page ?? 1;
	// Page 2+ list different products but would otherwise share page 1's exact title.
	const title = withPageSuffix(baseTitle, page, locale);
	// Same for the description: page 2+ get a "Page N:" prefix (as collection pages do).
	const description = withPagePrefix(
		brandContent?.metaDescription ||
			(locale === "ar"
				? `تسوق منتجات ${brandName} الأصلية من متجر ${SITE_NAME}. أفضل الأسعار. ✓ تسوق آمن ✓ توصيل إلى الدوحة وجميع أنحاء الدولة.`
				: `Shop authentic ${brandName}${categoryNames.length ? ` ${categoryNames.join(", ")} & more` : " products"} at ${SITE_NAME} store. Best prices. ✓ Secure Shopping ✓ Delivery to Doha & nationwide.`),
		page,
		locale,
	);
	const canonicalUrl = loaderData?.canonicalUrl ?? "";
	const canonicalPath = canonicalUrl ? stripLocalePrefix(new URL(canonicalUrl).pathname) : "";
	const image = loaderData?.brandImage ?? "";

	return [
		{ title },
		...(loaderData && (loaderData.totalItems === 0 || loaderData.items.length === 0) ? [{ name: "robots", content: "noindex, follow" }] : []),
		{ name: "description", content: description },
		{ tagName: "link" as const, rel: "canonical", href: canonicalUrl },
		...(canonicalPath ? hreflangTags(SITE_URL, canonicalPath) : []),
		{ property: "og:type", content: "website" },
		{ property: "og:title", content: title },
		{ property: "og:description", content: description },
		{ property: "og:url", content: canonicalUrl },
		{ property: "og:site_name", content: SITE_NAME },
		...(image ? [{ property: "og:image", content: image }] : []),
		{ name: "twitter:card", content: image ? "summary_large_image" : "summary" },
		{ name: "twitter:title", content: title },
		{ name: "twitter:description", content: description },
		...(image ? [{ name: "twitter:image", content: image }] : []),
	];
}

// ── Loader ─────────────────────────────────────────────────────────────────

export async function loader({ params, request, context }: Route.LoaderArgs) {
	const slug = params.slug!;
	const url = new URL(request.url);
	const sort = (url.searchParams.get("sort") ?? "sales_desc") as SortKey;
	const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
	const fv = url.searchParams.get("fv")?.split(",").filter(Boolean) ?? [];

	const env = context.cloudflare.env;
	const vendureBase = (env.VENDURE_SHOP_API ?? "").replace(/\/shop-api\/?$/, "");
	const locale = getLocaleFromPathname(url.pathname);
	const canonicalUrl = `${url.origin}${localizePath(`/brands/${slug}`, locale)}${page > 1 ? `?page=${page}` : ""}`;

	try {
		const { data: facetData } = await graphqlRequest<BrandFacetData>(env, GET_BRAND_FACET_QUERY, undefined, {
			request,
			cf: { cacheTtl: 300, cacheEverything: true },
		});
		const brand = facetData.facets.items[0]?.values.find((v) => v.code === slug);
		if (!brand) throw new Response("Not Found", { status: 404 });

		const sortInput = sortToInput(sort);
		// A brand page has no field but facetValueIds to scope by (unlike
		// collections, which scope via collectionSlug) — so any extra sidebar
		// selections are AND'd in alongside the brand's own id, rather than
		// OR'd, so an extra filter narrows results instead of widening them
		// to other brands too.
		const input: BrandPageVariables["input"] = {
			facetValueIds: [brand.id, ...fv],
			facetValueOperator: "AND",
			groupByProduct: false,
			take: PAGE_SIZE,
			skip: (page - 1) * PAGE_SIZE,
			...(sortInput && { sort: sortInput }),
		};

		// Facets scoped to just this brand (no `fv`) so the sidebar never
		// collapses as filters are picked.
		const facetsInput = { facetValueIds: [brand.id], groupByProduct: true, take: 0 };

		const [mainResult, facetsResult, contentResult, categoriesResult] = await Promise.allSettled([
			graphqlRequest<BrandPageData, BrandPageVariables>(env, BRAND_PRODUCTS_QUERY, { input }, { request }),
			graphqlRequest<CollectionFacetsData>(env, COLLECTION_FACETS_QUERY, { input: facetsInput }, { request }),
			// Editorial content is optional per brand (most don't have it set up
			// yet) — a rejected/empty result just means "nothing to show", not a
			// page-load failure, so it's never awaited via mainResult's throw path.
			graphqlRequest<BrandPageContentData>(env, GET_BRAND_PAGE_CONTENT_QUERY, { facetValueCode: slug, languageCode: locale }, { request }),
			graphqlRequest<BrandCategoriesData>(env, BRAND_CATEGORIES_QUERY, { input: { facetValueIds: [brand.id], groupByProduct: true, take: 0 } }, { request, cf: { cacheTtl: 300, cacheEverything: true } }),
		]);

		if (mainResult.status === "rejected") throw mainResult.reason;
		const { data } = mainResult.value;
		const allFacetValues = facetsResult.status === "fulfilled" ? facetsResult.value.data.search.facetValues : [];
		const categories = categoriesResult.status === "fulfilled" ? topBrandCategories(categoriesResult.value.data.search.collections ?? [], 40) : [];
		// Every brand, for the Brand dropdown (switching brands is plain navigation).
		const brandLinks = (facetData.facets.items[0]?.values ?? []).map((v) => ({ key: v.code, label: v.name, href: `/brands/${v.code}` }));
		const brandContent: BrandPageContent | null = contentResult.status === "fulfilled" ? contentResult.value.data.brandPageContent : null;
		// Social-preview image prefers the mobile crop — link previews (WhatsApp,
		// Facebook, Twitter) are almost always viewed on a phone, and fall back to
		// the desktop banner for brands that haven't set a mobile one. jpg, not
		// webp, since some crawlers (historically Facebook/Twitter) don't render
		// webp previews.
		const brandPreviewAsset = brandContent?.mobileAssetPreview || brandContent?.assetPreview;
		const brandImage = brandPreviewAsset ? vendureImageUrl(brandPreviewAsset, vendureBase, { preset: "xlarge", format: "jpg" }) : null;

		return { ...data.search, brandName: brand.name, sort, page, fv, vendureBase, allFacetValues, brandContent, brandImage, canonicalUrl, locale, brandCode: slug, categories, brandLinks };
	} catch (e) {
		if (e instanceof Response) throw e;
		// API failure: 503 + Retry-After so crawlers retry, rather than a 200 empty brand page.
		console.error("[brands.$slug] brand load failed:", e);
		throw new Response("Service Unavailable", { status: 503, headers: { "Retry-After": "120" } });
	}
}

// ── Filter sidebar ─────────────────────────────────────────────────────────

interface FilterSidebarProps {
	facetGroups: FacetGroup[];
	filteredIds: Set<string>;
	activeFv: string[];
	onToggle: (id: string) => void;
	onClearAll: () => void;
	locale: Locale;
}

function FilterSidebar({ facetGroups, filteredIds, activeFv, onToggle, onClearAll, locale }: FilterSidebarProps) {
	const t = SHOP_COPY[locale];
	const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
	return (
		<div>
			{activeFv.length > 0 && (
				<div className="mb-5">
					<div className="flex items-center justify-between mb-2">
						<span className="text-xs text-gray-400 uppercase tracking-wide">{t.activeFilters}</span>
						<button onClick={onClearAll} className="text-xs text-primary hover:underline">{t.clearAll}</button>
					</div>
					<div className="flex flex-wrap gap-1.5">
						{activeFv.map((id) => {
							const allValues = facetGroups.flatMap((g) => g.values);
							const match = allValues.find((v) => v.id === id);
							return match ? (
								<button
									key={id}
									onClick={() => onToggle(id)}
									className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-primary/10 text-primary text-xs font-medium hover:bg-primary/20 transition-colors"
								>
									{match.name}
									<X size={10} />
								</button>
							) : null;
						})}
					</div>
				</div>
			)}

			{facetGroups.map((group) => {
				const isCollapsed = collapsed[group.facetId];
				return (
					<div key={group.facetId} className="mb-5">
						<button
							type="button"
							onClick={() => setCollapsed((prev) => ({ ...prev, [group.facetId]: !prev[group.facetId] }))}
							className="w-full flex items-center justify-between mb-2.5 group/header"
							aria-expanded={!isCollapsed}
						>
							<span className="text-xs font-semibold uppercase tracking-wide text-gray-500 group-hover/header:text-gray-700">{group.facetName}</span>
							<ChevronDown size={14} className={`text-gray-400 transition-transform ${!isCollapsed ? "rotate-180" : ""}`} />
						</button>
						{!isCollapsed && (
							<ul className="space-y-2 max-h-52 overflow-y-auto pe-1 scrollbar-thin">
								{group.values.map((v) => {
									const isActive = activeFv.includes(v.id);
									const unavailable = activeFv.length > 0 && !filteredIds.has(v.id) && !isActive;
									return (
										<li key={v.id}>
											<label className={`flex items-center gap-2.5 cursor-pointer group ${unavailable ? "opacity-40" : ""}`}>
												<input
													type="checkbox"
													checked={isActive}
													onChange={() => onToggle(v.id)}
													className="sr-only"
												/>
												<span className={`flex items-center justify-center w-5 h-5 rounded-md border flex-shrink-0 transition-colors ${isActive ? "bg-lime-300 border-lime-300" : "bg-white border-gray-300 group-hover:border-gray-400"}`}>
													{isActive && <Check size={13} strokeWidth={3} className="text-black" />}
												</span>
												<span className={`flex-1 text-sm transition-colors ${isActive ? "text-gray-900 font-semibold" : "text-gray-700 group-hover:text-gray-900"}`}>
													{v.name} <span className="text-gray-400">({v.count})</span>
												</span>
											</label>
										</li>
									);
								})}
							</ul>
						)}
					</div>
				);
			})}
		</div>
	);
}

// The brand-content CMS batch was authored as its own standalone document —
// <h1>Brand Name</h1> followed by <h2> section headings ("Why Choose...",
// "Popular Products...") — but it's actually injected as a sub-section of a
// page that already has its own real <h1>. Left as-is, that produces two
// identical H1s; shifting only the <h1> to <h2> without also shifting its
// <h2> children would just create a different bug — a title sitting as a
// sibling of its own subsections instead of their parent. So every level
// cascades down by one (h1→h2, h2→h3, h3→h4, ...), preserving the CMS
// author's relative structure while nesting the whole block correctly under
// the page's real H1. Applied here rather than fixed per-record in the CMS,
// so every brand with this content shape is corrected at once.
function demoteHeadingLevels(html: string): string {
	return html
		.replace(/<(\/?)h5(\s|>)/gi, "<$1h6$2")
		.replace(/<(\/?)h4(\s|>)/gi, "<$1h5$2")
		.replace(/<(\/?)h3(\s|>)/gi, "<$1h4$2")
		.replace(/<(\/?)h2(\s|>)/gi, "<$1h3$2")
		.replace(/<(\/?)h1(\s|>)/gi, "<$1h2$2");
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function BrandPage({ loaderData }: Route.ComponentProps) {
	const { totalItems, items, facetValues, brandName, sort, page, fv, vendureBase, allFacetValues, brandContent, canonicalUrl, locale, categories, brandLinks } = loaderData;
	const [searchParams, setSearchParams] = useSearchParams();
	const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
	const [introExpanded, setIntroExpanded] = useState(false);
	const intro = brandIntro(brandName, leafCategoryNames(categories, 4), brandContent?.metaDescription, locale);
	// Long intros get clamped to two lines behind "Read more" on mobile only — at
	// full desktop width two lines already fit ~300 chars, so a clamp there would
	// often hide nothing and leave a dead button. The full text is always in the
	// HTML (clamping is CSS-only), so crawlers see all of it.
	const introClampable = intro.length > 180;

	const totalPages = Math.ceil(totalItems / PAGE_SIZE);
	const facetGroups = groupFacets(allFacetValues ?? facetValues);
	const filteredIds = new Set((facetValues ?? []).map((f) => f.facetValue.id));

	function updateParam(key: string, value: string | null) {
		const next = new URLSearchParams(searchParams);
		if (!value) next.delete(key); else next.set(key, value);
		if (key !== "page") next.delete("page");
		setSearchParams(next, { preventScrollReset: false });
	}

	function toggleFacet(id: string) {
		const next = (fv as string[]).includes(id)
			? (fv as string[]).filter((x) => x !== id)
			: [...(fv as string[]), id];
		updateParam("fv", next.join(",") || null);
	}

	function clearAllFacets() {
		updateParam("fv", null);
	}

	const t = SHOP_COPY[locale];
	const { breadcrumbHome, breadcrumbBrands, faqs } = COPY[locale];
	// When there's a banner, the brand name and sort control move onto it
	// (bottom-left/bottom-right overlay) instead of sitting in a plain row
	// above the page — sort's the only thing that actually moves onto the
	// image itself; the count + mobile-filters button just relocate to sit
	// right after the banner instead of before it.
	const hasBanner = !!brandContent?.assetPreview;
	const mobileFiltersButton = (
		<button
			onClick={() => setMobileFiltersOpen(true)}
			className="lg:hidden flex items-center gap-2 px-3 py-2 border border-gray-300 rounded text-sm text-gray-700 hover:border-primary hover:text-primary transition-colors"
		>
			<SlidersHorizontal size={14} />
			{t.filters}
			{(fv as string[]).length > 0 && (
				<span className="bg-primary text-white text-[10px] font-bold rounded w-4 h-4 flex items-center justify-center">
					{(fv as string[]).length}
				</span>
			)}
		</button>
	);
	const sortDropdown = <SortDropdown options={getSortOptions(locale)} value={sort as SortKey} onChange={(v) => updateParam("sort", v)} />;
	const countAndFiltersBar = (
		<div className="flex items-center justify-between flex-wrap gap-3 mb-6">
			<p className="text-sm text-gray-500">{productCountLabel(totalItems, locale)}</p>
			<div className="flex items-center gap-3">
				{mobileFiltersButton}
				{!hasBanner && sortDropdown}
			</div>
		</div>
	);
	const introBlock = (
		<div>
			<p className={`text-sm md:text-base text-gray-600 leading-relaxed ${introClampable && !introExpanded ? "line-clamp-2 md:line-clamp-none" : ""}`}>{intro}</p>
			{introClampable && !introExpanded && (
				<button type="button" onClick={() => setIntroExpanded(true)} className="md:hidden mt-1 text-sm font-semibold text-gray-900 underline underline-offset-2 hover:text-primary">
					{locale === "ar" ? "اقرأ المزيد" : "Read more"}
				</button>
			)}
		</div>
	);
	const breadcrumbs = [
		{ label: breadcrumbHome, href: "/" },
		{ label: breadcrumbBrands, href: "/brands" },
		{ label: brandName },
	];

	const siteOrigin = canonicalUrl ? new URL(canonicalUrl).origin : "";
	const jsonLd = [
		{
			"@context": "https://schema.org",
			"@type": "BreadcrumbList",
			itemListElement: breadcrumbs.map((crumb, i) => ({
				"@type": "ListItem",
				position: i + 1,
				name: crumb.label,
				item: crumb.href ? `${siteOrigin}${localizePath(crumb.href, locale)}` : canonicalUrl,
			})),
		},
		{
			"@context": "https://schema.org",
			"@type": "CollectionPage",
			name: brandName,
			url: canonicalUrl,
			mainEntity: {
				"@type": "ItemList",
				numberOfItems: totalItems,
				itemListElement: items.slice(0, 24).map((item, i) => ({
					"@type": "ListItem",
					position: i + 1,
					url: `${siteOrigin}${localizePath(`/products/${item.customProductVariantMappings?.slug || item.slug}`, locale)}`,
				})),
			},
		},
		...(page === 1 && brandContent && brandContent.faq.length > 0
			? [
					{
						"@context": "https://schema.org",
						"@type": "FAQPage",
						mainEntity: brandContent.faq.map((item) => ({
							"@type": "Question",
							name: item.question,
							acceptedAnswer: { "@type": "Answer", text: item.answer },
						})),
					},
				]
			: []),
	];

	return (
		<div className="container mx-auto px-4 py-6">
			{jsonLd.map((schema, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />)}

			<div className="mb-4">
				<Breadcrumb items={breadcrumbs} />
			</div>

			{/* The banner (rendered further down, just above the product grid) already
			    carries the brand's own visual identity — its own overlay — when it's
			    available, so this plain icon+name header would be redundant. */}
			{/* Logo on the left, name + short keyword intro stacked beside it, so the
			    page says what the brand sells before the grid starts without the
			    header eating much vertical space. */}
			{!hasBanner && (
				<div className="mb-6 flex items-start gap-4">
					<BrandLogo code={loaderData.brandCode} name={brandName} className="w-16 h-16 md:w-20 md:h-20 flex-shrink-0 border border-gray-200" />
					<div className="min-w-0 flex-1">
						<h1 className="font-heading text-2xl md:text-3xl font-extrabold text-black mb-1">{brandName}</h1>
						{introBlock}
					</div>
				</div>
			)}

			{/* ── Top bar — only here (above the grid layout) when there's no banner
			    to carry it instead; see countAndFiltersBar's other render site below. ── */}
			{!hasBanner && countAndFiltersBar}

			{/* ── Layout ── */}
			<div className="flex gap-6 items-start">
				{/* Desktop sidebar */}
				<aside className="hidden lg:block w-52 flex-shrink-0">
					<div className="text-sm font-semibold text-gray-800 mb-4">{t.filters}</div>
					<FilterSidebar
						facetGroups={facetGroups}
						filteredIds={filteredIds}
						activeFv={fv as string[]}
						onToggle={toggleFacet}
						onClearAll={clearAllFacets}
						locale={locale}
					/>
				</aside>

				{/* Product grid */}
				<div className="flex-1 min-w-0">
					{hasBanner && (
						<div className="relative mb-6">
							{/* Rounding lives on the image/gradient themselves (not this
							    container) so it stays clipped to the banner while the
							    sort dropdown, overlaid below, isn't cut off by an
							    overflow-hidden ancestor. */}
							<picture>
								{brandContent!.mobileAssetPreview && (
									<source
										media="(max-width: 767px)"
										srcSet={vendureImageUrl(brandContent!.mobileAssetPreview, vendureBase, { preset: "xlarge", format: "webp" })}
									/>
								)}
								<img
									src={vendureImageUrl(brandContent!.assetPreview!, vendureBase, { preset: "xlarge", format: "webp" })}
									alt={brandContent!.title || brandName}
									className="w-full h-auto min-h-[220px] md:min-h-0 object-cover rounded-2xl"
									loading="eager"
									fetchPriority="high"
								/>
							</picture>
							{/* Gradient so the overlaid title/sort stay legible regardless of
							    what's underneath — same recipe as the blog's featured-post
							    hero overlay, for visual consistency. */}
							<div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none rounded-2xl" />
							<div className="absolute inset-x-0 bottom-0 p-4 md:p-6 flex flex-col md:flex-row md:items-end md:justify-between gap-2 md:gap-3">
								<h1 className="font-heading text-2xl md:text-3xl font-extrabold text-white text-balance">{brandName}</h1>
								{sortDropdown}
							</div>
						</div>
					)}

					{hasBanner && <div className="mb-6">{introBlock}</div>}
					{hasBanner && countAndFiltersBar}

					<BrandNavBar
						brandName={brandName}
						brands={brandLinks}
						collections={categories.map((c) => ({ key: c.collection.id, label: c.collection.name, href: brandCategoryPath(loaderData.brandCode, c.collection.slug), count: c.count }))}
						locale={locale}
					/>

					{items.length === 0 ? (
						<div className="text-center py-24 text-gray-400">
							<p className="text-lg font-semibold text-gray-600 mb-1">{t.noProductsFound}</p>
							<p className="text-sm">{t.tryClearingFilters}</p>
						</div>
					) : (
						<div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
							{items.map((product) => (
								<ProductCard key={product.productVariantId} product={product} vendureBase={vendureBase} />
							))}
						</div>
					)}

					{/* Pagination */}
					<Pagination page={page as number} totalPages={totalPages} locale={locale} />

					{/* Editorial brand content — optional per brand (most don't have this
					    filled in yet), so the whole block just doesn't render rather than
					    showing an empty heading/section. Kept in this same column (not
					    full page width) so it lines up under the grid, not the sidebar. */}
					{/* Page 1 only (as on collection pages): repeating the same long
					    editorial text and FAQ on every ?page=N makes those pages
					    near-duplicates of page 1 and of each other. */}
					{page === 1 && brandContent && (brandContent.description || brandContent.faq.length > 0) && (
						<div className="mt-12 pt-8 border-t border-gray-100">
							{brandContent.description && (
								<div className="mb-10">
									<div
										className="prose prose-sm max-w-none text-gray-600 prose-headings:font-heading prose-headings:font-bold prose-headings:text-gray-900"
										dangerouslySetInnerHTML={{ __html: cleanInternalLinks(demoteHeadingLevels(brandContent.description)) }}
									/>
								</div>
							)}

							{brandContent.faq.length > 0 && (
								<div>
									{/* Same FAQ design as the homepage (SeoFooterContent.tsx). */}
									<h2 className="font-heading2 text-lg md:text-xl font-extrabold text-gray-900 mb-4 uppercase tracking-tight">{faqs}</h2>
									<div className="space-y-1">
										{brandContent.faq.map((item, i) => (
											<details key={i} className="group bg-white open:bg-gray-50 rounded-lg border border-gray-200 px-3 py-1.5 transition-colors">
												<summary className="flex items-center justify-between gap-4 cursor-pointer list-none marker:content-none [&::-webkit-details-marker]:hidden">
													<span className="text-sm font-semibold text-gray-900">{item.question}</span>
													<span className="flex-shrink-0 w-6 h-6 rounded-full border border-gray-300 flex items-center justify-center transition-colors group-open:bg-gray-900 group-open:border-gray-900">
														<ArrowUpRight size={14} strokeWidth={2} className="text-gray-500 rotate-180 rtl:scale-x-[-1] transition-transform duration-200 group-open:rotate-0 group-open:text-white" />
													</span>
												</summary>
												<p className="text-sm text-gray-500 leading-relaxed mt-1.5 pe-8">{item.answer}</p>
											</details>
										))}
									</div>
								</div>
							)}
						</div>
					)}
				</div>
			</div>

			{/* Mobile filter drawer */}
			{mobileFiltersOpen && (
				<div className="fixed inset-0 z-[300] lg:hidden">
					<div className="absolute inset-0 bg-black/40" onClick={() => setMobileFiltersOpen(false)} />
					<div className="absolute end-0 top-0 h-full w-72 bg-white shadow-xl flex flex-col">
						<div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
							<span className="font-bold text-gray-800">{t.filters}</span>
							<button onClick={() => setMobileFiltersOpen(false)} className="text-gray-400 hover:text-gray-700">
								<X size={20} />
							</button>
						</div>
						<div className="flex-1 overflow-y-auto px-5 py-4">
							<FilterSidebar
								facetGroups={facetGroups}
								filteredIds={filteredIds}
								activeFv={fv as string[]}
								onToggle={(id) => { toggleFacet(id); setMobileFiltersOpen(false); }}
								onClearAll={() => { clearAllFacets(); setMobileFiltersOpen(false); }}
								locale={locale}
							/>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}
