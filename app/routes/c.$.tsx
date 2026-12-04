import type { Route } from "./+types/c.$";
import { useSearchParams, redirect } from "react-router";
import { useState } from "react";
import { SlidersHorizontal, X, Check, ChevronDown } from "lucide-react";
import { graphqlRequest, edgeCached } from "workers/graphqlClient";
import ProductCard from "~/components/ProductCard";
import Breadcrumb, { type BreadcrumbItem } from "~/components/Breadcrumb";
import SortDropdown from "~/components/SortDropdown";
import Pagination from "~/components/Pagination";
import BrandNavBar from "~/components/BrandNavBar";
import {
  COLLECTION_PAGE_QUERY,
  COLLECTION_FACETS_QUERY,
  buildCollectionPath,
  type CollectionPageData,
  type CollectionPageFacetValue,
  type CollectionPageVariables,
  type CollectionFacetsData,
} from "~/graphql/collection";
import type { SortKey } from "~/graphql/product";
import { vendureImageUrl } from "~/components/VendureImage";
import { SITE_NAME, SITE_URL, cleanInternalLinks, withPagePrefix, withPageSuffix } from "~/lib/seo";
import { getLocaleFromPathname, localizePath, localeHomeUrl, stripLocalePrefix, hreflangTags, type Locale } from "~/lib/i18n";
import { SHOP_COPY, productCountLabel, sortFacetGroups } from "~/lib/shopCopy";
import { collectionIntro } from "~/lib/collectionIntro";

const PAGE_SIZE = 24;

// AI-translated (not yet reviewed by a native Arabic speaker) — fine as a
// starting point, but worth a marketing/native review pass before this is
// considered final customer-facing copy.
const COPY = {
  en: { breadcrumbHome: "Home", allIn: (name: string) => `All ${name}` },
  ar: { breadcrumbHome: "الرئيسية", allIn: (name: string) => `كل ${name}` },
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

function sortToInput(sort: SortKey): CollectionPageVariables["input"]["sort"] {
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
  facetCode: string;
  values: { id: string; name: string; count: number }[];
}

function groupFacets(facetValues: CollectionPageFacetValue[]): FacetGroup[] {
  const map = new Map<string, FacetGroup>();
  for (const { facetValue, count } of facetValues) {
    const { id: facetId, name: facetName, code: facetCode } = facetValue.facet;
    if (!map.has(facetId)) map.set(facetId, { facetId, facetName, facetCode: facetCode ?? "", values: [] });
    map.get(facetId)!.values.push({ id: facetValue.id, name: facetValue.name, count });
  }
  return sortFacetGroups([...map.values()]);
}

// Brand and category aren't offered as sidebar filters on collection pages:
// the brand dropdown and sub-category links above the grid already open real,
// crawlable pages for those (/brands/{brand}/{category}, sub-collections),
// which is better for shoppers and SEO than a filter URL Google is told to
// ignore. Matched by code or English name (older data uses "brand").
const LINKED_FACET = /^(brands?|categor(y|ies))$/i;
const isLinkedFacet = (g: FacetGroup) => LINKED_FACET.test(g.facetCode) || LINKED_FACET.test(g.facetName);

// The collection's brands, most products first (from the unfiltered facets).
function brandNamesByCount(facetValues: CollectionPageFacetValue[]): string[] {
  return facetValues
    .filter((f) => f.facetValue.facet.code === "brands")
    .sort((a, b) => b.count - a.count)
    .map((f) => f.facetValue.name);
}

// ── Meta ───────────────────────────────────────────────────────────────────

export function meta({ loaderData }: Route.MetaArgs) {
  const collection = loaderData?.collection;
  const locale = loaderData?.locale ?? "en";
  const name = collection?.name ?? (locale === "ar" ? "قسم" : "Collection");
  const customMetaTitle = collection?.customFields?.metaTitle?.trim();
  const baseTitle = customMetaTitle || `${name} - ${SITE_NAME}`;
  const page = loaderData?.page ?? 1;
  // Page 2+ list different products but would otherwise share page 1's exact title.
  const title = withPageSuffix(baseTitle, page, locale);
  // Admin meta description if set, else the best text available (see collectionIntro).
  const { meta: bestDescription } = collectionIntro({
    name,
    metaDescription: collection?.customFields?.metaDescription,
    descriptionHtml: collection?.description,
    brands: brandNamesByCount(loaderData?.allFacetValues ?? []),
    locale,
  });
  const description = withPagePrefix(bestDescription, page, locale);
  const canonicalUrl = loaderData?.canonicalUrl ?? "";
  const image = loaderData?.collectionImage ?? "";

  if (!collection) return [{ title }, { name: "robots", content: "noindex, follow" }];

  const canonicalPath = canonicalUrl ? stripLocalePrefix(new URL(canonicalUrl).pathname) : "";

  return [
    { title },
    ...(loaderData && loaderData.items.length === 0 && loaderData.fv.length === 0 ? [{ name: "robots", content: "noindex, follow" }] : []),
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
  // "*" is everything after /c/ (or /ar/c/) — e.g. "health-supplements/creatine".
  // Vendure collection slugs are globally unique, so only the last segment is
  // actually used to look the collection up; the rest of the path is purely for
  // a human/SEO-readable deep URL, canonicalized below via redirect.
  const path = params["*"] ?? "";
  const segments = path.split("/").filter(Boolean);
  const slug = segments[segments.length - 1] ?? "";
  const url = new URL(request.url);
  const locale = getLocaleFromPathname(url.pathname);
  const sort = (url.searchParams.get("sort") ?? "sales_desc") as SortKey;
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
  const fv = url.searchParams.get("fv")?.split(",").filter(Boolean) ?? [];

  const env = context.cloudflare.env;
  const vendureBase = (env.VENDURE_SHOP_API ?? "").replace(/\/shop-api\/?$/, "");

  const sortInput = sortToInput(sort);
  const input: CollectionPageVariables["input"] = {
    collectionSlug: slug,
    groupByProduct: false,
    take: PAGE_SIZE,
    skip: (page - 1) * PAGE_SIZE,
    ...(sortInput && { sort: sortInput }),
    ...(fv.length > 0 && { facetValueIds: fv, facetValueOperator: "OR" }),
  };

  // Fetch all facets without any active filters so the sidebar never collapses
  const facetsInput = { collectionSlug: slug, take: 0, groupByProduct: true };

  try {
    const [mainResult, facetsResult] = await Promise.allSettled([
      graphqlRequest<CollectionPageData, CollectionPageVariables>(env, COLLECTION_PAGE_QUERY, { slug, input }, edgeCached(request, 120)),
      graphqlRequest<CollectionFacetsData>(env, COLLECTION_FACETS_QUERY, { input: facetsInput }, edgeCached(request, 300)),
    ]);

    if (mainResult.status === "rejected") throw mainResult.reason;
    const { data } = mainResult.value;
    // Unknown collection slug: a real 404, not a 200 page with no products (a "soft 404"
    // that Search Console flags and that can get indexed as an empty page).
    if (!data.collection) throw new Response("Not Found", { status: 404 });

    // Canonicalize: if the visited path doesn't match the collection's real
    // ancestor chain, redirect to the correct deep URL (avoids duplicate-content
    // across multiple paths reaching the same collection). Locale-aware so an
    // /ar/c/... visit redirects to another /ar/c/... URL, never back to English.
    if (data.collection?.breadcrumbs?.length) {
      const canonicalPath = localizePath(buildCollectionPath(data.collection.breadcrumbs), locale);
      if (canonicalPath !== `${localizePath("/c/" + path, locale)}`) {
        throw redirect(`${canonicalPath}${url.search}`, 301);
      }
    }

    const allFacetValues = facetsResult.status === "fulfilled"
      ? facetsResult.value.data.search.facetValues
      : data.search.facetValues;

    // Sort/filter (?sort=, ?fv=) intentionally consolidate to the bare collection URL --
    // they're near-duplicate views of the same content. Pagination is different: page 2+
    // has genuinely distinct products, so canonicalizing it to page 1 (as this used to do
    // unconditionally) told search engines to ignore those products' only accessible URL.
    // Self-referencing with ?page=N for N>1 fixes that while leaving page 1 unchanged.
    const canonicalPath = data.collection ? localizePath(buildCollectionPath(data.collection.breadcrumbs), locale) : localizePath("/c/" + path, locale);
    const canonicalUrl = `${url.origin}${canonicalPath}${page > 1 ? `?page=${page}` : ""}`;
    // Social/structured-data image: the collection's own image, else the first product's
    // photo (so collections without a featured image still get a real preview), else the
    // admin banner.
    const firstItem = data.search.items[0];
    const imagePreview = data.collection?.featuredAsset?.preview ?? firstItem?.productVariantAsset?.preview ?? firstItem?.productAsset?.preview ?? null;
    const collectionImage = imagePreview
      ? vendureImageUrl(imagePreview, vendureBase, { preset: "xlarge", format: "jpg" })
      : (data.collection?.customFields?.banner?.source ?? null);

    return { ...data.search, collection: data.collection, sort, page, fv, vendureBase, allFacetValues, canonicalUrl, collectionImage, locale };
  } catch (e) {
    if (e instanceof Response) throw e;
    // API failure (rate-limited/timeout/unreachable): answer 503 + Retry-After so crawlers
    // retry, rather than a 200 with zero products that gets indexed as an empty page.
    console.error("[c.$] collection load failed:", e);
    throw new Response("Service Unavailable", { status: 503, headers: { "Retry-After": "120" } });
  }
}

// ── Filter sidebar ─────────────────────────────────────────────────────────

interface FilterSidebarProps {
  facetGroups: FacetGroup[];
  /** Every group, including ones not shown as filters -- so an active filter
   *  from an old URL (e.g. ?fv=<brand>) still shows a chip that can clear it. */
  chipGroups?: FacetGroup[];
  filteredIds: Set<string>;
  activeFv: string[];
  onToggle: (id: string) => void;
  onClearAll: () => void;
  locale: Locale;
}

function FilterSidebar({ facetGroups, chipGroups = facetGroups, filteredIds, activeFv, onToggle, onClearAll, locale }: FilterSidebarProps) {
  const t = SHOP_COPY[locale];
  // Collapsed by facetId — undefined/false means expanded, so every group
  // starts open without needing to seed this from facetGroups up front.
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
              const allValues = chipGroups.flatMap((g) => g.values);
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

// ── Page ───────────────────────────────────────────────────────────────────

export default function CollectionPage({ loaderData }: Route.ComponentProps) {
  const { totalItems, items, facetValues, allFacetValues, collection, sort, page, fv, vendureBase, canonicalUrl, collectionImage, locale } = loaderData;
  const t = SHOP_COPY[locale];
  const { breadcrumbHome, allIn } = COPY[locale];
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  // Short intro under the H1 (same idea as brand pages), so the page says what
  // it sells before the grid starts: best available text, generated from the
  // collection's own brands when nothing is written (see collectionIntro).
  const intro = collection
    ? collectionIntro({
        name: collection.name,
        metaDescription: collection.customFields?.metaDescription,
        descriptionHtml: collection.description,
        brands: brandNamesByCount(allFacetValues ?? []),
        locale,
      }).intro
    : null;
  const [introExpanded, setIntroExpanded] = useState(false);
  // Mobile only: clamp to two lines behind "Read more" so products stay near the
  // top of the screen. Desktop always shows it in full. CSS-only clamp, so the
  // full text is always in the HTML for crawlers.
  const introClampable = !!intro && intro.length > 120;

  const totalPages = Math.ceil(totalItems / PAGE_SIZE);
  // Build sidebar from the unfiltered facet list so nothing disappears on selection
  const allFacetGroups = groupFacets(allFacetValues ?? facetValues);
  const facetGroups = allFacetGroups.filter((g) => !isLinkedFacet(g));
  // Brand dropdown (links to the brand x category landing pages) + this collection's
  // sub-collections, shown just above the grid. No extra query: brands come from the
  // facets already fetched, children from the collection itself.
  const brandLinks = collection
    ? allFacetValues
        .filter((f) => f.facetValue.facet.code === "brands" && f.facetValue.code)
        .sort((a, b) => b.count - a.count)
        .map((f) => ({ key: f.facetValue.id, label: f.facetValue.name, href: `/brands/${f.facetValue.code}/${collection.slug}`, count: f.count }))
    : [];
  // A collection with sub-collections lists its own children. A leaf sub-collection
  // (e.g. Creatine Monohydrate) has none, so it shows its parent's row instead:
  // "All <parent>" first, then the siblings with the current page highlighted.
  // Shoppers can switch type in one click, and every leaf links up to its hub and
  // across to its siblings (the hub is the page meant to rank for the broad term).
  const parent = collection?.parent && collection.parent.name !== "__root_collection__" ? collection.parent : null;
  const childLinks = !collection
    ? []
    : collection.children.length > 0 || !parent
      ? collection.children.map((c) => ({ key: c.id, label: c.name, href: `${buildCollectionPath(collection.breadcrumbs)}/${c.slug}` }))
      : (() => {
          const parentPath = buildCollectionPath(collection.breadcrumbs.slice(0, -1));
          return [
            { key: `all-${parent.id}`, label: allIn(parent.name), href: parentPath },
            ...parent.children.map((c) => ({ key: c.id, label: c.name, href: `${parentPath}/${c.slug}`, active: c.id === collection.id })),
          ];
        })();
  // IDs present in the current filtered result — used to dim unavailable options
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

  // Build breadcrumb from Vendure's collection.breadcrumbs — each ancestor links to
  // its own deep path (built progressively from the same breadcrumb chain).
  const breadcrumbs: BreadcrumbItem[] = [{ label: breadcrumbHome, href: "/" }];
  if (collection?.breadcrumbs) {
    const realCrumbs = collection.breadcrumbs.filter((c) => c.name !== "__root_collection__");
    realCrumbs.forEach((crumb, i) => {
      breadcrumbs.push({
        label: crumb.name,
        href: i === realCrumbs.length - 1 ? undefined : `/c/${realCrumbs.slice(0, i + 1).map((c) => c.slug).join("/")}`,
      });
    });
  } else if (collection) {
    breadcrumbs.push({ label: collection.name });
  }

  // JSON-LD — BreadcrumbList mirrors the visual breadcrumb trail; CollectionPage +
  // ItemList give search engines/AI crawlers the collection's identity and a
  // sample of what it contains without needing to parse the product grid markup.
  const jsonLd = collection && [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbs.map((crumb, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: crumb.label,
        item: crumb.href ? `${SITE_URL}${localizePath(crumb.href, locale)}` : canonicalUrl,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: collection.name,
      url: canonicalUrl,
      ...(collectionImage && { image: collectionImage }),
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: totalItems,
        itemListElement: items.slice(0, 24).map((item, i) => {
          const preview = item.productVariantAsset?.preview ?? item.productAsset?.preview;
          return {
            "@type": "ListItem",
            position: i + 1,
            url: `${SITE_URL}${localizePath(`/products/${item.customProductVariantMappings?.slug || item.slug}`, locale)}`,
            name: item.productVariantName || item.productName,
            ...(preview && { image: vendureImageUrl(preview, vendureBase, { preset: "large", format: "jpg" }) }),
          };
        }),
      },
    },
  ];

  return (
    <div className="container mx-auto px-4 py-6">
      {jsonLd && jsonLd.map((schema, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />)}

      {/* ── Breadcrumb ── */}
      <div className="mb-4">
        <Breadcrumb items={breadcrumbs} />
      </div>

      {/* ── Collection header ── */}
      {collection && (
        <div className="mb-6">
          {collection.customFields?.banner?.source ? (
            <div className="w-full rounded overflow-hidden mb-4 bg-gray-100">
              <img
                src={collection.customFields.banner.source}
                alt={collection.name}
                className="w-full h-auto object-cover"
                loading="eager"
                fetchPriority="high"
              />
            </div>
          ) : null}
          <h1 className="text-2xl font-bold text-gray-900">{collection.name}</h1>
          {intro && (
            <div className="mt-1">
              <p className={`text-sm md:text-base text-gray-600 leading-relaxed ${introClampable && !introExpanded ? "line-clamp-2 md:line-clamp-none" : ""}`}>{intro}</p>
              {introClampable && !introExpanded && (
                <button type="button" onClick={() => setIntroExpanded(true)} className="md:hidden mt-1 text-sm font-semibold text-gray-900 underline underline-offset-2 hover:text-primary">
                  {locale === "ar" ? "اقرأ المزيد" : "Read more"}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Top bar ── */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <p className="text-sm text-gray-500">{productCountLabel(totalItems, locale)}</p>

        <div className="flex items-center gap-3">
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

          <SortDropdown options={getSortOptions(locale)} value={sort as SortKey} onChange={(v) => updateParam("sort", v)} />
        </div>
      </div>

      {/* ── Layout ── */}
      <div className="flex gap-6 items-start">
        {/* Desktop sidebar */}
        <aside className="hidden lg:block w-52 flex-shrink-0">
          <div className="text-sm font-semibold text-gray-800 mb-4">{t.filters}</div>
          <FilterSidebar
            facetGroups={facetGroups}
            chipGroups={allFacetGroups}
            filteredIds={filteredIds}
            activeFv={fv as string[]}
            onToggle={toggleFacet}
            onClearAll={clearAllFacets}
            locale={locale}
          />
        </aside>

        {/* Product grid */}
        <div className="flex-1 min-w-0">
          {(brandLinks.length > 0 || childLinks.length > 0) && <BrandNavBar brands={brandLinks} collections={childLinks} locale={locale} />}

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
        </div>
      </div>

      {/* ── Collection description ── page 1 only, so pages 2+ don't repeat the same
          long copy (near-duplicate content competing with page 1 for the same queries). */}
      {collection?.description && page === 1 && (
        <div className="mt-10 pt-6 border-t border-gray-100 max-w-3xl mx-auto prose prose-sm text-gray-500" dangerouslySetInnerHTML={{ __html: cleanInternalLinks(collection.description) }} />
      )}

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
                chipGroups={allFacetGroups}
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
