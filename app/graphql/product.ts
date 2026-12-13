import { graphql, type ResultOf } from "./graphql";

// ─── Product detail ──────────────────────────────────────────────────────────

export type HighlightValueType = "BOOLEAN" | "TEXT" | "NUMBER";

export interface HighlightGroup {
  label: string;
  sortOrder: number;
}

export interface HighlightTypeInfo {
  name?: string;
  label: string;
  valueType: HighlightValueType;
  unit: string | null;
  group: HighlightGroup | null;
}

export interface ProductHighlightValue {
  booleanValue: boolean;
  textValue: string | null;
  highlightType: HighlightTypeInfo;
}

export interface ProductDetailVariant {
  id: string;
  name: string;
  sku: string;
  price: number;
  priceWithTax: number;
  currencyCode: string;
  stockLevel: string;
  // Raw sellable quantity (stockOnHand - stockAllocated), ignoring trackInventory —
  // unlike stockLevel, this doesn't report untracked variants as always IN_STOCK.
  // Used for the Quick/Standard delivery estimate, not for cart purchasability
  // (isInStock() below still uses stockLevel, since untracked variants should
  // stay purchasable).
  stockQty: number;
  featuredAsset: { source: string; width: number; height: number; preview: string } | null;
  assets: { preview: string }[];
  customFields: { rrp: number | null; keyInfo: string | null; additionalInfo: string | null; slug: string | null; gtin12: string | null; sizeSpecifications: string | null } | null;
  options: { code: string; name: string; group: { code: string; name: string } }[];
  highlights: ProductHighlightValue[];
}

export interface RelatedProductVariant {
  id: string;
  name: string;
  priceWithTax: number;
  stockLevel: string;
  stockQty: number;
  featuredAsset: { id: string; preview: string } | null;
  customFields: { rrp: number | null; slug: string | null } | null;
}

export interface RelatedProduct {
  id: string;
  name: string;
  slug: string;
  featuredAsset: { id: string; preview: string } | null;
  variants: RelatedProductVariant[];
}

export interface ProductDetailItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  featuredAsset: { source: string; width: number; height: number; preview: string } | null;
  assets: { preview: string }[];
  customFields: {
    isFeatured: boolean | null;
    metaTitle: string | null;
    metaDescription: string | null;
    aiOverview: string | null;
    videoUrl: string | null;
    displayType: string | null;
    additionalInfo: string | null;
    disclaimer: string | null;
    salesCount: number | null;
    comparisonGroupId: string | null;
  } | null;
  variants: ProductDetailVariant[];
  facetValues: { name: string; code: string; facet: { name: string; code: string } }[];
  collections: { id: string; name: string; slug: string; breadcrumbs: { name: string; slug: string }[] }[];
}

export interface ProductDetailData {
  product: ProductDetailItem | null;
}

// Shared field selection so the "by product slug" and "by variant slug" lookups
// (below) can never drift apart.
const PRODUCT_DETAIL_FIELDS = `
  id
  name
  slug
  description
  featuredAsset { source width height preview }
  assets { preview }
  customFields {
    isFeatured
    metaTitle
    metaDescription
    aiOverview
    videoUrl
    displayType
    additionalInfo
    disclaimer
    salesCount
    comparisonGroupId
  }
  variants {
    id
    name
    sku
    price
    priceWithTax
    currencyCode
    stockLevel
    stockQty
    featuredAsset { source width height preview }
    assets { preview }
    customFields { rrp keyInfo additionalInfo slug gtin12 sizeSpecifications }
    options { code name group { code name } }
    highlights {
      booleanValue
      textValue
      highlightType { name label valueType unit group { label sortOrder } }
    }
  }
  facetValues { name code facet { name code } }
  collections { id name slug breadcrumbs { name slug } }
`;

// "You may also like" — real co-purchase recommendations. Deliberately NOT part of
// PRODUCT_DETAIL_FIELDS (the main product query every other SSR call waits on): run
// as its own lean query in parallel instead (lib/relatedProducts.ts). limit 16 so
// enough remain after the in-stock filter there (the field has no stock argument).
export interface RelatedProductsData {
  product: { relatedProducts: RelatedProduct[] } | null;
}
export const RELATED_PRODUCTS_QUERY = `
  query RelatedProducts($id: ID!) {
    product(id: $id) {
      relatedProducts(limit: 16) {
        id
        name
        slug
        featuredAsset { id preview }
        variants {
          id
          name
          priceWithTax
          stockLevel
          stockQty
          featuredAsset { id preview }
          customFields { rrp slug }
        }
      }
    }
  }
`;

export const PRODUCT_DETAIL_QUERY = `
  query ProductDetail($slug: String!) {
    product(slug: $slug) {
      ${PRODUCT_DETAIL_FIELDS}
    }
  }
`;

// Clean per-variant URLs (e.g. /products/whey-protein-chocolate-2kg) resolve via
// the variant's own slug rather than the product's — this is the fallback lookup
// used when $slug doesn't match a product directly.
export interface ProductDetailByVariantSlugData {
  productVariantBySlug: { id: string; product: ProductDetailItem } | null;
}

export const PRODUCT_DETAIL_BY_VARIANT_SLUG_QUERY = `
  query ProductDetailByVariantSlug($slug: String!) {
    productVariantBySlug(slug: $slug) {
      id
      product {
        ${PRODUCT_DETAIL_FIELDS}
      }
    }
  }
`;

export const GET_PRODUCTS = graphql(`
  query GetProducts($options: ProductListOptions) {
    products(options: $options) {
      totalItems
      items {
        id
        name
        slug
        featuredAsset {
          id
          preview
        }
      }
    }
  }
`);

export type ProductsResult = ResultOf<typeof GET_PRODUCTS>;
export type ProductItem = ProductsResult["products"]["items"][number];

// ─── Search / Top-selling ────────────────────────────────────────────────────
// Written as a plain string so gql.tada doesn't reject the custom plugin fields
// (inStock, customProductVariantMappings, sort.salesCount) that are not in the
// base Vendure schema snapshot. Re-run `npm run typecheck` after regenerating
// graphql-env.d.ts to optionally migrate to graphql().

export type SearchResultPrice =
  | { __typename: "PriceRange"; min: number; max: number }
  | { __typename: "SinglePrice"; value: number };

export interface SearchProductItem {
  productId: string;
  productVariantId: string;
  productName: string;
  productVariantName?: string;
  slug: string;
  description: string;
  inStock: boolean;
  productAsset: { id: string; preview: string } | null;
  productVariantAsset: { id: string; preview: string } | null;
  price: SearchResultPrice;
  customProductVariantMappings: {
    isOnSale: boolean;
    stockQty: number;
    discount: number;
    rrp: number | null;
    slug: string | null;
  } | null;
  customProductMappings: {
    variantCount: number;
    salesCount: number;
    avgRating: number | null;
    reviewCount: number | null;
    isBundle: boolean | null;
    soldCount30d: number | null;
    bestSellerRank: number | null;
    bestSellerCollection: string | null;
    bestSellerCollectionSlug: string | null;
  } | null;
}

export interface SearchProductsData {
  search: {
    totalItems: number;
    items: SearchProductItem[];
  };
}

// Adapts a `relatedProducts` result (core Product/variant fields) into the
// search-index item shape ProductCard/HomeTopSelling render. Badge data that
// only exists in the ES index (avgRating, soldCount30d, bestSellerRank) isn't
// available here — ProductCard already hides those badges when absent.
export function relatedProductToSearchItem(p: RelatedProduct): SearchProductItem | null {
  // First purchasable variant, so a product isn't dropped just because its first flavor sold out.
  const variant = p.variants.find((v) => v.stockLevel !== "OUT_OF_STOCK") ?? p.variants[0];
  if (!variant) return null;
  const rrp = variant.customFields?.rrp ?? null;
  const discount = rrp && rrp > variant.priceWithTax ? rrp - variant.priceWithTax : 0;
  return {
    productId: p.id,
    productVariantId: variant.id,
    productName: p.name,
    productVariantName: variant.name,
    slug: p.slug,
    description: "",
    inStock: variant.stockLevel !== "OUT_OF_STOCK",
    productAsset: p.featuredAsset,
    productVariantAsset: variant.featuredAsset,
    price: { __typename: "SinglePrice", value: variant.priceWithTax },
    customProductVariantMappings: {
      isOnSale: discount > 0,
      stockQty: variant.stockQty,
      discount,
      rrp,
      slug: variant.customFields?.slug ?? null,
    },
    customProductMappings: {
      variantCount: p.variants.length,
      salesCount: 0,
      avgRating: null,
      reviewCount: null,
      isBundle: null,
      soldCount30d: null,
      bestSellerRank: null,
      bestSellerCollection: null,
      bestSellerCollectionSlug: null,
    },
  };
}

// Adapts one queried ProductVariant (with its parent product) into the
// search-index item shape ProductCard renders. Unlike relatedProductToSearchItem
// above, there's no "pick the first variant" guess here — the blog admin chose
// this exact variant, so it's used as-is.
export function blogRelatedVariantToSearchItem(v: {
  id: string;
  name: string;
  priceWithTax: number;
  currencyCode: string;
  stockLevel: string;
  stockQty: number;
  featuredAsset: { id: string; preview: string } | null;
  customFields: { rrp: number | null; slug: string | null } | null;
  product: { id: string; name: string; slug: string; featuredAsset: { id: string; preview: string } | null };
}): SearchProductItem {
  const rrp = v.customFields?.rrp ?? null;
  const discount = rrp && rrp > v.priceWithTax ? rrp - v.priceWithTax : 0;
  return {
    productId: v.product.id,
    productVariantId: v.id,
    productName: v.product.name,
    productVariantName: v.name,
    slug: v.product.slug,
    description: "",
    inStock: v.stockLevel !== "OUT_OF_STOCK",
    productAsset: v.product.featuredAsset,
    productVariantAsset: v.featuredAsset,
    price: { __typename: "SinglePrice", value: v.priceWithTax },
    customProductVariantMappings: {
      isOnSale: discount > 0,
      stockQty: v.stockQty,
      discount,
      rrp,
      slug: v.customFields?.slug ?? null,
    },
    customProductMappings: {
      variantCount: 1,
      salesCount: 0,
      avgRating: null,
      reviewCount: null,
      isBundle: null,
      soldCount30d: null,
      bestSellerRank: null,
      bestSellerCollection: null,
      bestSellerCollectionSlug: null,
    },
  };
}

// Snapshot taken directly from the product detail page's own already-loaded
// product/variant data, for the "Recently Viewed" localStorage strip (see
// ~/lib/recentlyViewed) -- same rationale/shape as relatedProductToSearchItem.
export function productDetailToSearchItem(p: ProductDetailItem, variant: ProductDetailVariant): SearchProductItem {
  const rrp = variant.customFields?.rrp ?? null;
  const discount = rrp && rrp > variant.priceWithTax ? rrp - variant.priceWithTax : 0;
  return {
    productId: p.id,
    productVariantId: variant.id,
    productName: p.name,
    productVariantName: variant.name,
    slug: p.slug,
    description: "",
    inStock: variant.stockLevel !== "OUT_OF_STOCK",
    productAsset: p.featuredAsset ? { id: p.id, preview: p.featuredAsset.preview } : null,
    productVariantAsset: variant.featuredAsset ? { id: variant.id, preview: variant.featuredAsset.preview } : null,
    price: { __typename: "SinglePrice", value: variant.priceWithTax },
    customProductVariantMappings: {
      isOnSale: discount > 0,
      stockQty: variant.stockQty,
      discount,
      rrp,
      slug: variant.customFields?.slug ?? null,
    },
    customProductMappings: {
      variantCount: p.variants.length,
      salesCount: 0,
      avgRating: null,
      reviewCount: null,
      isBundle: null,
      soldCount30d: null,
      bestSellerRank: null,
      bestSellerCollection: null,
      bestSellerCollectionSlug: null,
    },
  };
}

export interface SearchTopSellingVariables {
  input: {
    take?: number;
    skip?: number;
    term?: string;
    collectionSlug?: string;
    collectionId?: string;
    groupByProduct?: boolean;
    inStock?: boolean;
    sort?: {
      salesCount?: "ASC" | "DESC";
      name?: "ASC" | "DESC";
      price?: "ASC" | "DESC";
      avgRating?: "ASC" | "DESC";
    };
  };
}

// ─── Search page ────────────────────────────────────────────────────────────

export interface SearchPageFacetValue {
  count: number;
  facetValue: { id: string; name: string; facet: { id: string; name: string } };
}

export interface SearchPageCollection {
  count: number;
  collection: { id: string; name: string; slug: string };
}

export interface SearchPageData {
  search: {
    totalItems: number;
    items: SearchProductItem[];
    facetValues: SearchPageFacetValue[];
    collections: SearchPageCollection[];
  };
}

export type SortKey = "default" | "sales_desc" | "name_asc" | "price_asc" | "price_desc" | "rating_desc";

export interface SearchPageVariables {
  input: {
    term?: string;
    groupByProduct?: boolean;
    take?: number;
    skip?: number;
    sort?: { salesCount?: "ASC" | "DESC"; name?: "ASC" | "DESC"; price?: "ASC" | "DESC"; avgRating?: "ASC" | "DESC" };
    facetValueIds?: string[];
    facetValueOperator?: "AND" | "OR";
    isOnSale?: boolean;
    isBundle?: boolean;
  };
}

export const SEARCH_PAGE_QUERY = `
  query SearchPage($input: SearchInput!) {
    search(input: $input) {
      totalItems
      items {
        productId
        productVariantId
        productName
        productVariantName
        slug
        description
        inStock
        productAsset { id preview }
        productVariantAsset { id preview }
        price {
          __typename
          ... on PriceRange { min max }
          ... on SinglePrice { value }
        }
        customProductVariantMappings { isOnSale stockQty discount rrp slug }
        customProductMappings { variantCount salesCount avgRating reviewCount isBundle soldCount30d bestSellerRank bestSellerCollection bestSellerCollectionSlug }
      }
      facetValues {
        count
        facetValue { id name facet { id name } }
      }
      collections {
        count
        collection { id name slug }
      }
    }
  }
`;

export const SEARCH_NEW_ARRIVALS = `
  query GetNewArrivals($input: SearchInput!) {
    search(input: $input) {
      totalItems
      items {
        productId
        productVariantId
        productName
        productVariantName
        slug
        description
        inStock
        productAsset {
          id
          preview
        }
        productVariantAsset {
          id
          preview
        }
        price {
          __typename
          ... on PriceRange {
            min
            max
          }
          ... on SinglePrice {
            value
          }
        }
        customProductVariantMappings {
          isOnSale
          stockQty
          discount
          rrp
          slug
        }
        customProductMappings { variantCount salesCount avgRating reviewCount isBundle soldCount30d bestSellerRank bestSellerCollection bestSellerCollectionSlug }
      }
    }
  }
`;

export const SEARCH_TOP_SELLING = `
  query GetTopSellingProducts($input: SearchInput!) {
    search(input: $input) {
      totalItems
      items {
        productId
        productVariantId
        productName
        productVariantName
        slug
        description
        inStock
        productAsset {
          id
          preview
        }
        productVariantAsset {
          id
          preview
        }
        price {
          __typename
          ... on PriceRange {
            min
            max
          }
          ... on SinglePrice {
            value
          }
        }
        customProductVariantMappings {
          isOnSale
          stockQty
          discount
          rrp
          slug
        }
        customProductMappings { variantCount salesCount avgRating reviewCount isBundle soldCount30d bestSellerRank bestSellerCollection bestSellerCollectionSlug }
      }
    }
  }
`;

// ─── Home best-sellers (lean search query) ───────────────────────────────────
// Only what a home best-seller card shows — image, title, price, link, add-to-cart
// — plus the product salesCount used to rank. Fetched as ~100 variant rows (see
// home.tsx), so no description or other unused fields.
export const SEARCH_HOME_BEST_SELLERS = `
  query HomeBestSellers($input: SearchInput!) {
    search(input: $input) {
      items {
        productId
        productVariantId
        productName
        productVariantName
        slug
        inStock
        productAsset { preview }
        productVariantAsset { preview }
        price {
          __typename
          ... on PriceRange { min max }
          ... on SinglePrice { value }
        }
        customProductVariantMappings { discount slug }
        customProductMappings { salesCount }
      }
    }
  }
`;

export interface HomeBestSellerItem {
  productId: string;
  productVariantId: string;
  productName: string;
  productVariantName: string | null;
  slug: string;
  inStock: boolean;
  productAsset: { preview: string } | null;
  productVariantAsset: { preview: string } | null;
  price: SearchResultPrice;
  customProductVariantMappings: { discount: number; slug: string | null } | null;
  customProductMappings: { salesCount: number } | null;
}

export interface HomeBestSellersData {
  search: { items: HomeBestSellerItem[] };
}

// Adapts the lean row into the SearchProductItem shape ProductCard renders;
// everything not fetched is left empty, so its badge simply doesn't show.
export function homeBestSellerToSearchItem(i: HomeBestSellerItem): SearchProductItem {
  return {
    productId: i.productId,
    productVariantId: i.productVariantId,
    productName: i.productName,
    productVariantName: i.productVariantName ?? undefined,
    slug: i.slug,
    description: "",
    inStock: i.inStock,
    productAsset: i.productAsset ? { id: i.productId, preview: i.productAsset.preview } : null,
    productVariantAsset: i.productVariantAsset ? { id: i.productVariantId, preview: i.productVariantAsset.preview } : null,
    price: i.price,
    customProductVariantMappings: { isOnSale: (i.customProductVariantMappings?.discount ?? 0) > 0, stockQty: 0, discount: i.customProductVariantMappings?.discount ?? 0, rrp: null, slug: i.customProductVariantMappings?.slug ?? null },
    customProductMappings: { variantCount: 0, salesCount: i.customProductMappings?.salesCount ?? 0, avgRating: null, reviewCount: null, isBundle: null, soldCount30d: null, bestSellerRank: null, bestSellerCollection: null, bestSellerCollectionSlug: null },
  };
}

// ─── Top sellers (dedicated endpoint — no ad-hoc ES query) ───────────────────

export interface TopSellerResult {
  productId: string;
  productVariantId: string;
  productName: string;
  productVariantName: string | null;
  slug: string;
  variantSlug: string | null;
  productAsset: { id: string; preview: string } | null;
  priceWithTax: { min: number; max: number };
  currencyCode: string;
  salesCount: number;
  inStock: boolean;
  stockQty: number;
}

export interface TopSellersData {
  topSellers: TopSellerResult[];
}

export interface TopSellersVariables {
  limit: number;
}

export const TOP_SELLERS_QUERY = `
  query TopSellers($limit: Int!) {
    topSellers(limit: $limit) {
      productId
      productVariantId
      productName
      productVariantName
      slug
      variantSlug
      productAsset { id preview }
      priceWithTax { min max }
      currencyCode
      salesCount
      inStock
      stockQty
    }
  }
`;

// The topSellers resolver only returns the product-level image (no
// productVariantAsset field exists on TopSellerResult), so a flavor/size
// variant's own photo can't come from that query — GET_PRODUCT_VARIANT_ASSETS
// backfills it in one batched follow-up request (by product id, not per item)
// that mapTopSellerToSearchItem below then merges in.
export interface ProductVariantAssetsData {
  products: {
    items: {
      id: string;
      variants: {
        id: string;
        name: string;
        priceWithTax: number;
        stockLevel: string;
        stockQty: number;
        featuredAsset: { preview: string } | null;
        customFields: { slug: string | null } | null;
      }[];
    }[];
  };
}

export interface ProductVariantAssetsVariables {
  ids: string[];
}

export const GET_PRODUCT_VARIANT_ASSETS = `
  query GetProductVariantAssets($ids: [String!]) {
    products(options: { filter: { id: { in: $ids } } }) {
      items {
        id
        variants {
          id
          name
          priceWithTax
          stockLevel
          stockQty
          featuredAsset { preview }
          customFields { slug }
        }
      }
    }
  }
`;

// Lean variants of GET_PRODUCT_VARIANT_ASSETS for callers that need just one
// thing per variant: its photo (trending cards) or its price (bundle savings).
export interface VariantPreviewsData {
  products: { items: { id: string; variants: { id: string; featuredAsset: { preview: string } | null }[] }[] };
}
export const GET_VARIANT_PREVIEWS = `
  query GetVariantPreviews($ids: [String!]) {
    products(options: { filter: { id: { in: $ids } } }) {
      items { id variants { id featuredAsset { preview } } }
    }
  }
`;

export interface VariantPricesData {
  products: { items: { id: string; variants: { id: string; priceWithTax: number; customFields: { slug: string | null } | null }[] }[] };
}
export const GET_VARIANT_PRICES = `
  query GetVariantPrices($ids: [String!]) {
    products(options: { filter: { id: { in: $ids } } }) {
      items { id variants { id priceWithTax customFields { slug } } }
    }
  }
`;

// Adapts the dedicated topSellers endpoint into the search-index item shape
// ProductCard/HomeTopSelling render, same rationale as relatedProductToSearchItem.
// variantAssetPreview comes from the GET_PRODUCT_VARIANT_ASSETS backfill above.
export function mapTopSellerToSearchItem(t: TopSellerResult, variantAssetPreview: string | null = null): SearchProductItem {
  return {
    productId: t.productId,
    productVariantId: t.productVariantId,
    productName: t.productName,
    productVariantName: t.productVariantName ?? undefined,
    slug: t.slug,
    description: "",
    inStock: t.inStock,
    productAsset: t.productAsset,
    productVariantAsset: variantAssetPreview ? { id: t.productVariantId, preview: variantAssetPreview } : null,
    price: { __typename: "PriceRange", min: t.priceWithTax.min, max: t.priceWithTax.max },
    customProductVariantMappings: { isOnSale: false, stockQty: t.stockQty, discount: 0, rrp: null, slug: t.variantSlug },
    customProductMappings: {
      variantCount: 0,
      salesCount: t.salesCount,
      avgRating: null,
      reviewCount: null,
      isBundle: null,
      soldCount30d: null,
      bestSellerRank: null,
      bestSellerCollection: null,
      bestSellerCollectionSlug: null,
    },
  };
}

// ─── Trending (real page-view tracking, distinct from topSellers' sales-based
// ranking) ─────────────────────────────────────────────────────────────────

export interface TrendingProductResult {
  productId: string;
  productVariantId: string;
  productName: string;
  productVariantName: string | null;
  slug: string;
  variantSlug: string | null;
  productAsset: { id: string; preview: string } | null;
  priceWithTax: { min: number; max: number };
  inStock: boolean;
  stockQty: number;
}

export interface TrendingProductsData {
  trendingProducts: TrendingProductResult[];
}

export interface TrendingProductsVariables {
  limit: number;
  days?: number;
  inStock?: boolean;
}

export const TRENDING_PRODUCTS_QUERY = `
  query TrendingProducts($limit: Int!, $days: Int, $inStock: Boolean) {
    trendingProducts(limit: $limit, days: $days, inStock: $inStock) {
      productId
      productVariantId
      productName
      productVariantName
      slug
      variantSlug
      productAsset { id preview }
      priceWithTax { min max }
      inStock
      stockQty
    }
  }
`;

export const RECORD_PRODUCT_VIEW_MUTATION = `
  mutation RecordProductView($productId: ID!) {
    recordProductView(productId: $productId)
  }
`;

// Same rationale/shape as mapTopSellerToSearchItem — trendingProducts only
// returns the product-level image, so a flavor/size variant's own photo still
// needs the same GET_PRODUCT_VARIANT_ASSETS backfill merged in by the caller.
export function mapTrendingToSearchItem(t: TrendingProductResult, variantAssetPreview: string | null = null): SearchProductItem {
  return {
    productId: t.productId,
    productVariantId: t.productVariantId,
    productName: t.productName,
    productVariantName: t.productVariantName ?? undefined,
    slug: t.slug,
    description: "",
    inStock: t.inStock,
    productAsset: t.productAsset,
    productVariantAsset: variantAssetPreview ? { id: t.productVariantId, preview: variantAssetPreview } : null,
    price: { __typename: "PriceRange", min: t.priceWithTax.min, max: t.priceWithTax.max },
    customProductVariantMappings: { isOnSale: false, stockQty: t.stockQty, discount: 0, rrp: null, slug: t.variantSlug },
    customProductMappings: {
      variantCount: 0,
      salesCount: 0,
      avgRating: null,
      reviewCount: null,
      isBundle: null,
      soldCount30d: null,
      bestSellerRank: null,
      bestSellerCollection: null,
      bestSellerCollectionSlug: null,
    },
  };
}

// ─── Reviews & Ratings ────────────────────────────────────────────────────────

export interface ReviewImage {
  id?: string;
  url: string;
  sortOrder?: number;
}

export interface ReviewItem {
  id: string;
  createdAt: string;
  rating: number;
  title: string | null;
  body: string;
  authorName: string;
  authorLocation: string | null;
  isVerifiedPurchase: boolean;
  helpfulCount: number;
  notHelpfulCount: number;
  languageCode: string;
  status?: string;
  myVote?: "HELPFUL" | "NOT_HELPFUL" | null;
  images: ReviewImage[];
}

export interface RatingDistribution { rating: number; count: number; }
export interface RatingHighlight { tag: string; count: number; sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE"; }
export interface LanguageSummary { languageCode: string; count: number; }
export interface AggregateRating { ratingValue: number; reviewCount: number; bestRating: number; worstRating: number; }

export interface ProductRatingSummary {
  averageRating: number;
  totalReviews: number;
  distribution: RatingDistribution[];
  highlights: RatingHighlight[];
  topPositiveReview: ReviewItem | null;
  topCriticalReview: ReviewItem | null;
  languageSummary: LanguageSummary[];
  aggregateRating: AggregateRating;
}

export interface ProductRatingSummaryData { productRatingSummaryBySlug: ProductRatingSummary | null; }
export interface ProductReviewsData { productReviewsBySlug: { totalItems: number; items: ReviewItem[] } | null; }
export interface GetProductReviewsData {
  productRatingSummaryBySlug: ProductRatingSummary | null;
  productReviewsBySlug: { totalItems: number; items: ReviewItem[] } | null;
}
export type ReviewSortOrder = "MOST_RELEVANT" | "NEWEST" | "HIGHEST_RATED" | "LOWEST_RATED" | "MOST_HELPFUL";
export interface SubmitReviewData { submitProductReview: { id: string; status: string } }
export interface VoteOnReviewData {
  voteOnReview: { id: string; helpfulCount: number; notHelpfulCount: number; myVote: "HELPFUL" | "NOT_HELPFUL" | null };
}

// ── Product detail page — single combined query (summary + first 5 reviews) ──
export const GET_PRODUCT_REVIEWS_QUERY = `
  query GetProductReviews($slug: String!, $sort: ReviewSortOrder) {
    productRatingSummaryBySlug(slug: $slug) {
      averageRating
      totalReviews
      distribution { rating count }
      highlights { tag count sentiment }
      languageSummary { languageCode count }
      aggregateRating { ratingValue reviewCount bestRating worstRating }
      topPositiveReview {
        id rating title body authorName authorLocation
        isVerifiedPurchase helpfulCount createdAt
        images { url }
      }
      topCriticalReview {
        id rating title body authorName authorLocation
        isVerifiedPurchase helpfulCount createdAt
      }
    }
    productReviewsBySlug(slug: $slug, options: { sort: $sort, take: 5 }) {
      totalItems
      items {
        id rating title body authorName authorLocation
        isVerifiedPurchase helpfulCount notHelpfulCount
        languageCode status myVote createdAt
        images { id url sortOrder }
      }
    }
  }
`;

// ── Reviews page — paginated with dynamic filters ─────────────────────────────
export const PRODUCT_RATING_SUMMARY_QUERY = `
  query ProductRatingSummaryBySlug($slug: String!) {
    productRatingSummaryBySlug(slug: $slug) {
      averageRating totalReviews
      distribution { rating count }
      highlights { tag count sentiment }
      languageSummary { languageCode count }
      aggregateRating { ratingValue reviewCount bestRating worstRating }
    }
  }
`;

export const PRODUCT_REVIEWS_QUERY = `
  query ProductReviewsBySlug(
    $slug: String! $take: Int $skip: Int $sort: ReviewSortOrder
    $ratingFilter: Int $languageCode: String $verifiedOnly: Boolean $withImagesOnly: Boolean
  ) {
    productReviewsBySlug(slug: $slug, options: {
      take: $take skip: $skip sort: $sort ratingFilter: $ratingFilter
      languageCode: $languageCode verifiedOnly: $verifiedOnly withImagesOnly: $withImagesOnly
    }) {
      totalItems
      items {
        id rating title body authorName authorLocation
        isVerifiedPurchase helpfulCount notHelpfulCount
        languageCode status myVote createdAt
        images { id url sortOrder }
      }
    }
  }
`;

export const SUBMIT_REVIEW_MUTATION = `
  mutation SubmitProductReview($input: SubmitProductReviewInput!) {
    submitProductReview(input: $input) {
      id rating title body authorName authorLocation isVerifiedPurchase languageCode status createdAt
      images { id url sortOrder }
    }
  }
`;

export const VOTE_ON_REVIEW_MUTATION = `
  mutation VoteOnReview($reviewId: ID!, $vote: ReviewVoteType!) {
    voteOnReview(reviewId: $reviewId, vote: $vote) { id helpfulCount notHelpfulCount myVote }
  }
`;

// ─── Variant Rankings ─────────────────────────────────────────────────────────

export interface VariantRanking {
  rank: number;
  collectionName: string;
  collectionSlug: string;
}

export interface VariantRankingsData {
  variantRankings: VariantRanking[];
}

export const VARIANT_RANKINGS_QUERY = `
  query VariantRankings($variantId: ID!) {
    variantRankings(variantId: $variantId) {
      rank
      collectionName
      collectionSlug
    }
  }
`;

// ─── Comparison table ─────────────────────────────────────────────────────────

export interface ComparisonGroupVariant {
  id: string;
  name: string;
  featuredAsset: { preview: string } | null;
  options: { name: string; group: { name: string } }[];
  priceWithTax: number;
  currencyCode: string;
  customFields: { slug: string | null; sizeSpecifications: string | null } | null;
}

export interface ComparisonGroupProduct {
  id: string;
  name: string;
  slug: string;
  featuredAsset: { preview: string } | null;
  variants: ComparisonGroupVariant[];
}

export interface ProductsByComparisonGroupData {
  productsByComparisonGroup: ComparisonGroupProduct[];
}

export const PRODUCTS_BY_COMPARISON_GROUP_QUERY = `
  query ProductsByComparisonGroup($groupId: String!, $take: Int) {
    productsByComparisonGroup(groupId: $groupId, take: $take) {
      id
      name
      slug
      featuredAsset { preview }
      variants { id name featuredAsset { preview } options { name group { name } } priceWithTax currencyCode customFields { slug sizeSpecifications } }
    }
  }
`;

// Picks the variant on `product` whose option (in any group, e.g. "Flavor")
// matches `optionName` (case-insensitive) — so a cross-product comparison
// compares like-for-like (Chocolate vs Chocolate), not an arbitrary variant.
// Falls back to the first variant when there's no match or nothing to match.
export function pickMatchingVariant(product: ComparisonGroupProduct, optionName: string | null): ComparisonGroupVariant | null {
  if (optionName) {
    const match = product.variants.find((v) => v.options.some((o) => o.name.toLowerCase() === optionName.toLowerCase()));
    if (match) return match;
  }
  return product.variants[0] ?? null;
}

// One entry per comparable product, already resolved down to the one variant
// being compared (via pickMatchingVariant) — this is what the table component
// and its "add product to compare" search work with.
export interface ComparisonProductEntry {
  id: string;
  name: string;
  slug: string;
  featuredAsset: { preview: string } | null;
  variantId: string;
  variantName: string;
  // The compared variant's own asset — preferred over the product-level
  // featuredAsset above wherever a specific variant is what's shown (e.g. a
  // "Chocolate" comparison entry should show the chocolate tub, not whatever
  // the product's default/first-variant image happens to be).
  variantFeaturedAsset: { preview: string } | null;
  // The variant's own clean URL slug (e.g. "whey-protein-chocolate-2kg") — falls
  // back to the bare product slug when unset, same convention as elsewhere.
  variantSlug: string | null;
  price: number;
  currencyCode: string;
  // Null when the variant's sizeSpecifications has no "N servings" text.
  pricePerServing: number | null;
  servings: number | null;
}

export interface ComparisonHighlightType {
  id: string;
  label: string;
  valueType: HighlightValueType;
  unit: string | null;
  sortOrder: number;
  group: { id: string; label: string; sortOrder: number } | null;
}

// No highlightType here — rows[].highlights is index-aligned with the table-level
// highlightTypes array (the backend builds it via orderedTypes.map(...)), so a
// separate lookup per cell would be redundant payload.
export interface ComparisonHighlightValue {
  booleanValue: boolean | null;
  textValue: string | null;
}

export interface ComparisonRow {
  variantId: string;
  productId: string;
  highlights: ComparisonHighlightValue[];
}

export interface ComparisonTableData {
  compareVariantHighlights: {
    highlightTypes: ComparisonHighlightType[];
    rows: ComparisonRow[];
  };
}

export const COMPARE_VARIANT_HIGHLIGHTS_QUERY = `
  query CompareVariantHighlights($variants: [ShopVariantComparisonInput!]!) {
    compareVariantHighlights(variants: $variants) {
      highlightTypes {
        id
        label
        valueType
        unit
        sortOrder
        group { id label sortOrder }
      }
      rows {
        variantId
        productId
        highlights { booleanValue textValue }
      }
    }
  }
`;
