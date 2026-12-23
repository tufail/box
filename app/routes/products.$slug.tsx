import type { Route } from "./+types/products.$slug";
import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useFetcher, useLocation, useParams, redirect, type ShouldRevalidateFunctionArgs } from "react-router";
import { useSession } from "~/context/SessionContext";
import Link from "~/components/LocaleLink";
import { useCart } from "~/context/CartContext";
import { Heart, Share2, CheckCircle, XCircle, Minus, Plus, ChevronLeft, ChevronRight, Link2, Star, TrendingUp, ThumbsUp, ThumbsDown, BadgeCheck, ImagePlus, ChevronDown, Maximize2, X, Truck, CreditCard, RotateCcw, Clock } from "lucide-react";
import { graphqlRequest, edgeCached } from "workers/graphqlClient";
import Breadcrumb, { type BreadcrumbItem } from "~/components/Breadcrumb";
import HomeTopSelling from "~/components/HomeTopSelling";
import ProductBundleOffers from "~/components/ProductBundleOffers";
import SortDropdown from "~/components/SortDropdown";
import ProductHighlights from "~/components/ProductHighlights";
import ProductComparisonTable from "~/components/ProductComparisonTable";
import ProductQA from "~/components/ProductQA";
import BackInStockForm from "~/components/BackInStockForm";
import RecentlyViewed from "~/components/RecentlyViewed";
import { loadRelatedProducts } from "~/lib/relatedProducts";
import { recordRecentlyViewed } from "~/lib/recentlyViewed";
import { PRODUCT_DETAIL_QUERY, PRODUCT_DETAIL_BY_VARIANT_SLUG_QUERY, SEARCH_TOP_SELLING, PRODUCT_RATING_SUMMARY_QUERY, PRODUCT_REVIEWS_QUERY, productDetailToSearchItem, type ProductDetailData, type ProductDetailByVariantSlugData, type ProductDetailItem, type ProductDetailVariant, type SearchProductItem, type SearchProductsData, type SearchTopSellingVariables, type ProductRatingSummaryData, type ProductRatingSummary, type ProductReviewsData, type ReviewItem, type ReviewSortOrder, type VariantRanking } from "~/graphql/product";
import { PRODUCT_QUESTIONS_QUERY, type ProductQuestionsData, type ProductQuestionItem } from "~/graphql/question";
import VendureImage, { vendureImageUrl } from "~/components/VendureImage";
import type { AddToCartResult, AddToCartOrderResult, InsufficientStockError } from "~/graphql/order";
import { getAddToCartErrorMessage } from "~/graphql/order";
import type { SubscriptionPlan } from "~/graphql/subscription";
import { useNotification } from "~/context/NotificationContext";
import { useWishlist, type WishlistItem } from "~/context/WishlistContext";
import { SITE_NAME, SITE_URL } from "~/lib/seo";
import { getLocaleFromPathname, localizePath, stripLocalePrefix, hreflangTags, type Locale } from "~/lib/i18n";
import { hasParentPage as productHasParentPage } from "~/lib/sitemapProductGroups";
import { WriteReviewModal, AllReviewsModal, NO_REVIEW_FILTERS, type ReviewFilters } from "~/components/ProductReviewModals";
import { LEGACY_PRODUCT_SLUG_REDIRECTS, legacyPrefixCandidates } from "~/lib/legacyProductSlugs";
import { buildCollectionPath } from "~/graphql/collection";
import { formatPrice as formatCurrency } from "~/lib/currency";
import { parseServings } from "~/lib/shopCopy";
import DeliveryEstimate from "~/components/DeliveryEstimate";
import type { BannerItem } from "~/graphql/banner";

const WHATSAPP_NUMBER = "+97470157900"; // replace with business WhatsApp number (country code + number, no +)

// Fixed order matching PDP_COPY's trustBadges() output: delivery, delivery speed, payment, returns.
const TRUST_BADGE_ICONS = [Truck, Clock, CreditCard, RotateCcw];

// AI-translated (not yet reviewed by a native Arabic speaker) — fine as a
// starting point, but worth a marketing/native review pass before this is
// considered final customer-facing copy.
const PDP_COPY = {
	en: {
		previousImage: "Previous image",
		nextImage: "Next image",
		scrollThumbnailsPrev: "Scroll thumbnails left",
		scrollThumbnailsNext: "Scroll thumbnails right",
		goToImage: (n: number) => `Go to image ${n}`,
		viewFullScreen: "View full screen",
		removeFromWishlist: "Remove from wishlist",
		addToWishlist: "Add to wishlist",
		share: "Share",
		copied: "Copied!",
		copyLink: "Copy Link",
		close: "Close",
		tabDescription: "Description",
		tabDisclaimer: "Health Notes",
		tabQA: "Q & A",
		noDescription: "No description available for this product.",
		noDisclaimer: "No disclaimer available for this product.",
		noQA: "No questions have been asked about this product yet.",
		inStock: "In stock",
		outOfStock: "Out of stock",
		sku: "SKU",
		soldLast30Days: (n: string) => `${n}+ sold in last 30 days`,
		productHighlights: "Product Highlights",
		productRankings: "Product rankings:",
		rankIn: (rank: number) => `#${rank} in`,
		decrease: "Decrease",
		increase: "Increase",
		adding: "Adding...",
		addedToCart: "Added to Cart ✓",
		failedTryAgain: "Failed - try again",
		addToCart: "Add to Cart",
		selectAnOption: "Select an option",
		fromPrice: (p: string) => `From ${p}`,
		quickDelivery: "Same day delivery",
		percentOff: (n: number) => `${n}% Off`,
		perServing: (price: string) => `${price}/serving`,
		moreFrom: "More from",
		whatsappEnquiry: "WhatsApp Enquiry",
		orderByWhatsapp: "Order by WhatsApp",
		whatsappOrderMessage: (name: string, qty: number, price: string, url: string) => `Hi, I'd like to order:\n\n*${name}*\nQuantity: ${qty}${price ? `\nPrice: ${price}` : ""}\n\n${url}`,
		trustBadges: (express: boolean, freeShippingAmount: string) => [{ title: "Free Delivery in Doha", subtitle: `Orders over QAR ${freeShippingAmount}` }, express ? { title: "Same day delivery", subtitle: "Within 2 hours" } : { title: "Standard delivery", subtitle: "2-6 business days" }, { title: "Secure payment", subtitle: "Cards & COD" }, { title: "Easy returns", subtitle: "Within 7 days" }],
		productVideo: "Product Video",
		youMay: "You May",
		alsoLike: "also like",
		verified: "Verified",
		customerPhotoAlt: "Customer photo",
		helpfulQuestion: "Helpful?",
		helpfulSuffix: "helpful",
		seeCustomerReviews: "See customer reviews",
		customerReviews: "Customer Reviews",
		noOneReviewedYet: "Looks like no one reviewed this product yet.",
		writeAReview: "Write a Review",
		filter: "Filter",
		verifiedOnly: "Verified only",
		withPhotos: "With photos",
		noReviewsYet: "No reviews yet.",
		moreReviews: (n: string) => `More Reviews (${n})`,
		reviews: "reviews",
		reviewsCap: "Reviews",
		starsOutOf5: (n: number) => `${n} out of 5 stars`,
		ratingSummary: "Rating summary",
		customerReviewsAria: "Customer reviews",
		sortMostRelevant: "Most Relevant",
		sortNewest: "Newest",
		sortHighestRated: "Highest Rated",
		sortLowestRated: "Lowest Rated",
		sortMostHelpful: "Most Helpful",
		selectFrequency: "Select Frequency:",
		subscribeAndSave: "Subscribe & Save",
		saveAmount: (amount: string) => `Save ${amount}`,
		deliverEvery: "Deliver Every",
		recommended: "(recommended)",
		skipModifyCancel: "Price locked. Cancel anytime. Paid by credit card (Visa, Mastercard, AMEX).",
		subscribeNow: "Subscribe",
		oneTimePurchase: "One-Time Purchase",
		freeTrialDays: (n: number) => `Includes a ${n}-day free trial`,
	},
	ar: {
		previousImage: "الصورة السابقة",
		nextImage: "الصورة التالية",
		scrollThumbnailsPrev: "تمرير الصور المصغرة لليسار",
		scrollThumbnailsNext: "تمرير الصور المصغرة لليمين",
		goToImage: (n: number) => `الانتقال إلى الصورة ${n}`,
		viewFullScreen: "عرض بملء الشاشة",
		removeFromWishlist: "إزالة من المفضلة",
		addToWishlist: "إضافة إلى المفضلة",
		share: "مشاركة",
		copied: "تم النسخ!",
		copyLink: "نسخ الرابط",
		close: "إغلاق",
		tabDescription: "الوصف",
		tabDisclaimer: "ملاحظات صحية",
		tabQA: "الأسئلة والأجوبة",
		noDescription: "لا يوجد وصف متاح لهذا المنتج.",
		noDisclaimer: "لا يوجد إخلاء مسؤولية متاح لهذا المنتج.",
		noQA: "لم يتم طرح أي أسئلة حول هذا المنتج بعد.",
		inStock: "متوفر",
		outOfStock: "غير متوفر",
		sku: "رمز المنتج",
		soldLast30Days: (n: string) => `تم بيع ${n}+ خلال آخر 30 يومًا`,
		productHighlights: "أبرز مميزات المنتج",
		productRankings: "تصنيفات المنتج:",
		rankIn: (rank: number) => `#${rank} في`,
		decrease: "إنقاص",
		increase: "زيادة",
		adding: "جارٍ الإضافة...",
		addedToCart: "تمت الإضافة إلى السلة ✓",
		failedTryAgain: "فشلت العملية - حاول مرة أخرى",
		addToCart: "أضف إلى السلة",
		selectAnOption: "اختر أحد الخيارات",
		fromPrice: (p: string) => `ابتداءً من ${p}`,
		quickDelivery: "توصيل في نفس اليوم",
		percentOff: (n: number) => `خصم ${n}%`,
		perServing: (price: string) => `${price}/حصة`,
		moreFrom: "المزيد من",
		whatsappEnquiry: "استفسار عبر واتساب",
		orderByWhatsapp: "اطلب عبر واتساب",
		whatsappOrderMessage: (name: string, qty: number, price: string, url: string) => `مرحبًا، أود طلب:\n\n*${name}*\nالكمية: ${qty}${price ? `\nالسعر: ${price}` : ""}\n\n${url}`,
		trustBadges: (express: boolean, freeShippingAmount: string) => [{ title: "توصيل مجاني في الدوحة", subtitle: `طلبات فوق QAR ${freeShippingAmount}` }, express ? { title: "توصيل في نفس اليوم", subtitle: "خلال ساعتين" } : { title: "توصيل قياسي", subtitle: "2-6 أيام عمل" }, { title: "دفع آمن", subtitle: "بطاقات أو عند الاستلام" }, { title: "إرجاع سهل", subtitle: "خلال 7 أيام" }],
		productVideo: "فيديو المنتج",
		youMay: "قد",
		alsoLike: "يعجبك أيضًا",
		verified: "موثّق",
		customerPhotoAlt: "صورة من العميل",
		helpfulQuestion: "مفيد؟",
		helpfulSuffix: "مفيد",
		seeCustomerReviews: "عرض تقييمات العملاء",
		customerReviews: "تقييمات العملاء",
		noOneReviewedYet: "يبدو أنه لم يقم أحد بتقييم هذا المنتج بعد.",
		writeAReview: "أضف تقييمًا",
		filter: "تصفية",
		verifiedOnly: "الموثّقة فقط",
		withPhotos: "مع صور",
		noReviewsYet: "لا توجد تقييمات بعد.",
		moreReviews: (n: string) => `المزيد من التقييمات (${n})`,
		reviews: "تقييمات",
		reviewsCap: "تقييمات",
		starsOutOf5: (n: number) => `${n} من 5 نجوم`,
		ratingSummary: "ملخص التقييمات",
		customerReviewsAria: "تقييمات العملاء",
		sortMostRelevant: "الأكثر صلة",
		sortNewest: "الأحدث",
		sortHighestRated: "الأعلى تقييمًا",
		sortLowestRated: "الأقل تقييمًا",
		sortMostHelpful: "الأكثر فائدة",
		selectFrequency: "اختر عدد مرات التوصيل:",
		subscribeAndSave: "اشترك ووفّر",
		saveAmount: (amount: string) => `وفّر ${amount}`,
		deliverEvery: "التوصيل كل",
		recommended: "(موصى به)",
		skipModifyCancel: "السعر ثابت. يمكنك الإلغاء في أي وقت. الدفع ببطاقة ائتمان (فيزا، ماستركارد، أمريكان إكسبريس).",
		subscribeNow: "اشترك",
		oneTimePurchase: "شراء لمرة واحدة",
		freeTrialDays: (n: number) => `يشمل تجربة مجانية لمدة ${n} يومًا`,
	},
} as const;

// ── Helpers ────────────────────────────────────────────────────────────────

function resolveImage(preview: string, vendureBase: string) {
	// The local dev backend (running on Windows) sometimes returns asset preview
	// paths with backslashes (a Node path.join artifact on that OS) — normalized
	// defensively here regardless of environment, since a malformed image URL in
	// JSON-LD/og:image silently breaks rich results either way.
	const normalized = preview.replace(/\\/g, "/");
	return normalized.startsWith("http") ? normalized : `${vendureBase}${normalized}`;
}

function isInStock(stockLevel: string) {
	if (stockLevel === "OUT_OF_STOCK") return false;
	const n = Number(stockLevel);
	return isNaN(n) ? stockLevel !== "OUT_OF_STOCK" : n > 0;
}

// Was inlined inside Gallery when the share dropdown lived there; moved here
// (module scope) once the Wishlist/Share row moved below the Add to Cart
// button, so the social-icon SVG paths aren't duplicated between the two.
function buildShareLinks(shareUrl: string, name: string) {
	return [
		{
			label: "WhatsApp",
			href: `https://wa.me/?text=${encodeURIComponent(shareUrl)}`,
			color: "text-green-600 hover:bg-green-50",
			icon: (
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 flex-shrink-0">
					<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
				</svg>
			),
		},
		{
			label: "Facebook",
			href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
			color: "text-blue-600 hover:bg-blue-50",
			icon: (
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 flex-shrink-0">
					<path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
				</svg>
			),
		},
		{
			label: "X (Twitter)",
			href: `https://x.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(name)}`,
			color: "text-gray-900 hover:bg-gray-50",
			icon: (
				<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 flex-shrink-0">
					<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.748l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
				</svg>
			),
		},
	];
}

const isSizeGroup = (code: string) => /size/i.test(code);

// Grams (or ml) per unit, so sizes in different units compare correctly (450g < 1lb < 1.8kg).
const SIZE_UNIT_FACTOR: Record<string, number> = { lb: 453.592, lbs: 453.592, kg: 1000, g: 1, oz: 28.3495, ml: 1, l: 1000 };

/** Numeric magnitude of a size option ("5lbs", "1.8 kg", "30 Servings"), or null if none. */
function sizeMagnitude(value: string): number | null {
	const m = value.match(/(\d+(?:[.,]\d+)?)\s*(lbs?|kg|g|oz|ml|l)?\b/i);
	if (!m) return null;
	const n = Number(m[1].replace(",", "."));
	return n * (m[2] ? (SIZE_UNIT_FACTOR[m[2].toLowerCase()] ?? 1) : 1);
}

/** Smallest to largest size; values without a number keep their order, after the rest. */
function compareSizes(a: string, b: string): number {
	const ma = sizeMagnitude(a);
	const mb = sizeMagnitude(b);
	if (ma === null || mb === null) return ma === null ? (mb === null ? 0 : 1) : -1;
	return ma - mb;
}

function getOptionGroups(variants: ProductDetailVariant[]) {
	const map = new Map<string, { label: string; values: string[] }>();
	for (const v of variants) {
		for (const opt of v.options) {
			const gCode = opt.group.code;
			if (!map.has(gCode)) map.set(gCode, { label: opt.group.name, values: [] });
			if (!map.get(gCode)!.values.includes(opt.name)) map.get(gCode)!.values.push(opt.name);
		}
	}
	// Size (Package Size) always first, its values smallest to largest; then the other groups
	// (e.g. Flavour) in their original order.
	return [...map.entries()]
		.map(([code, { label, values }]) => ({ code, label, values: isSizeGroup(code) ? [...values].sort(compareSizes) : values }))
		.sort((a, b) => Number(isSizeGroup(b.code)) - Number(isSizeGroup(a.code)));
}

function findVariant(variants: ProductDetailVariant[], selected: Record<string, string>) {
	return variants.find((v) => v.options.every((opt) => selected[opt.group.code] === opt.name)) ?? null;
}

// The variant a click on `value` (in `groupCode`) leads to: the exact combination with the
// other current selections if it exists, otherwise the closest variant carrying that value
// (most other options in common, in-stock first). Without the fallback, products whose
// option groups don't form a full grid (e.g. Strawberry Swirl only in 5lbs, Chocolate PB
// only in 1lb) left every other pill unclickable. Callers then adopt the variant's own
// options, so the other groups switch along with it.
function findVariantForValue(variants: ProductDetailVariant[], selected: Record<string, string>, groupCode: string, value: string) {
	const withValue = variants.filter((v) => v.options.some((o) => o.group.code === groupCode && o.name === value));
	const exact = withValue.find((v) => v.options.every((o) => o.group.code === groupCode || selected[o.group.code] === o.name));
	if (exact) return exact;
	let best: ProductDetailVariant | null = null;
	let bestScore = -1;
	for (const v of withValue) {
		const shared = v.options.filter((o) => o.group.code !== groupCode && selected[o.group.code] === o.name).length;
		const score = shared * 2 + (isInStock(v.stockLevel) ? 1 : 0);
		if (score > bestScore) {
			best = v;
			bestScore = score;
		}
	}
	return best;
}

// For the primary (first) option group: the variant a pill leads to, preferring one that can
// actually be bought. The exact combination if it's in stock, otherwise the in-stock variant
// sharing the most other selections, otherwise whatever findVariantForValue picks.
function findPrimaryVariantForValue(variants: ProductDetailVariant[], selected: Record<string, string>, groupCode: string, value: string) {
	const withValue = variants.filter((v) => v.options.some((o) => o.group.code === groupCode && o.name === value));
	const shared = (v: ProductDetailVariant) => v.options.filter((o) => o.group.code !== groupCode && selected[o.group.code] === o.name).length;
	const inStock = withValue.filter((v) => isInStock(v.stockLevel)).sort((a, b) => shared(b) - shared(a));
	return inStock[0] ?? findVariantForValue(variants, selected, groupCode, value);
}

// The variant for `value` combined with the current selections in every other group,
// or null when that combination doesn't exist (e.g. Banana Milkshake only comes in 2kg
// and 825g is selected). Pills use this for their state and price, so they always
// describe the size/flavour the shopper has picked, never some other combination.
// A group with nothing selected yet (bare product URL) matches any value; among those,
// an in-stock variant is preferred so the pill's state reflects whether the value is buyable.
function findExactVariantForValue(variants: ProductDetailVariant[], selected: Record<string, string>, groupCode: string, value: string) {
	const matches = variants.filter((v) => v.options.some((o) => o.group.code === groupCode && o.name === value) && v.options.every((o) => o.group.code === groupCode || selected[o.group.code] === undefined || selected[o.group.code] === o.name));
	return matches.find((v) => isInStock(v.stockLevel)) ?? matches[0] ?? null;
}

function groupHasPriceVariation(variants: ProductDetailVariant[], selected: Record<string, string>, groupCode: string, values: string[]) {
	// With another group still unselected (bare product URL), a pill's price would be some
	// arbitrary combination's -- show none until the shopper has picked.
	const otherGroups = new Set(variants.flatMap((v) => v.options.map((o) => o.group.code)).filter((c) => c !== groupCode));
	if ([...otherGroups].some((c) => selected[c] === undefined)) return false;
	const prices = values.map((v) => findExactVariantForValue(variants, selected, groupCode, v)?.price).filter((p): p is number => p !== undefined);
	return new Set(prices).size > 1;
}

// Variant.name is already a complete, well-formed title (e.g. "Dymatize ISO100
// ... - 5 lbs Cookies & Cream - 74 Servings") — used as-is rather than
// recombined with product.name. Only whitespace artifacts from the backend
// (e.g. a stray tab before "75 Servings") are normalized here.
function variantDisplayTitle(variant: ProductDetailVariant | null) {
	return variant?.name ? variant.name.replace(/\s+/g, " ").trim() : null;
}

// Renders a plan's interval as a human-readable "Deliver Every" label, e.g.
// intervalCount=2, interval=WEEKLY -> "2 weeks" / "أسبوعين".
function intervalLabel(plan: SubscriptionPlan, locale: "en" | "ar") {
	const n = plan.intervalCount;
	const unitsEn: Record<SubscriptionPlan["interval"], [string, string]> = {
		DAILY: ["day", "days"],
		WEEKLY: ["week", "weeks"],
		BIWEEKLY: ["2 weeks", "2 weeks"],
		MONTHLY: ["month", "months"],
		QUARTERLY: ["quarter", "quarters"],
		SEMI_ANNUAL: ["6 months", "6 months"],
		ANNUAL: ["year", "years"],
	};
	const unitsAr: Record<SubscriptionPlan["interval"], string> = {
		DAILY: "يوم",
		WEEKLY: "أسبوع",
		BIWEEKLY: "أسبوعين",
		MONTHLY: "شهر",
		QUARTERLY: "ربع سنة",
		SEMI_ANNUAL: "6 أشهر",
		ANNUAL: "سنة",
	};
	if (locale === "ar") {
		return n > 1 && plan.interval !== "BIWEEKLY" ? `${n} ${unitsAr[plan.interval]}` : unitsAr[plan.interval];
	}
	const [singular, plural] = unitsEn[plan.interval];
	if (plan.interval === "BIWEEKLY" || plan.interval === "SEMI_ANNUAL") return plural;
	return n > 1 ? `${n} ${plural}` : singular;
}

// Custom "Deliver Every" plan picker — replaces a native <select> (which can't be
// fully styled, especially its options popup) with the same accessible, keyboard-
// navigable, click-outside-to-close pattern already used by SortDropdown, just
// with trigger/list markup that fits inline inside the stone-100 box instead of
// SortDropdown's standalone pill button.
function PlanFrequencySelect({ plans, value, onChange, disabled, locale, recommendedLabel }: { plans: SubscriptionPlan[]; value: string | null; onChange: (id: string) => void; disabled: boolean; locale: "en" | "ar"; recommendedLabel: string }) {
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

	useEffect(() => {
		function handleClick(e: MouseEvent) {
			if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
		}
		document.addEventListener("mousedown", handleClick);
		return () => document.removeEventListener("mousedown", handleClick);
	}, []);

	const currentIndex = plans.findIndex((p) => p.id === value);
	const current = plans[currentIndex] ?? plans[0];

	function optionLabel(plan: SubscriptionPlan, i: number) {
		return `${intervalLabel(plan, locale)}${i === 0 && plans.length > 1 ? ` ${recommendedLabel}` : ""}`;
	}

	function closeAndFocusTrigger() {
		setOpen(false);
		triggerRef.current?.focus();
	}
	function select(index: number) {
		onChange(plans[index].id);
		closeAndFocusTrigger();
	}
	function onTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
		if (disabled) return;
		if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			setOpen(true);
			requestAnimationFrame(() => optionRefs.current[Math.max(currentIndex, 0)]?.focus());
		}
	}
	function onListKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
		const focusedIndex = optionRefs.current.findIndex((el) => el === document.activeElement);
		if (e.key === "Escape") {
			e.preventDefault();
			closeAndFocusTrigger();
		} else if (e.key === "ArrowDown") {
			e.preventDefault();
			optionRefs.current[(focusedIndex + 1) % plans.length]?.focus();
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			optionRefs.current[(focusedIndex - 1 + plans.length) % plans.length]?.focus();
		} else if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			if (focusedIndex >= 0) select(focusedIndex);
		} else if (e.key === "Tab") {
			setOpen(false);
		}
	}

	if (plans.length === 0) return null;

	return (
		<div ref={ref} className="relative">
			<button ref={triggerRef} type="button" disabled={disabled} onClick={() => setOpen((o) => !o)} onKeyDown={onTriggerKeyDown} aria-haspopup="listbox" aria-expanded={open} className="w-full flex items-center justify-between gap-2 text-sm font-medium text-gray-800 disabled:opacity-50 disabled:cursor-not-allowed">
				<span>{current ? optionLabel(current, currentIndex < 0 ? 0 : currentIndex) : ""}</span>
				<ChevronDown size={14} className={`text-gray-600 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
			</button>

			{open && !disabled && (
				<div role="listbox" onKeyDown={onListKeyDown} className="absolute start-0 end-0 top-full mt-2 bg-white border border-gray-200 shadow-lg rounded-xl z-30 py-1 max-h-64 overflow-auto">
					{plans.map((p, i) => (
						<button
							key={p.id}
							ref={(el) => {
								optionRefs.current[i] = el;
							}}
							type="button"
							role="option"
							aria-selected={p.id === value}
							onClick={() => select(i)}
							className={`w-full text-start px-4 py-2 text-sm hover:bg-gray-50 transition-colors ${p.id === value ? "font-bold text-gray-900" : "text-gray-700"}`}
						>
							{optionLabel(p, i)}
						</button>
					))}
				</div>
			)}
		</div>
	);
}

// ── Meta ───────────────────────────────────────────────────────────────────

// ── Per-URL variant view ─────────────────────────────────────────────────────
// Everything about the page that depends on WHICH of the product's URLs is being
// viewed (the bare product URL or one variant's URL). One pure function, used by
// the loader (SSR, what crawlers get for every URL) and by the component/meta()
// after an in-page variant switch that skips the loader -- so both always agree.
//
// Hybrid multi-page variant setup (Google's "multi-page" product variants):
// - Variant URLs are self-canonical, indexable pages for specific purchase intent
//   (one flavour/size: its own image, price, stock, description). Listings link here.
// - The PARENT (bare product URL) of a multi-variant product is a self-canonical,
//   indexable page for broad product-family intent ("dymatize iso 100"): product-level
//   content, all options, nothing preselected. Every variant page links to it from its
//   breadcrumb, and it's listed in sitemap-product-groups-*.xml.
// - A single-variant product has no family page: its one variant is always the
//   selection, on the bare URL too, and the bare URL canonicalizes to the variant's URL
//   (same content). Also right when the variant's slug equals the product's slug.
// Auto-selection on the bare URL happens only when there is nothing to choose: the
// variants carry no options at all (no option group, so no pills). A product with any
// option group, even a single variant with a single option (e.g. "Unflavored"), shows
// the bare URL with nothing selected, like any other parent page.
export interface VariantView {
	selectedVariantId: string | null;
	isProductUrl: boolean;
	// True when the page is about one specific variant: drives the variant title in the
	// H1, meta title and last breadcrumb.
	isVariantUrl: boolean;
	// The URL being viewed -- feeds self-referencing links (reviews, share link).
	pageSlug: string;
	canonicalUrl: string;
	activeVariantName: string | null;
	// Flavor option of the selected variant, so the comparison table matches like-for-like.
	comparisonFlavorOption: string | null;
}

export function resolveVariantView(product: ProductDetailItem, slug: string, origin: string, locale: Locale, knownVariantId: string | null = null): VariantView {
	const activeVariantId = knownVariantId ?? product.variants.find((v) => v.customFields?.slug === slug)?.id ?? null;
	const hasNoOptions = product.variants.every((v) => v.options.length === 0);
	const onlyVariant = hasNoOptions ? (product.variants[0] ?? null) : null;
	const isProductUrl = activeVariantId === null && !onlyVariant;
	const activeVariant = activeVariantId ? (product.variants.find((v) => v.id === activeVariantId) ?? product.variants[0]) : onlyVariant;
	const isVariantUrl = !!activeVariant?.customFields?.slug || !!onlyVariant;
	const pageSlug = isVariantUrl && activeVariant?.customFields?.slug ? activeVariant.customFields.slug : product.slug;
	// Canonical: self-referencing, except a single-variant product's bare URL, which points
	// at its one variant's URL (the only indexed page for it).
	const singleVariantSlug = product.variants.length === 1 ? product.variants[0].customFields?.slug : null;
	const canonicalSlug = isProductUrl && singleVariantSlug ? singleVariantSlug : pageSlug;
	return {
		selectedVariantId: activeVariant?.id ?? null,
		isProductUrl,
		isVariantUrl,
		pageSlug,
		canonicalUrl: `${origin}${localizePath(`/products/${canonicalSlug}`, locale)}`,
		// A variant's own URL is titled after its variant (flavour + size), so each indexable
		// variant page has a distinct title; a product with no per-variant URLs uses the product name.
		activeVariantName: isVariantUrl ? variantDisplayTitle(activeVariant) : null,
		comparisonFlavorOption: activeVariant?.options.find((o) => /flavor/i.test(o.group.code) || /flavor/i.test(o.group.name))?.name ?? null,
	};
}

// The loader's per-URL values, or -- after an in-page switch to a sibling variant URL
// that skipped the loader -- the same values derived for the URL now in the address bar.
function currentVariantView<T extends VariantView & { product: ProductDetailItem; requestSlug: string; locale: Locale }>(data: T, urlSlug: string | undefined): VariantView {
	if (!urlSlug || urlSlug === data.requestSlug) return data;
	const isOwnSlug = urlSlug === data.product.slug || data.product.variants.some((v) => v.customFields?.slug === urlSlug);
	if (!isOwnSlug) return data;
	return resolveVariantView(data.product, urlSlug, new URL(data.canonicalUrl).origin, data.locale);
}

export function meta({ loaderData: rawLoaderData, params }: Route.MetaArgs) {
	const loaderData = rawLoaderData ? { ...rawLoaderData, ...currentVariantView(rawLoaderData, params.slug) } : rawLoaderData;
	const product = loaderData?.product;
	const canonicalUrl = loaderData?.canonicalUrl ?? "";
	const vendureBase = loaderData?.vendureBase ?? "";
	const variantName = loaderData?.activeVariantName ?? null;
	const locale = loaderData?.locale ?? "en";

	if (!product) return [{ title: "Product - NutriBox Qatar" }];

	const baseTitle = variantName ?? product.name;
	const title = `${baseTitle} - NutriBox Qatar`;
	// Always title-based, never the long-form product.description text -- that field is
	// shared across every variant with no per-variant equivalent in admin, so using it here
	// would put the same description on every one of a product's distinct variant URLs, and
	// it reads poorly as SERP copy anyway (written for the page body, not a search snippet).
	const description = locale === "ar" ? `تسوق ${baseTitle} من ${SITE_NAME}. 🚚 توصيل سريع للدوحة ✓ تسوق آمن ✓ أفضل سعر ✓ جودة ممتازة.` : `Shop ${baseTitle} at ${SITE_NAME}. 🚚 Quick Doha Delivery ✓ Secure Shopping ✓ Best Price ✓ Premium Quality.`;
	// Prefer the specific variant's own image (e.g. the flavor being viewed) — only
	// fall back to the product's generic image when the variant has none of its own.
	// Requests the "xlarge" AssetServerPlugin preset explicitly, rather than the bare
	// `preview` (measured at 500x500 -- far under Google's 1200x1200+ guidance) or
	// `source` (measured identical to preview despite Asset.width/height claiming
	// 1200x1200, a stale/wrong DB field, not something this frontend can fix).
	// xlarge itself verified at a real, consistent 2000x2000 (see og:image:width/height
	// below) by downloading and measuring the actual bytes, not trusting any metadata.
	const activeVariant = loaderData?.selectedVariantId ? product.variants.find((v) => v.id === loaderData.selectedVariantId) : null;
	const featuredAsset = activeVariant?.featuredAsset ?? product.featuredAsset;
	const image = featuredAsset?.preview ? `${resolveImage(featuredAsset.preview, vendureBase)}?preset=xlarge` : "";
	const brand = product.facetValues.find((f) => f.facet.code === "brands")?.name ?? null;
	const canonicalPath = canonicalUrl ? stripLocalePrefix(new URL(canonicalUrl).pathname) : "";

	return [
		{ title },
		{ name: "description", content: description },
		{ tagName: "link" as const, rel: "canonical", href: canonicalUrl },
		// Allows Google to show a full-size image thumbnail in search results
		// instead of the small default — meaningful for a catalog this image-heavy.
		{ name: "robots", content: "index, follow, max-image-preview:large" },
		...(canonicalPath ? hreflangTags(SITE_URL, canonicalPath) : []),
		// Open Graph
		{ property: "og:type", content: "product" },
		{ property: "og:title", content: title },
		{ property: "og:description", content: description },
		{ property: "og:url", content: canonicalUrl },
		{ property: "og:site_name", content: "NutriBox Qatar" },
		{ property: "og:locale", content: locale === "ar" ? "ar_QA" : "en_QA" },
		{ property: "og:locale:alternate", content: locale === "ar" ? "en_QA" : "ar_QA" },
		...(image ? [{ property: "og:image", content: image }] : []),
		...(image
			? [
					{ property: "og:image:width", content: "2000" },
					{ property: "og:image:height", content: "2000" },
				]
			: []),
		// Twitter
		{ name: "twitter:card", content: "summary_large_image" },
		{ name: "twitter:title", content: title },
		{ name: "twitter:description", content: description },
		...(image ? [{ name: "twitter:image", content: image }] : []),
		// Product-specific OG
		...(brand ? [{ property: "product:brand", content: brand }] : []),
	];
}

// ── Loader ─────────────────────────────────────────────────────────────────

// Renamed-product redirects (exact map + prefix rules) live in ~/lib/legacyProductSlugs.

// Posts made from this page that change nothing its own loader returns. By default
// React Router reruns every loader on the page after any fetcher/form submission —
// here that meant a full product reload (~1 s: reviews, Q&A, rankings, related
// products) after each Add to Cart, with the button stuck on "Adding…" until it
// finished. The cart panel, bundle offers, reviews and Q&A refresh themselves.
// Auth/account/loyalty posts still revalidate (signing in changes the page).
// Trade-off: the stock shown isn't refreshed after adding to cart until the next load.
const NO_RELOAD_AFTER_POST = new Set(["/api/cart", "/api/bundle", "/api/reviews", "/api/questions", "/api/newsletter", "/api/stock-notification"]);

// Every URL (product + variant slugs) of the product currently on screen, set by the
// page component in the browser. Lets shouldRevalidate recognise a flavour/size switch.
let currentProductSlugs: ReadonlySet<string> = new Set();

export function shouldRevalidate({ formMethod, formAction, currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
	if (formMethod && formMethod.toUpperCase() !== "GET" && formAction) {
		const path = new URL(formAction, "http://localhost").pathname;
		if (NO_RELOAD_AFTER_POST.has(path)) return false;
		return defaultShouldRevalidate;
	}
	// Flavour/size pill: a plain link to a sibling variant's own URL of the same product,
	// same language, no query change. Everything for it is already loaded, so skip the
	// ~1 s loader rerun; the page derives the per-URL values itself (currentVariantView).
	// Each variant URL is still fully server-rendered when opened directly (crawlers).
	if (!formMethod && currentUrl.search === nextUrl.search && getLocaleFromPathname(currentUrl.pathname) === getLocaleFromPathname(nextUrl.pathname)) {
		const slugOf = (u: URL) => stripLocalePrefix(u.pathname).match(/^\/products\/([^/]+)$/)?.[1];
		const from = slugOf(currentUrl);
		const to = slugOf(nextUrl);
		if (from && to && from !== to && currentProductSlugs.has(from) && currentProductSlugs.has(to)) return false;
	}
	return defaultShouldRevalidate;
}

export async function loader({ params, request, context }: Route.LoaderArgs) {
	const slugParam = params.slug!;
	const url = new URL(request.url);
	const locale = getLocaleFromPathname(url.pathname);
	const env = context.cloudflare.env;
	const vendureBase = (env.VENDURE_SHOP_API ?? "").replace(/\/shop-api\/?$/, "");

	// Checked before any lookup — a known-renamed slug redirects immediately instead of
	// wasting a product query and a variant query just to learn what this map already
	// knows the answer to.
	const legacySlugTarget = LEGACY_PRODUCT_SLUG_REDIRECTS[slugParam];
	if (legacySlugTarget) throw redirect(`${localizePath(`/products/${legacySlugTarget}`, locale)}${url.search}`, 301);

	try {
		// $slug is either a product's own slug (bare product page, defaults to its
		// first variant) or a specific variant's full slug (e.g.
		// "whey-protein-chocolate-2kg") — try the product lookup first since it's
		// the common case, then fall back to the variant lookup.
		let product: ProductDetailItem | null = null;
		let activeVariantId: string | null = null;

		// Both lookups start together (they used to run one after the other, so a variant URL -- what the
		// sitemap lists, i.e. the common case -- paid for a wasted product query first). Edge-cached, so
		// the extra call is rarely a real backend hit.
		const [productResult, variantResult] = await Promise.allSettled([
			graphqlRequest<ProductDetailData>(env, PRODUCT_DETAIL_QUERY, { slug: slugParam }, edgeCached(request, 60)),
			graphqlRequest<ProductDetailByVariantSlugData>(env, PRODUCT_DETAIL_BY_VARIANT_SLUG_QUERY, { slug: slugParam }, edgeCached(request, 60)),
		]);
		if (productResult.status === "fulfilled" && productResult.value.data.product) {
			product = productResult.value.data.product;
		} else if (variantResult.status === "fulfilled") {
			const variantData = variantResult.value.data;
			if (variantData.productVariantBySlug) {
				product = variantData.productVariantBySlug.product;
				activeVariantId = variantData.productVariantBySlug.id;
			}
		}
		// A variant whose own slug equals the product slug (common on products created with
		// one variant) resolves above as the product. That URL is still the variant's own
		// page -- listings and the sitemap link to it -- so select the variant. Without this,
		// adding a second variant later would turn it into the bare product URL (nothing
		// selected) and the original variant would lose its page.
		if (product && activeVariantId === null) {
			const sameSlugVariant = product.variants.find((v) => v.customFields?.slug === slugParam);
			if (sameSlugVariant) activeVariantId = sameSlugVariant.id;
		}
		if (!product) {
			// A lookup that FAILED (API rate-limited, timed out or unreachable) is not "this product
			// doesn't exist". Returning 404 then tells Google the URL is gone and it gets dropped from
			// the index; 503 + Retry-After makes crawlers come back instead. This happened for real on
			// 2026-11-14: variant URLs (the common case) 404'd whenever the variant lookup was rejected.
			if (productResult.status === "rejected" || variantResult.status === "rejected") {
				console.error("[products.$slug] product lookup failed:", productResult.status === "rejected" ? productResult.reason : (variantResult as PromiseRejectedResult).reason);
				throw new Response("Service Unavailable", { status: 503, headers: { "Retry-After": "120" } });
			}
			// Renamed brand prefix? Redirect only if the rewritten slug resolves to a real
			// product or variant.
			for (const candidate of legacyPrefixCandidates(slugParam)) {
				const [p2, v2] = await Promise.allSettled([
					graphqlRequest<ProductDetailData>(env, PRODUCT_DETAIL_QUERY, { slug: candidate }, edgeCached(request, 60)),
					graphqlRequest<ProductDetailByVariantSlugData>(env, PRODUCT_DETAIL_BY_VARIANT_SLUG_QUERY, { slug: candidate }, edgeCached(request, 60)),
				]);
				const exists = (p2.status === "fulfilled" && !!p2.value.data.product) || (v2.status === "fulfilled" && !!v2.value.data.productVariantBySlug);
				if (exists) throw redirect(`${localizePath(`/products/${candidate}`, locale)}${url.search}`, 301);
			}
			throw new Response("Not Found", { status: 404 });
		}

		const view = resolveVariantView(product, slugParam, url.origin, locale, activeVariantId);
		const { isProductUrl, isVariantUrl, pageSlug, canonicalUrl } = view;
		const activeVariant = view.selectedVariantId ? (product.variants.find((v) => v.id === view.selectedVariantId) ?? null) : null;
		// Whether this product has its own parent page distinct from every variant page (multi-
		// variant, every variant with its own slug different from the product slug) -- the
		// variant breadcrumb links to it. Shared with the sitemap so both apply the same rule.
		const hasParentPage = productHasParentPage(product);

		const collectionSlug = product.collections[0]?.slug ?? null;

		const [summaryResult, currentProductResult, reviewsResult, questionsResult, similarResult] = await Promise.allSettled([
			graphqlRequest<ProductRatingSummaryData>(env, PRODUCT_RATING_SUMMARY_QUERY, { slug: product.slug }, edgeCached(request, 120)),
			// Dedicated search for current product to get sold count + best seller data
			graphqlRequest<SearchProductsData, SearchTopSellingVariables>(env, SEARCH_TOP_SELLING, { input: { term: product.name, groupByProduct: false, take: 5 } }, edgeCached(request, 120)),
			// First page of reviews/Q&A, SSR'd so this content (and the Review schema
			// below) is in the initial HTML instead of only appearing after a client-side
			// fetch on mount — RatingPanel/ProductQA still own re-fetching for sort
			// changes and "load more", this just seeds their first render.
			graphqlRequest<ProductReviewsData>(env, PRODUCT_REVIEWS_QUERY, { slug: product.slug, take: 5, skip: 0, sort: "MOST_RELEVANT" }, edgeCached(request, 60)),
			graphqlRequest<ProductQuestionsData>(env, PRODUCT_QUESTIONS_QUERY, { slug: product.slug, productVariantId: activeVariant?.id, options: { take: 10 } }, edgeCached(request, 60)),
			// "You may also like", in-stock only — its own lean queries in this parallel
			// batch, no longer inside the main product query everything else waits on.
			loadRelatedProducts(env, request, locale, { id: product.id, slug: product.slug, collectionSlug }),
		]);
		const similarProducts = similarResult.status === "fulfilled" ? similarResult.value : [];

		// Find current product in the dedicated search result (term: product.name)
		const currentProductItems = currentProductResult.status === "fulfilled" ? currentProductResult.value.data.search.items : [];
		const currentInSearch = currentProductItems.find((p) => p.slug === product.slug);

		const soldCount30d: number = currentInSearch?.customProductMappings?.soldCount30d ?? 0;
		const bestSellerRank: number | null = currentInSearch?.customProductMappings?.bestSellerRank ?? null;
		const bestSellerCollection: string | null = currentInSearch?.customProductMappings?.bestSellerCollection ?? null;
		const bestSellerCollectionSlug: string | null = currentInSearch?.customProductMappings?.bestSellerCollectionSlug ?? null;

		const ratingSummary: ProductRatingSummary | null = summaryResult.status === "fulfilled" ? (summaryResult.value.data.productRatingSummaryBySlug ?? null) : null;
		const initialReviews: ReviewItem[] = reviewsResult.status === "fulfilled" ? (reviewsResult.value.data.productReviewsBySlug?.items ?? []) : [];
		const initialQuestions: ProductQuestionItem[] = questionsResult.status === "fulfilled" ? (questionsResult.value.data.productQuestionsBySlug?.items ?? []) : [];
		const initialQuestionsTotal: number = questionsResult.status === "fulfilled" ? (questionsResult.value.data.productQuestionsBySlug?.totalItems ?? 0) : 0;

		// Comparison table data is fetched client-side (ProductComparisonTable, via
		// /api/product-comparison) — it's a supplementary section, not something
		// every visitor needs immediately, so it shouldn't hold up the PDP's own
		// SSR render. Only the group id (gates whether the component renders at all)
		// is computed here; the flavor option comes from resolveVariantView.
		const comparisonGroupId = product.customFields?.comparisonGroupId ?? null;

		// requestSlug: the slug this loader ran for. When the browser later switches to a
		// sibling variant's URL without rerunning the loader (see shouldRevalidate), the
		// component and meta() see that the URL slug differs and derive the per-variant
		// values themselves, with the same resolveVariantView.
		return { product, vendureBase, similarProducts, requestSlug: slugParam, ...view, hasParentPage, ratingSummary, initialReviews, initialQuestions, initialQuestionsTotal, soldCount30d, bestSellerRank, bestSellerCollection, bestSellerCollectionSlug, comparisonGroupId, locale };
	} catch (e) {
		if (e instanceof Response) throw e;
		throw new Response("Not Found", { status: 404 });
	}
}

// ── Image gallery ──────────────────────────────────────────────────────────

function Gallery({ images, variantImages, vendureBase, name }: { images: string[]; variantImages: string[]; vendureBase: string; name: string }) {
	const [active, setActive] = useState(0);
	const [lightboxOpen, setLightboxOpen] = useState(false);
	const thumbStripRef = useRef<HTMLDivElement>(null);
	const thumbRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
	const [canScrollThumbsPrev, setCanScrollThumbsPrev] = useState(false);
	const [canScrollThumbsNext, setCanScrollThumbsNext] = useState(false);
	const t = PDP_COPY[getLocaleFromPathname(useLocation().pathname)];

	// Merge: variant images first, then product images (dedup by url)
	const combined = [...variantImages, ...images].filter((src, i, arr) => arr.indexOf(src) === i);
	const resolved = combined.map((s) => resolveImage(s, vendureBase));

	// When variant changes, reset to its first image (index 0 after merge)
	useEffect(() => {
		setActive(0);
	}, [variantImages]);

	const currentIdx = Math.min(active, resolved.length - 1);

	const updateThumbScrollState = useCallback(() => {
		const el = thumbStripRef.current;
		if (!el) return;
		setCanScrollThumbsPrev(el.scrollLeft > 4);
		setCanScrollThumbsNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
	}, []);

	useEffect(() => {
		updateThumbScrollState();
		window.addEventListener("resize", updateThumbScrollState);
		return () => window.removeEventListener("resize", updateThumbScrollState);
	}, [updateThumbScrollState, resolved.length]);

	function scrollThumbs(direction: "prev" | "next") {
		thumbStripRef.current?.scrollBy({ left: direction === "prev" ? -160 : 160, behavior: "smooth" });
	}

	// Keep the active thumbnail visible when it's changed from outside the strip
	// itself — e.g. the main image's prev/next controls or a variant swap —
	// not just when a thumbnail is clicked directly.
	useEffect(() => {
		thumbRefs.current.get(currentIdx)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
	}, [currentIdx]);

	return (
		<div className="flex flex-col gap-3">
			{/* Outer relative wrapper so action buttons sit outside the overflow-hidden image box */}
			<div className="relative">
				<div className="relative aspect-square rounded-2xl overflow-hidden bg-white">
					{resolved[currentIdx] ? (
						// large (not xlarge) — the full-resolution asset is reserved for the
						// zoom lightbox below, which is the only view that actually needs it.
						<VendureImage key={resolved[currentIdx]} src={resolved[currentIdx]} vendureBase={vendureBase} alt={name} width={800} height={800} objectFit="contain" eager={currentIdx === 0} imgClassName="mix-blend-multiply" />
					) : (
						<div className="w-full h-full flex items-center justify-center text-gray-300 text-6xl font-bold bg-gray-50">{name[0]}</div>
					)}

					{/* Carousel prev/next */}
					{resolved.length > 1 && (
						<>
							<button onClick={() => setActive(Math.max(0, currentIdx - 1))} disabled={currentIdx === 0} className="absolute start-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm shadow-sm flex items-center justify-center text-gray-600 hover:text-primary transition-colors disabled:opacity-30" aria-label={t.previousImage}>
								<ChevronLeft size={16} className="rtl:rotate-180" />
							</button>
							<button onClick={() => setActive(Math.min(resolved.length - 1, currentIdx + 1))} disabled={currentIdx === resolved.length - 1} className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm shadow-sm flex items-center justify-center text-gray-600 hover:text-primary transition-colors disabled:opacity-30" aria-label={t.nextImage}>
								<ChevronRight size={16} className="rtl:rotate-180" />
							</button>
						</>
					)}
				</div>

				{/* Action buttons — outside overflow-hidden so it never gets clipped.
				    Wishlist/Share used to live here, moved below the Add to Cart button
				    (see the main product page component) to match the reference layout. */}
				{resolved.length > 0 && (
					<div className="absolute top-3 end-3 z-10">
						<button onClick={() => setLightboxOpen(true)} className="w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm shadow-sm flex items-center justify-center text-gray-600 hover:text-primary transition-colors" aria-label={t.viewFullScreen}>
							<Maximize2 size={15} />
						</button>
					</div>
				)}
			</div>

			{/* Thumbnail strip */}
			{resolved.length > 1 && (
				<div className="relative">
					{canScrollThumbsPrev && (
						<button onClick={() => scrollThumbs("prev")} aria-label={t.scrollThumbnailsPrev} className="absolute start-0 top-1/2 -translate-y-1/2 -translate-x-2 rtl:translate-x-2 z-10 w-7 h-7 rounded-full bg-white shadow-md flex items-center justify-center text-gray-700 hover:bg-gray-100 transition-colors">
							<ChevronLeft size={14} className="rtl:rotate-180" />
						</button>
					)}

					<div ref={thumbStripRef} onScroll={updateThumbScrollState} className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
						{resolved.map((src, i) => (
							<button
								key={i}
								ref={(el) => {
									if (el) thumbRefs.current.set(i, el);
									else thumbRefs.current.delete(i);
								}}
								onClick={() => setActive(i)}
								aria-label={t.goToImage(i + 1)}
								aria-current={active === i}
								className={`w-16 h-16 rounded-xl overflow-hidden border-2 flex-shrink-0 transition-colors bg-stone-100 ${active === i ? "border-black" : "border-stone-200 hover:border-gray-400"}`}
							>
								<img src={vendureImageUrl(src, vendureBase, { preset: "small", format: "webp" })} alt="" className="w-full h-full object-contain p-1 mix-blend-multiply" loading="lazy" decoding="async" />
							</button>
						))}
					</div>

					{canScrollThumbsNext && (
						<button onClick={() => scrollThumbs("next")} aria-label={t.scrollThumbnailsNext} className="absolute end-0 top-1/2 -translate-y-1/2 translate-x-2 rtl:-translate-x-2 z-10 w-7 h-7 rounded-full bg-white shadow-md flex items-center justify-center text-gray-700 hover:bg-gray-100 transition-colors">
							<ChevronRight size={14} className="rtl:rotate-180" />
						</button>
					)}
				</div>
			)}

			{lightboxOpen && <GalleryLightbox images={resolved} vendureBase={vendureBase} name={name} initialIndex={currentIdx} onClose={() => setLightboxOpen(false)} />}
		</div>
	);
}

// ── Full-screen gallery lightbox with prev/next + click-to-zoom ────────────
function GalleryLightbox({ images, vendureBase, name, initialIndex, onClose }: { images: string[]; vendureBase: string; name: string; initialIndex: number; onClose: () => void }) {
	const [index, setIndex] = useState(initialIndex);
	const [zoomed, setZoomed] = useState(false);
	const [origin, setOrigin] = useState("50% 50%");
	const [mounted, setMounted] = useState(false);
	const t = PDP_COPY[getLocaleFromPathname(useLocation().pathname)];

	useEffect(() => {
		setMounted(true);
	}, []);

	const goPrev = useCallback(() => {
		setZoomed(false);
		setIndex((i) => (i - 1 + images.length) % images.length);
	}, [images.length]);

	const goNext = useCallback(() => {
		setZoomed(false);
		setIndex((i) => (i + 1) % images.length);
	}, [images.length]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
			else if (e.key === "ArrowLeft") goPrev();
			else if (e.key === "ArrowRight") goNext();
		};
		window.addEventListener("keydown", onKey);
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			window.removeEventListener("keydown", onKey);
			document.body.style.overflow = prevOverflow;
		};
	}, [goPrev, goNext, onClose]);

	const updateOrigin = (e: React.MouseEvent<HTMLDivElement>) => {
		const rect = e.currentTarget.getBoundingClientRect();
		const x = ((e.clientX - rect.left) / rect.width) * 100;
		const y = ((e.clientY - rect.top) / rect.height) * 100;
		setOrigin(`${x}% ${y}%`);
	};

	if (!mounted) return null;

	return createPortal(
		<div className="fixed inset-0 z-[999] bg-stone-100 flex flex-col animate-fade-in">
			<div className="flex items-center justify-between px-4 py-2 flex-shrink-0">
				<span className="text-gray-500 text-sm font-medium">
					{index + 1} / {images.length}
				</span>
				<button onClick={onClose} className="w-9 h-9 rounded-full bg-black hover:bg-gray-800 flex items-center justify-center text-white transition-colors" aria-label={t.close}>
					<X size={18} />
				</button>
			</div>

			<div className="relative flex-1 flex items-center justify-center px-4 sm:px-10 min-h-0">
				{images.length > 1 && (
					<button onClick={goPrev} className="absolute start-2 sm:start-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white shadow-sm hover:bg-gray-100 flex items-center justify-center text-gray-700 transition-colors z-10" aria-label={t.previousImage}>
						<ChevronLeft size={20} className="rtl:rotate-180" />
					</button>
				)}

				<div
					className={`relative w-full h-full max-w-5xl max-h-[88vh] overflow-hidden ${zoomed ? "cursor-zoom-out" : "cursor-zoom-in"}`}
					onClick={(e) => {
						updateOrigin(e);
						setZoomed((z) => !z);
					}}
					onMouseMove={(e) => zoomed && updateOrigin(e)}
				>
					<img src={vendureImageUrl(images[index], vendureBase, { preset: "xlarge", format: "webp" })} alt={name} className="w-full h-full object-contain select-none transition-transform duration-300 ease-out" style={{ transform: zoomed ? "scale(2.2)" : "scale(1)", transformOrigin: origin }} draggable={false} />
				</div>

				{images.length > 1 && (
					<button onClick={goNext} className="absolute end-2 sm:end-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white shadow-sm hover:bg-gray-100 flex items-center justify-center text-gray-700 transition-colors z-10" aria-label={t.nextImage}>
						<ChevronRight size={20} className="rtl:rotate-180" />
					</button>
				)}
			</div>

			{images.length > 1 && (
				<div className="flex items-center justify-center gap-1.5 py-2 flex-shrink-0">
					{images.map((_, i) => (
						<button
							key={i}
							onClick={() => {
								setZoomed(false);
								setIndex(i);
							}}
							className={`h-1.5 rounded-full transition-all ${i === index ? "w-6 bg-black" : "w-1.5 bg-gray-300 hover:bg-gray-400"}`}
							aria-label={t.goToImage(i + 1)}
						/>
					))}
				</div>
			)}
		</div>,
		document.body,
	);
}

// ── Nutrition Facts panel ───────────────────────────────────────────────────
// Some variants carry several facts tables (e.g. per flavour or per serving
// size), which made this right-hand panel much taller than the Description
// card beside it. When there are 2+ tables AND the panel is taller than that
// card, it collapses to the card's height (never cutting into the first
// table) with a "Show more" toggle. Measured after mount, so the server HTML
// is the full panel and all text stays in the DOM for crawlers either way.
// On mobile the card sits above, so the cap is just the end of the first table.
// Collapse only when it would hide at least this much, so the button never
// reveals just a line or two.
const NUTRITION_MIN_HIDDEN = 80;
// An inline border (any side), background or font-family anywhere in the panel
// means the admin designed it; border-collapse / min-width / text-align alone
// are what the rich-text editor emits and don't count.
const DESIGNED_PANEL = /style="[^"]*(?<![\w-])(border(-(top|right|bottom|left))?|background(-color)?|font-family)\s*:/i;

function NutritionFacts({ html }: { html: string }) {
	const locale = getLocaleFromPathname(useLocation().pathname);
	const contentRef = useRef<HTMLDivElement>(null);
	const [limit, setLimit] = useState<number | null>(null);
	const [expanded, setExpanded] = useState(false);

	useEffect(() => {
		setExpanded(false);
		const el = contentRef.current;
		if (!el) return;
		const left = el.closest("[data-pdp-info-grid]")?.firstElementChild as HTMLElement | null;
		const measure = () => {
			const tables = el.querySelectorAll("table");
			if (tables.length < 2) return setLimit(null);
			const firstTableEnd = tables[0].getBoundingClientRect().bottom - el.getBoundingClientRect().top;
			const wide = window.matchMedia("(min-width: 1024px)").matches;
			// The box's padding + border sit outside the content, so take them off the
			// card height to make the box (not just its text) end level with the card.
			const boxExtra = (el.parentElement?.offsetHeight ?? 0) - el.offsetHeight;
			const cap = Math.ceil(Math.max(firstTableEnd + 12, wide && left ? left.offsetHeight - boxExtra : 0));
			setLimit(el.scrollHeight > cap + NUTRITION_MIN_HIDDEN ? cap : null);
		};
		measure();
		// Re-measure when the left card changes height (tab switch, Q&A loads)
		// or images/fonts inside the panel settle.
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		if (left) ro.observe(left);
		window.addEventListener("resize", measure);
		return () => {
			ro.disconnect();
			window.removeEventListener("resize", measure);
		};
	}, [html]);

	const collapsed = limit !== null && !expanded;
	// Admin already styled this panel itself (its own borders, background or fonts)?
	// Editor-generated min-width/text-align styles don't count; those panels are plain.
	const designed = DESIGNED_PANEL.test(html);
	const label = expanded ? (locale === "ar" ? "عرض أقل" : "Show less") : locale === "ar" ? "عرض المزيد" : "Show more";

	return (
		<div>
			{/* Plain panels get the printed-label look: white box, black border, and the
			    .nutrition-label table/heading styling in app.css. Panels the admin already
			    designed (inline border/background/font, e.g. a brand-coloured label) are
			    shown exactly as authored, so they don't end up as a box inside a box. */}
			<div className={designed ? "relative" : "relative bg-white border border-black p-4"}>
				<div ref={contentRef} className={`prose prose-sm max-w-none ${designed ? "prose-p:text-xs prose-p:leading-relaxed prose-li:text-xs prose-li:leading-relaxed" : "nutrition-label"} ${collapsed ? "overflow-hidden" : ""}`} style={collapsed ? { maxHeight: limit } : undefined} dangerouslySetInnerHTML={{ __html: html }} />
				{collapsed && <div className={`pointer-events-none absolute bottom-px h-16 bg-gradient-to-t to-transparent ${designed ? "inset-x-0 from-stone-100" : "inset-x-px from-white"}`} aria-hidden="true" />}
			</div>
			{limit !== null && (
				<button
					type="button"
					onClick={() => {
						if (expanded) contentRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
						setExpanded((v) => !v);
					}}
					aria-expanded={expanded}
					className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-gray-300 bg-white px-4 py-1.5 text-xs font-semibold text-gray-800 hover:border-black transition-colors"
				>
					{label}
					<ChevronDown size={14} className={`transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
				</button>
			)}
		</div>
	);
}

// ── Product info tabs (Description / Full Specs / Warnings) ────────────────

function ProductInfoTabs({ description, warnings, productId, productSlug, productVariantId, initialQuestions, initialQuestionsTotal }: { description: string; warnings: string; productId: string; productSlug: string; productVariantId: string | null; initialQuestions: ProductQuestionItem[]; initialQuestionsTotal: number }) {
	const locale = getLocaleFromPathname(useLocation().pathname);
	const t = PDP_COPY[locale];
	const TABS = [
		{ key: "description", label: t.tabDescription, content: description, emptyText: t.noDescription },
		{ key: "warnings", label: t.tabDisclaimer, content: warnings, emptyText: t.noDisclaimer },
		{ key: "qa", label: t.tabQA, content: null as string | null, emptyText: t.noQA },
	] as const;
	const [active, setActive] = useState<(typeof TABS)[number]["key"]>("description");
	const activeIndex = TABS.findIndex((t) => t.key === active);
	// Fixed pixel width (not percentage) so the pill always lines up exactly with its
	// button, regardless of how much the label text varies in length between tabs.
	const TAB_WIDTH = 128;

	return (
		<div className="flex flex-col items-center text-center">
			{/* Sliding pill tab bar */}
			<div className="relative inline-flex bg-white border border-gray-200 shadow-sm rounded-full p-1 mb-6">
				<div className="absolute top-1 bottom-1 start-1 rounded-full bg-black transition-transform duration-300 ease-out" style={{ width: TAB_WIDTH, transform: `translateX(${(locale === "ar" ? -1 : 1) * activeIndex * TAB_WIDTH}px)` }} />
				{TABS.map((t) => (
					<button key={t.key} type="button" onClick={() => setActive(t.key)} style={{ width: TAB_WIDTH }} className={`relative z-10 py-2.5 text-sm font-bold rounded-full transition-colors whitespace-nowrap text-center ${active === t.key ? "text-white" : "text-gray-600 hover:text-black"}`}>
						{t.label}
					</button>
				))}
			</div>

			{/* All three panels stay mounted (visibility toggled via `hidden`, not
			    conditional unmount) — the Q&A panel used to only render once its tab
			    was clicked, which meant a crawler that doesn't simulate that click
			    (Googlebot renders JS but doesn't click UI, most other bots don't
			    render at all) never saw any Q&A content, ever. */}
			{TABS.map((tab) => (
				<div key={tab.key} hidden={tab.key !== active} className={tab.key === "qa" ? "w-full max-w-2xl mx-auto text-start" : "prose prose-sm max-w-2xl w-full mx-auto text-start text-gray-600 prose-ul:ps-5 prose-ol:ps-5 prose-li:my-1"}>
					{tab.key === "qa" ? <ProductQA productId={productId} productSlug={productSlug} productVariantId={productVariantId} initialQuestions={initialQuestions} initialTotalItems={initialQuestionsTotal} embedded /> : tab.content ? <div dangerouslySetInnerHTML={{ __html: tab.content }} /> : <p className="text-gray-400 italic text-center">{tab.emptyText}</p>}
				</div>
			))}
		</div>
	);
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function ProductDetailPage({ loaderData }: Route.ComponentProps) {
	const { product, vendureBase, similarProducts, hasParentPage, ratingSummary, initialReviews, initialQuestions, initialQuestionsTotal, soldCount30d: initialSold, bestSellerRank: initialRank, bestSellerCollection: initialCollection, bestSellerCollectionSlug: initialCollectionSlug, comparisonGroupId, locale } = loaderData;
	// Per-URL values: the loader's, or re-derived after an in-page flavour/size switch
	// (which skips the loader -- see shouldRevalidate). Identical on the server render.
	const { slug: urlSlug } = useParams();
	const { selectedVariantId, canonicalUrl, pageSlug, isVariantUrl, isProductUrl, comparisonFlavorOption } = currentVariantView(loaderData, urlSlug);
	if (typeof window !== "undefined") {
		currentProductSlugs = new Set([product.slug, ...product.variants.map((v) => v.customFields?.slug).filter((s): s is string => !!s)]);
	}
	const t = PDP_COPY[locale];
	// Share/copy-link use the URL being viewed (a variant URL keeps its flavour/size).
	const shareUrl = `${canonicalUrl ? new URL(canonicalUrl).origin : ""}${localizePath(`/products/${pageSlug}`, locale)}`;

	const optionGroups = getOptionGroups(product.variants);
	const initialSelected = (() => {
		if (selectedVariantId) {
			const v = product.variants.find((v) => v.id === selectedVariantId);
			if (v) return Object.fromEntries(v.options.map((o) => [o.group.code, o.name]));
		}
		// Bare product URL: nothing preselected; the shopper picks an option -- even when there
		// is only one. (A product with no option groups at all is selected by the loader, and
		// activeVariant below falls back to its first variant.)
		return {} as Record<string, string>;
	})();
	const [purchaseType, setPurchaseType] = useState<"subscribe" | "once">("once");
	const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>([]);
	const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
	const [selected, setSelected] = useState<Record<string, string>>(initialSelected);
	const [qty, setQty] = useState(1);
	const [cartFeedback, setCartFeedback] = useState<"idle" | "success" | "error">("idle");
	const cartFetcher = useFetcher<AddToCartResult & { error?: string }>();
	const { openCart, setCartCount } = useCart();
	const { toggle, isWishlisted } = useWishlist();
	const [showShare, setShowShare] = useState(false);
	const [copied, setCopied] = useState(false);
	const shareRef = useRef<HTMLDivElement>(null);
	// Mobile sticky Add to Cart bar: shown only while the buy box's own button is off screen
	// (scrolled past, or not yet reached), so the two never show at once.
	const buyCtaRef = useRef<HTMLDivElement>(null);
	const [buyCtaVisible, setBuyCtaVisible] = useState(true);
	useEffect(() => {
		const el = buyCtaRef.current;
		if (!el || typeof IntersectionObserver === "undefined") return;
		const io = new IntersectionObserver(([entry]) => setBuyCtaVisible(entry.isIntersecting));
		io.observe(el);
		return () => io.disconnect();
	}, []);
	useEffect(() => {
		if (!showShare) return;
		const onClickOutside = (e: MouseEvent) => {
			if (shareRef.current && !shareRef.current.contains(e.target as Node)) setShowShare(false);
		};
		document.addEventListener("mousedown", onClickOutside);
		return () => document.removeEventListener("mousedown", onClickOutside);
	}, [showShare]);
	const handleCopy = () => {
		if (typeof navigator !== "undefined") {
			navigator.clipboard.writeText(shareUrl).then(() => {
				setCopied(true);
				setTimeout(() => setCopied(false), 2000);
			});
		}
	};
	const { notify } = useNotification();
	const rootData = useSession();

	// Reviews are read and written in popups on this page (the old /reviews page now
	// 301s here). allReviewsFilters !== null means the "all reviews" popup is open.
	const [writeReviewOpen, setWriteReviewOpen] = useState(false);
	const [allReviewsFilters, setAllReviewsFilters] = useState<ReviewFilters | null>(null);
	const openAllReviews = (filters?: Partial<ReviewFilters>) => setAllReviewsFilters({ ...NO_REVIEW_FILTERS, ...filters });
	// Coming back from sign-in (?review=write) or an old "/reviews#write" link (redirected
	// here with #write): open the write popup, then tidy the URL.
	useEffect(() => {
		const url = new URL(window.location.href);
		if (url.searchParams.get("review") === "write" || url.hash === "#write") {
			setWriteReviewOpen(true);
			url.searchParams.delete("review");
			url.hash = "";
			window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
		}
	}, []);

	// React Router keeps this component mounted across client-side navigations
	// between two /products/:slug URLs -- including the EN <-> AR language switch,
	// since /products/:slug and /ar/products/:slug render this same component -- so
	// useState(initialSelected) only applies on first mount. `selected` holds option
	// NAMES, which are translated ("Vanilla" vs "فانيلا"), so a stale selection from
	// the previous product OR the previous language matches no variant and blanks
	// activeVariant (price/stock/etc.). Re-derive it whenever product, variant or
	// locale changes -- during render (React's "reset state on prop change" pattern),
	// not in an effect, so there's no intermediate render with no variant.
	const selectionKey = `${product.id}|${selectedVariantId ?? ""}|${locale}`;
	const [selectionFor, setSelectionFor] = useState(selectionKey);
	if (selectionFor !== selectionKey) {
		setSelectionFor(selectionKey);
		setSelected(initialSelected);
		setQty(1);
		setCartFeedback("idle");
	}

	// Bare product URL: the server renders the parent page with nothing selected (product-level
	// title, H1, description, "From" price), then the browser preselects the first in-stock
	// option (first option if all are sold out) so price, stock, nutrition facts and Add to
	// Cart show right away. Client-side only and without changing the URL, so the parent page
	// stays the product-family page; clicking a pill still goes to that variant's own URL.
	useEffect(() => {
		if (!isProductUrl || Object.keys(selected).length > 0) return;
		const firstAvailable = product.variants.find((v) => isInStock(v.stockLevel)) ?? product.variants[0];
		if (firstAvailable) setSelected(Object.fromEntries(firstAvailable.options.map((o) => [o.group.code, o.name])));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selectionKey]);

	// Fire-and-forget, client-side only (deliberately not in the loader) -- a
	// server-side loader call would also fire on prefetch (hovering a product
	// card) and on bots that don't execute JS, inflating "Trending" with
	// page views that never actually happened. Keyed on product.id (not
	// selectedVariantId) since picking a different flavor of the SAME product
	// isn't a new page view.
	useEffect(() => {
		fetch("/api/track-view", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ productId: product.id }),
		}).catch(() => {
			/* non-critical */
		});
	}, [product.id]);

	const activeVariant = optionGroups.length > 0 ? findVariant(product.variants, selected) : (product.variants[0] ?? null);
	// Driven by the raw sellable quantity, not stockLevel — stockLevel reports
	// untracked-inventory variants as always IN_STOCK regardless of real stock,
	// which would wrongly promise Express delivery on those.
	const isExpressDelivery = (activeVariant?.stockQty ?? 0) > 0;

	// "Recently Viewed" localStorage snapshot -- keyed on product.id only, same
	// reasoning as the view-tracking effect above (a flavor/size switch isn't a
	// new page view). Captures whichever variant is active on landing.
	useEffect(() => {
		if (!activeVariant) return;
		recordRecentlyViewed(productDetailToSearchItem(product, activeVariant));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [product.id]);

	// Rankings come from the dedicated variantRankings query (client-side, updates on variant switch)
	const [variantRankings, setVariantRankings] = useState<VariantRanking[]>([]);
	// sold30Days comes from SSR search index (product-level); best seller badge from SSR too
	const sold30Days = initialSold;
	const bestSellerInfo = initialRank != null && initialCollection ? { rank: initialRank, collection: initialCollection, slug: initialCollectionSlug } : null;

	useEffect(() => {
		if (!activeVariant?.id) return;
		fetch(`/api/variant-rankings?variantId=${encodeURIComponent(activeVariant.id)}&lang=${locale}`)
			.then((r) => r.json() as Promise<{ rankings: VariantRanking[] }>)
			.then((d) => setVariantRankings(d.rankings ?? []))
			.catch(() => setVariantRankings([]));
	}, [activeVariant?.id, locale]);

	// Free-shipping threshold shown in the Add to Cart tooltip — fetched from the
	// same "top-bar-items" banner group as the header's top bar, so the two never
	// drift apart (previously this was a hardcoded placeholder amount here).
	const [freeShippingThreshold, setFreeShippingThreshold] = useState<string | null>(null);
	useEffect(() => {
		let cancelled = false;
		fetch("/api/banner/top-bar-items")
			.then((r): Promise<{ items: BannerItem[] } | null> => (r.ok ? r.json() : Promise.resolve(null)))
			.then((data) => {
				if (cancelled) return;
				// Was matching the FIRST banner item containing any digit at all -- which
				// grabbed the "Call: +974 ..." pill's "974" instead of the free-delivery
				// pill's real "QAR 99" threshold whenever the phone pill sorted first.
				// Anchoring on "QAR <amount>" specifically targets the delivery pill.
				const item = data?.items.find((i) => /QAR\s*[\d,.]+/i.test(i.title));
				const amount = item?.title.match(/QAR\s*([\d,.]+)/i)?.[1];
				if (amount) setFreeShippingThreshold(amount);
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, []);

	// Subscribe & Save — which plans (if any) this variant is eligible for.
	// Empty array = variant isn't enrolled in any subscription plan on the backend.
	useEffect(() => {
		if (!activeVariant?.id) {
			setSubscriptionPlans([]);
			setSelectedPlanId(null);
			setPurchaseType("once");
			return;
		}
		let cancelled = false;
		fetch(`/api/subscription-plans?variantId=${encodeURIComponent(activeVariant.id)}&lang=${locale}`)
			.then((r) => r.json() as Promise<{ plans: SubscriptionPlan[] }>)
			.then((d) => {
				if (cancelled) return;
				// Card subscriptions have no free trial (the backend refuses trial plans).
				const plans = (d.plans ?? []).filter((p) => p.isActive && p.trialDays === 0);
				setSubscriptionPlans(plans);
				setSelectedPlanId(plans[0]?.id ?? null);
				// One-time stays the default: subscribing needs a login and a credit card,
				// so it is always the customer's explicit choice.
				setPurchaseType("once");
			})
			.catch(() => {
				if (cancelled) return;
				setSubscriptionPlans([]);
				setSelectedPlanId(null);
				setPurchaseType("once");
			});
		return () => {
			cancelled = true;
		};
	}, [activeVariant?.id, locale]);

	useEffect(() => {
		if (cartFetcher.state !== "idle" || !cartFetcher.data) return;
		const item = cartFetcher.data.addItemToOrder;
		if (!item) return;

		if (item.__typename === "Order") {
			setCartCount((item as AddToCartOrderResult).totalQuantity);
			setCartFeedback("success");
			openCart();
			const t = setTimeout(() => setCartFeedback("idle"), 2500);
			return () => clearTimeout(t);
		}

		// InsufficientStockError: partial success — some qty was added
		if (item.__typename === "InsufficientStockError") {
			const err = item as InsufficientStockError;
			if (err.quantityAvailable > 0 && err.order) {
				setCartCount(err.order.totalQuantity);
				openCart();
			}
			notify(getAddToCartErrorMessage(item)!, "warning");
		} else {
			notify(getAddToCartErrorMessage(item)!, "error");
		}

		setCartFeedback("error");
		const t = setTimeout(() => setCartFeedback("idle"), 3000);
		return () => clearTimeout(t);
	}, [cartFetcher.state, cartFetcher.data]);

	const price = activeVariant?.price ?? null;
	// Bare product URL (no option picked yet): the price card shows "From <lowest price>"
	// and stock across all options, and Add to Cart asks for an option first.
	const noSelection = !activeVariant;
	const fromPrice = noSelection && product.variants.length > 0 ? Math.min(...product.variants.map((v) => v.price)) : null;
	const anyInStock = product.variants.some((v) => isInStock(v.stockLevel));
	const currencyCode = activeVariant?.currencyCode ?? product.variants[0]?.currencyCode ?? "QAR";
	const rrp = activeVariant?.customFields?.rrp ?? null;
	const hasDiscount = rrp !== null && price !== null && rrp > price;
	const discountPct = hasDiscount ? Math.round(100 - (price! / rrp!) * 100) : 0;
	const inStock = activeVariant ? isInStock(activeVariant.stockLevel) : false;
	// Shared by the buy box button and the mobile sticky bar.
	// Subscribe & Save is its own checkout, never a cart line: the button sends the
	// customer to /subscribe, which asks them to log in first and keeps their choice.
	const subscribing = purchaseType === "subscribe" && !!selectedPlanId && subscriptionPlans.some((p) => p.id === selectedPlanId);
	const addToCart = () => {
		if (!activeVariant || !inStock) return;
		if (subscribing) {
			const params = new URLSearchParams({ variantId: activeVariant.id, planId: selectedPlanId!, qty: String(Math.min(10, qty)) });
			window.location.assign(localizePath(`/subscribe?${params.toString()}`, locale));
			return;
		}
		cartFetcher.submit({ productVariantId: activeVariant.id, quantity: qty }, { method: "POST", action: "/api/cart", encType: "application/json" });
	};
	const cartButtonLabel = subscribing ? t.subscribeNow : cartFetcher.state !== "idle" ? t.adding : cartFeedback === "success" ? t.addedToCart : cartFeedback === "error" ? t.failedTryAgain : t.addToCart;
	// Mobile "Order by WhatsApp": prefilled chat with the picked item, quantity, price and page link.
	const whatsappOrderHref = `https://wa.me/${WHATSAPP_NUMBER.replace(/\D/g, "")}?text=${encodeURIComponent(
		t.whatsappOrderMessage(variantDisplayTitle(activeVariant) || product.name, qty, price !== null ? formatCurrency(price, currencyCode, locale) : "", canonicalUrl),
	)}`;
	const cartButtonColor = cartFeedback === "success" ? "bg-green-600" : cartFeedback === "error" ? "bg-red-500 hover:bg-red-600" : "bg-[#3b8578] hover:bg-[#2e6b61] disabled:bg-gray-300 disabled:cursor-not-allowed";
	const servings = parseServings(activeVariant?.customFields?.sizeSpecifications);
	const pricePerServing = servings && price !== null ? price / servings : null;

	// Subscribe & Save
	const selectedPlan = subscriptionPlans.find((p) => p.id === selectedPlanId) ?? null;
	const subscribePrice = selectedPlan && price !== null ? Math.round(price * (1 - selectedPlan.discountPercent / 100)) : null;

	// Images
	const allImages: string[] = [];
	if (product.featuredAsset) allImages.push(product.featuredAsset.preview);
	for (const a of product.assets) {
		if (!allImages.includes(a.preview)) allImages.push(a.preview);
	}
	// The active variant's own images lead the gallery. When it has any, the product's
	// main featured image (usually a different flavour/size shot) is left out so the
	// gallery doesn't show a mismatched pack; it's only kept as the fallback for a
	// variant with no images of its own. Other product-level images (e.g. nutrition
	// facts, lifestyle shots) still follow the variant's.
	const variantImages = [...(activeVariant?.featuredAsset ? [activeVariant.featuredAsset.preview] : []), ...(activeVariant?.assets?.map((a: { preview: string }) => a.preview) ?? [])];
	const productFeaturedPreview = product.featuredAsset?.preview;
	const galleryProductImages =
		variantImages.length > 0 && productFeaturedPreview && !variantImages.includes(productFeaturedPreview) ? allImages.filter((src) => src !== productFeaturedPreview) : allImages;

	// Brand/category from facetValues
	const brandFacetValue = product.facetValues.find((f) => f.facet.code === "brands");
	const brand = brandFacetValue?.name ?? null;
	const category = product.facetValues.find((f) => f.facet.name.toLowerCase() === "category")?.name ?? null;

	// Breadcrumb
	const breadcrumbs: BreadcrumbItem[] = [{ label: locale === "ar" ? "الرئيسية" : "Home", href: "/" }];
	// Full category trail (e.g. Sports Nutrition > Protein > Whey Protein > Whey Protein
	// Isolate), not just the leaf -- Google shows this path in the search result and it
	// passes internal links up to every ancestor category page. Uses the product's
	// deepest collection. A product often sits in several collections of the same depth
	// (e.g. Protein > Whey Protein AND Protein > Women Protein Powders); ties go to the one
	// whose trail contains the product's "category" facet value (its primary category, e.g.
	// "Whey Protein"), then to the first. Each ancestor links to its own deep /c/ path, same
	// as c.$.tsx's breadcrumb.
	const realDepth = (c: (typeof product.collections)[number]) => c.breadcrumbs.filter((b) => b.name !== "__root_collection__").length;
	const matchesCategory = (c: (typeof product.collections)[number]) => !!category && c.breadcrumbs.some((b) => b.name.trim().toLowerCase() === category.trim().toLowerCase());
	const trailCollection = product.collections.reduce<(typeof product.collections)[number] | null>((best, c) => {
		if (!best) return c;
		const depth = realDepth(c);
		const bestDepth = realDepth(best);
		if (depth !== bestDepth) return depth > bestDepth ? c : best;
		return matchesCategory(c) && !matchesCategory(best) ? c : best;
	}, null);
	if (trailCollection) {
		const realCrumbs = trailCollection.breadcrumbs.filter((b) => b.name !== "__root_collection__");
		// At most 3 collection levels, keeping the most specific ones (e.g. Protein > Whey
		// Protein > Whey Protein Isolate rather than starting at Sports Nutrition): the closest
		// categories are the most relevant to the product and get the internal link. Each crumb
		// still links to its own full /c/ path.
		const MAX_COLLECTION_CRUMBS = 3;
		const firstShown = Math.max(0, realCrumbs.length - MAX_COLLECTION_CRUMBS);
		realCrumbs.forEach((crumb, i) => {
			if (i < firstShown) return;
			breadcrumbs.push({ label: crumb.name, href: buildCollectionPath(realCrumbs.slice(0, i + 1)) });
		});
	}
	// A variant page of a product that has its own parent page links up to it (product name ->
	// bare product URL) before naming itself -- the internal link that lets the parent rank
	// for broad product-family searches.
	// Only on a variant's own URL -- not on the parent page itself, where the browser
	// preselects an option (that preselection must not change the parent's breadcrumb).
	if (hasParentPage && !isProductUrl && activeVariant) breadcrumbs.push({ label: product.name, href: `/products/${product.slug}` });
	// On a per-variant page the H1 and Product schema use the variant's full title, so the
	// last crumb (and BreadcrumbList schema) must too, or the page names itself two ways.
	// The last crumb has no href; in BreadcrumbList it resolves to this page's canonical URL.
	breadcrumbs.push({ label: (isVariantUrl && variantDisplayTitle(activeVariant)) || product.name });

	// variantRankings (below, "Sales & Rankings") is a separate custom query that
	// only returns a flat collectionSlug, not breadcrumbs — deep-link it via this
	// product's own collections (which do have breadcrumbs) whenever the ranked
	// collection happens to be one of them, since that's true in practice for
	// every ranking shown here. Falls back to the bare slug (still resolves via
	// c.$.tsx's canonicalizing redirect) for the rare case it isn't.
	function rankingCollectionHref(slug: string): string {
		const match = product.collections.find((c) => c.slug === slug);
		return match ? buildCollectionPath(match.breadcrumbs) : `/c/${slug}`;
	}

	const videoUrl = product.customFields?.videoUrl ?? null;
	const additionalInfo = product.customFields?.additionalInfo ?? null;

	// Google explicitly disallows aggregateRating markup with zero reviews (it's
	// grounds for a manual structured-data action), so this needs an actual review
	// count, not just a truthy summary object — the backend always returns an
	// aggregateRating shape even when nobody's reviewed the product yet.
	const ar = ratingSummary && Number(ratingSummary.aggregateRating?.reviewCount) > 0 ? ratingSummary.aggregateRating : null;

	const siteOrigin = canonicalUrl ? new URL(canonicalUrl).origin : "";
	const seller = { "@type": "Organization", name: SITE_NAME };
	// Same for every offer sitewide (one market, one policy). Keep in sync with the
	// PDP "Easy returns" trust badge and /pages/refund-and-return-policy.
	const hasMerchantReturnPolicy = {
		"@type": "MerchantReturnPolicy",
		applicableCountry: "QA",
		returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
		merchantReturnDays: 7,
		// Returns are free (no return fee) provided the item is unused. schema.org has
		// no field for the "unused" condition, so that lives on the policy page only.
		returnFees: "https://schema.org/FreeReturn",
		// Customers can drop returns off at the store, or support arranges return
		// shipping per item (ReturnByMail).
		returnMethod: ["https://schema.org/ReturnInStore", "https://schema.org/ReturnByMail"],
	};

	// Shipping cost genuinely varies per delivery zone (see the qatar-shipping
	// backend plugin) -- 0 (free) is a deliberate simplification, not the literal
	// rate for every zone: it's the true rate for zones 1-70 (central Doha, the
	// bulk of the customer base), matches the site's own "FREE DELIVERY IN DOHA"
	// headline messaging, and is required for this schema's shipping-estimate rich
	// result to activate at all (Google's docs list shippingRate as a required
	// sub-field). The real per-zone price is what checkout shows once a customer
	// enters their address -- this is deliberately not that level of detail.
	//
	// Embedded inline in every offer. An earlier version used an "@id" ref to a
	// sibling "@graph" node, but Search Console didn't resolve it and reported
	// shippingRate/deliveryTime as missing from offers.shippingDetails.
	const shippingDetailsNode = {
		"@type": "OfferShippingDetails",
		shippingDestination: { "@type": "DefinedRegion", addressCountry: "QA" },
		shippingRate: { "@type": "MonetaryAmount", value: "0", currency: "QAR" },
		// Same-day handling, arrives same day to next day at the latest -- matches
		// the actual same-day delivery this store offers (checkout's own estimate
		// shows "Today" before the 9pm Doha cutoff, "Today - Tomorrow" after it;
		// see estimatedDeliveryLabel in checkout.tsx), not a generic multi-day
		// transit window.
		deliveryTime: {
			"@type": "ShippingDeliveryTime",
			handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" },
			transitTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" },
		},
	};

	function offerFor(v: ProductDetailVariant) {
		return {
			"@type": "Offer",
			url: v.customFields?.slug ? `${siteOrigin}${localizePath(`/products/${v.customFields.slug}`, locale)}` : canonicalUrl,
			price: (v.price / 100).toFixed(2),
			priceCurrency: v.currencyCode || "QAR",
			sku: v.sku,
			availability: isInStock(v.stockLevel) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
			itemCondition: "https://schema.org/NewCondition",
			seller,
			shippingDetails: shippingDetailsNode,
			hasMerchantReturnPolicy,
		};
	}

	// H1 names the variant on a variant's own URL, the product otherwise.
	const activeVariantName = isVariantUrl ? variantDisplayTitle(activeVariant) : null;
	// Structured-data descriptions. The ProductGroup (shared by every variant page) gets the
	// product-level text: the AI Overview (written for AI assistants), the curated meta
	// description, then the product description. The variant described in full on this page
	// gets its own description (customFields.additionalInfo -- what the Description tab
	// shows), falling back to the product-level text. On the bare product URL everything
	// uses the product-level text, since that address represents the product.
	const plainText = (html: string | null | undefined) =>
		(html ?? "")
			.replace(/<[^>]+>/g, " ")
			.replace(/&nbsp;/g, " ")
			.replace(/&amp;/g, "&")
			.replace(/&quot;/g, '"')
			.replace(/&#39;|&apos;/g, "'")
			.replace(/\s+/g, " ")
			.trim();
	// Full text: Google accepts product descriptions up to 5,000 characters and AI
	// tools answer better with the whole thing. 5,000 is only a safety cap (cut on
	// a word boundary) against a malformed, enormous description.
	const JSONLD_DESCRIPTION_MAX = 5000;
	const capDescription = (text: string) => (text.length <= JSONLD_DESCRIPTION_MAX ? text : `${text.slice(0, JSONLD_DESCRIPTION_MAX).replace(/\s+\S*$/, "")}…`);
	const productDescriptionText = product.customFields?.aiOverview?.trim() || product.customFields?.metaDescription?.trim() || plainText(product.description);
	// The variant this page is about. Null on the parent page even after the client preselects
	// an option there: the parent's structured data always lists every variant in full, so
	// what Google renders doesn't change with that preselection.
	const schemaVariant = isProductUrl ? null : activeVariant;
	const variantDescriptionText = plainText(schemaVariant?.customFields?.additionalInfo);
	const groupJsonLdDescription = capDescription(productDescriptionText || variantDescriptionText);
	const variantJsonLdDescription = capDescription(isProductUrl ? productDescriptionText || variantDescriptionText : variantDescriptionText || productDescriptionText);

	// image is a required field for Product rich results — Search Console flagged
	// products missing it entirely, which happened whenever featuredAsset wasn't
	// set even though the product had other real images (a variant's own featured
	// shot, or just something in the general assets list). Falls through to those
	// before giving up, so only a product with literally zero images anywhere ends
	// up without one. Unlike og:image (which keeps ?preset=xlarge), the schema
	// image is the asset's original `source` URL exactly as the API returns it,
	// no query params; the general assets list only carries `preview`, so that
	// last fallback uses the bare preview URL. The size a bare asset URL serves
	// is set by the backend's AssetServerPlugin defaultPreset.
	const jsonLdImageUrl = product.featuredAsset?.source || activeVariant?.featuredAsset?.source || product.assets[0]?.preview || null;
	const jsonLdImage = jsonLdImageUrl ? resolveImage(jsonLdImageUrl, vendureBase) : null;

	// Google's product-variant markup (developers.google.com/search/docs/appearance/
	// structured-data/product-variants), "multi-page" form: each variant has its own
	// self-canonical URL, and EVERY variant page repeats the same ProductGroup
	// (same productGroupID). The variant this page is about is described in full; every
	// other variant is listed by `url` only, linking Google to the sibling pages. The
	// parent page carries the same group with every variant in full.
	// Per the docs, the ProductGroup itself has no `url` on a multi-page site.
	// variesBy only lists values Google supports -- flavour has none, so it's carried
	// in each variant's name instead.
	const variantUrl = (v: ProductDetailVariant) => (v.customFields?.slug ? `${siteOrigin}${localizePath(`/products/${v.customFields.slug}`, locale)}` : canonicalUrl);
	// `size` is the package weight/volume (e.g. "5lbs (2.3kg)", "1.34 lbs"), not a serving
	// count: some variants' sizeSpecifications hold only "20 Servings", while the weight is
	// in the size option or the variant name. First weight found in sizeSpecifications, then
	// the size option, then the variant name; otherwise sizeSpecifications as-is (e.g.
	// "120 Capsules" for products sold by count).
	const WEIGHT_RE = /\d+(?:\.\d+)?\s*(?:lbs?|kg|g|oz|ml|l)\b(?:\s*\([^)]*\))?/i;
	const variantSize = (v: ProductDetailVariant) => {
		const sizeOption = v.options.find((o) => /size/i.test(o.group.code))?.name;
		for (const text of [v.customFields?.sizeSpecifications, sizeOption, v.name]) {
			const weight = text?.match(WEIGHT_RE)?.[0];
			if (weight) return weight.replace(/\s+/g, " ").trim();
		}
		return v.customFields?.sizeSpecifications?.trim() || sizeOption || null;
	};
	const variantIdentity = (v: ProductDetailVariant) => ({
		...(v.sku && { sku: v.sku, mpn: v.sku }),
		...(v.customFields?.gtin12 && { gtin12: v.customFields.gtin12 }),
		...(variantSize(v) && { size: variantSize(v) }),
		offers: offerFor(v),
	});
	const variantJsonLd = (v: ProductDetailVariant) => {
		const imageUrl = v.featuredAsset?.source || product.featuredAsset?.source || null;
		return {
			"@type": "Product",
			name: variantDisplayTitle(v) ?? product.name,
			url: variantUrl(v),
			...(v.id === schemaVariant?.id && variantJsonLdDescription && { description: variantJsonLdDescription }),
			...(imageUrl && { image: resolveImage(imageUrl, vendureBase) }),
			...variantIdentity(v),
		};
	};
	const hasSizeOption = product.variants.some((v) => v.options.some((o) => /size/i.test(o.group.code)));
	// Multi-page when every variant has its own URL (the normal case on this site). A
	// product whose variants have no slugs is single-page: all variants live on the
	// product URL, so the group gets that url and every variant is described in full.
	const isMultiPage = product.variants.every((v) => !!v.customFields?.slug);

	// Fields shared by both shapes below: the product itself, its brand, rating and reviews.
	const productLevelJsonLd = {
		name: product.name,
		...(jsonLdImage && { image: jsonLdImage }),
		...(brand && { brand: { "@type": "Brand", name: brand } }),
		...(category && { category }),
		...(ar && {
			aggregateRating: {
				"@type": "AggregateRating",
				ratingValue: String(ar.ratingValue),
				reviewCount: String(ar.reviewCount),
				bestRating: String(ar.bestRating),
				worstRating: String(ar.worstRating),
			},
		}),
		...(initialReviews.length > 0 && {
			review: initialReviews.slice(0, 5).map((r) => ({
				"@type": "Review",
				reviewRating: { "@type": "Rating", ratingValue: String(r.rating), bestRating: "5", worstRating: "1" },
				author: { "@type": "Person", name: r.authorName },
				...(r.title && { name: r.title }),
				reviewBody: r.body,
				datePublished: r.createdAt,
			})),
		}),
	};

	// A product with several variants is a ProductGroup; a single-variant product stays a
	// plain Product carrying that variant's identifiers and offer (Google's guidance:
	// ProductGroup is only for products that actually have variants).
	const onlyVariant = product.variants.length === 1 ? product.variants[0] : null;
	const jsonLd = onlyVariant
		? {
				"@context": "https://schema.org",
				"@type": "Product",
				...productLevelJsonLd,
				// On the bare URL (nothing selected, H1 = product name) the name matches the
				// page; the offer is still the one variant's, which is what the page sells.
				name: (!isProductUrl && variantDisplayTitle(onlyVariant)) || product.name,
				url: canonicalUrl,
				...(variantJsonLdDescription && { description: variantJsonLdDescription }),
				...variantIdentity(onlyVariant),
			}
		: {
				"@context": "https://schema.org",
				"@type": "ProductGroup",
				...productLevelJsonLd,
				...(groupJsonLdDescription && { description: groupJsonLdDescription }),
				...(!isMultiPage && { url: canonicalUrl }),
				// Stable, unique family ID: built from the Vendure product ID (never changes, unlike
				// the slug, which has been renamed in admin before), namespaced so it isn't a bare
				// "1". A future Merchant Center feed should use the same value as item_group_id.
				productGroupID: `NB-PG-${product.id}`,
				...(hasSizeOption && { variesBy: ["https://schema.org/size"] }),
				// Variant page: this variant in full, siblings by url. Parent page (nothing
				// selected; it offers every option) and single-page products: every variant in
				// full, each with its own url, price and availability -- matching what the page
				// offers rather than one variant the visitor can't see.
				hasVariant:
					isMultiPage && schemaVariant
						? product.variants.map((v) => (v.id === schemaVariant.id ? variantJsonLd(v) : { "@type": "Product", url: variantUrl(v) }))
						: product.variants.map(variantJsonLd),
			};

	// Breadcrumb trail as structured data too, for the same rich-result/AI-context
	// reasons as the Product schema above (siteOrigin computed above, alongside
	// the Product offers).
	const breadcrumbJsonLd = {
		"@context": "https://schema.org",
		"@type": "BreadcrumbList",
		itemListElement: breadcrumbs.map((crumb, i) => ({
			"@type": "ListItem",
			position: i + 1,
			name: crumb.label,
			item: crumb.href ? `${siteOrigin}${localizePath(crumb.href, locale)}` : canonicalUrl,
		})),
	};

	// The Q&A tab's answered questions as FAQPage structured data, mirroring the
	// brand pages' FAQ schema so search engines and AI crawlers can read them.
	// Only answered questions qualify (FAQPage needs an acceptedAnswer), and only
	// the SSR-loaded first page — the same items visible in the initial HTML.
	const answeredQuestions = initialQuestions.filter((q) => q.questionText?.trim() && q.answerText?.trim());
	const faqJsonLd =
		answeredQuestions.length > 0
			? {
					"@context": "https://schema.org",
					"@type": "FAQPage",
					mainEntity: answeredQuestions.map((q) => ({
						"@type": "Question",
						name: q.questionText.trim(),
						acceptedAnswer: { "@type": "Answer", text: q.answerText!.trim() },
					})),
				}
			: null;

	// Wishlist + Share — used to live as floating icons over the gallery image;
	// moved here (below the Add to Cart button) to match the reference layout.
	const wishlistItem: WishlistItem = {
		variantId: activeVariant?.id ?? "",
		variantSlug: activeVariant?.customFields?.slug ?? null,
		productSlug: product.slug,
		name: product.name,
		price: activeVariant?.price ?? 0,
		currencyCode: activeVariant?.currencyCode ?? "QAR",
		image: product.featuredAsset?.preview ?? "",
		vendureBase,
	};
	const wishlisted = isWishlisted(wishlistItem.variantId);
	const shareLinks = buildShareLinks(shareUrl, product.name);

	return (
		<>
			{/* "<" is escaped so user-submitted text (reviews, questions) can't close the script tag. */}
			<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
			<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, "\\u003c") }} />
			{faqJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c") }} />}
			<div className="container mx-auto px-4 py-6">
				{/* Breadcrumb */}
				<div className="mb-5">
					<Breadcrumb items={breadcrumbs} />
				</div>

				{/* ── Outer 2-col: image=1/3  detail=2/3 ── */}
				<div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-8 items-start">
					{/* Image column — 1/3 */}
					<div className="lg:sticky lg:top-[116px] self-start min-w-0">
						<Gallery images={galleryProductImages} variantImages={variantImages} vendureBase={vendureBase} name={product.name} />
					</div>

					{/* Detail column — 2/3 */}
					<div className="flex flex-col">
						{/* Title — full width */}
						{/* Inner 2-col: [title + stock + options] | price card */}
						<div className="grid grid-cols-1 md:grid-cols-[3fr_2fr] gap-6 items-start">
							{/* Left — Title + Stock + Option selectors + Quality Promise */}
							<div className="flex flex-col gap-4">
								{/* Title moved here (was a full-width bar above this grid) so the price
								    card on the right isn't pushed down below it -- both columns now
								    start at the same top edge. */}
								<div>
									<h1 className="font-heading text-lg md:text-2xl font-extrabold text-black leading-snug">{activeVariantName || product.name}</h1>
									<div className="flex items-center justify-between gap-3">
										{brand ? (
											<p className="text-sm text-gray-500">
												{t.moreFrom}{" "}
												<Link to={`/brands/${brandFacetValue!.code}`} className="text-blue-600 font-medium hover:underline">
													{brand}
												</Link>
											</p>
										) : (
											<span />
										)}
										{sold30Days > 0 && (
											<span className="flex items-center gap-1.5 text-xs font-normal text-red-600">
												<TrendingUp size={15} className="text-red-500" />
												{t.soldLast30Days(sold30Days.toLocaleString())}
											</span>
										)}
									</div>
									{ratingSummary && ratingSummary.totalReviews > 0 ? (
										<div className="mt-1.5">
											<RatingSummaryBadge summary={ratingSummary} onOpenAll={() => openAllReviews()} />
										</div>
									) : (
										<div className="mt-1.5 flex items-center gap-1.5">
											<Stars value={0} size={14} />
											<span className="text-sm text-gray-500 font-medium">0 {t.reviewsCap}</span>
											<button type="button" onClick={() => setWriteReviewOpen(true)} className="text-sm font-semibold text-primary underline">
												{t.writeAReview}
											</button>
										</div>
									)}
								</div>
								{optionGroups.map((group, groupIndex) => {
									const showPrice = groupHasPriceVariation(product.variants, selected, group.code, group.values);
									// With more than one option group, the first group (Size when there is one)
									// is the top-level choice: its pills are always active and keep a fixed order.
									const isPrimaryGroup = optionGroups.length > 1 && groupIndex === 0;
									return (
										<div key={group.code}>
											<div className="text-sm text-gray-600 mb-2">
												{group.label}: <span className="font-semibold text-gray-900">{selected[group.code]}</span>
											</div>
											<div className="flex flex-wrap gap-2">
												{/* Pills describe the current selection in the other groups (e.g. the
												    chosen size): in stock in that combination first, then options that
												    only exist in another combination ("Only in 2kg", clicking switches
												    to it), then out of stock -- alphabetical within each. */}
												{group.values
													.map((val) => {
														const exactVariant = findExactVariantForValue(product.variants, selected, group.code, val);
														// Where a click leads: the exact combination, or the closest one carrying this value.
														// Primary-group pills lead to an in-stock variant whenever that value has one.
														const matchedVariant = isPrimaryGroup ? findPrimaryVariantForValue(product.variants, selected, group.code, val) : (exactVariant ?? findVariantForValue(product.variants, selected, group.code, val));
														const inStock = matchedVariant ? isInStock(matchedVariant.stockLevel) : false;
														// Primary-group pills (e.g. Size) are the top-level choice: they never dim
														// just because the current selection in another group doesn't come in that
														// value (825g on a 2kg-only flavour looked disabled), and they keep a fixed
														// order instead of jumping around. Clicking switches to the closest in-stock
														// combination for that value. Other groups' pills for values not offered with
														// the current selection are simply dimmed (no "Only in ..." note); clicking one
														// switches to the closest combination that has it.
														const rank = isPrimaryGroup ? 0 : exactVariant && inStock ? 0 : !exactVariant && inStock ? 1 : 2;
														return { val, matchedVariant, available: (isPrimaryGroup || !!exactVariant) && inStock, inStock, rank };
													})
													// Size pills keep their smallest-to-largest order (set in getOptionGroups).
													.sort((a, b) => (isPrimaryGroup || isSizeGroup(group.code) ? 0 : a.rank - b.rank || a.val.localeCompare(b.val, locale, { numeric: true, sensitivity: "base" })))
													.map(({ val, matchedVariant, available, inStock }) => {
														const isActive = selected[group.code] === val;
														const variantHref = `/products/${matchedVariant?.customFields?.slug || product.slug}`;
														// Tiny per-option thumbnail — only for products the merchandising team
														// has flagged as featured, since most option pills are plain text.
														const thumbSrc = product.customFields?.isFeatured ? matchedVariant?.featuredAsset?.preview : null;
														return (
															<Link
																key={val}
																to={variantHref}
																replace
																preventScrollReset
																onClick={(e) => {
																	if (!matchedVariant) {
																		e.preventDefault();
																		return;
																	}
																	// The matched variant's own options -- it may be a different
																	// combination than the current selection (see findVariantForValue).
																	setSelected({ ...selected, ...Object.fromEntries(matchedVariant.options.map((o) => [o.group.code, o.name])) });
																}}
																className={`relative rounded-full border text-sm transition-colors min-w-[80px] ${thumbSrc ? "flex items-center gap-2.5 text-start ps-1.5 pe-4 py-1.5" : "text-center px-4 py-2.5"} ${isActive ? "border-primary bg-white text-black font-bold ring-2 ring-primary" : available ? "border-gray-300 text-gray-700 hover:border-primary hover:text-primary bg-white" : "border-gray-200 text-gray-400 cursor-pointer hover:border-primary hover:text-primary bg-gray-50"}`}
															>
																{thumbSrc && <img src={vendureImageUrl(thumbSrc, vendureBase, { preset: "tiny", format: "webp" })} alt="" className="w-10 h-10 rounded-full object-cover shrink-0 border border-gray-100 bg-white" />}
																<span className={thumbSrc ? "flex flex-col leading-tight" : "block"}>
																	<span className="block">{val}</span>
																	{available && showPrice && <span className={`block text-xs ${thumbSrc ? "" : "mt-0.5"} ${isActive ? "text-primary font-medium" : "text-gray-500"}`}>{matchedVariant ? formatCurrency(matchedVariant.price, matchedVariant.currencyCode, locale) : "-"}</span>}
																	</span>
																{!inStock && (
																	<span className="absolute inset-0 rounded-full overflow-hidden pointer-events-none">
																		<span className="absolute top-1/2 left-1/2 w-[140%] h-px bg-gray-300 -translate-x-1/2 -translate-y-1/2 rotate-[-24deg]" />
																	</span>
																)}
															</Link>
														);
													})}
											</div>
										</div>
									);
								})}

								{/* Desktop/tablet only here — on mobile this section moves below the Add to
								    Cart box instead (see the collapsible copy just after the inner 2-col). */}
								<div className="hidden md:block">
									<ProductHighlights highlights={activeVariant?.highlights ?? []} />
								</div>
								{/* Product-level additional info -- hidden when the active variant has its own description */}
								{additionalInfo && (isProductUrl || !activeVariant?.customFields?.additionalInfo?.trim()) && <div className="prose prose-sm max-w-none text-gray-600 border-t border-gray-100 pt-4" dangerouslySetInnerHTML={{ __html: additionalInfo }} />}
								{/* ── Sales & Rankings ── */}
								{variantRankings.length > 0 && (
									<div className="mt-2">
										<h4 className="text-orange-500 text-sm font-bold">{t.productRankings}</h4>
										{variantRankings.map((r) => (
											<div className="flex text-[12px] font-semibold" key={r.collectionSlug}>
												<span className="me-1">{t.rankIn(r.rank)} </span>
												<Link to={rankingCollectionHref(r.collectionSlug)} className="text-blue-700 hover:underline">
													{r.collectionName}
												</Link>
											</div>
										))}
									</div>
								)}
							</div>

							{/* Right — Price card (sticky) */}
							<div className="md:sticky md:top-6">
								<div className="relative bg-white border border-gray-300 rounded-2xl p-5 flex flex-col gap-4">
									{/* Stock status + SKU */}
									<div className="flex items-center justify-between pb-3 border-b border-gray-100">
										<div className="flex items-center gap-1.5">
											{(noSelection ? anyInStock : inStock) ? (
												<>
													<CheckCircle size={15} className="text-green-500" />
													<span className="text-xs font-medium text-green-600">{t.inStock}</span>
												</>
											) : (
												<>
													<XCircle size={15} className="text-red-400" />
													<span className="text-xs font-medium text-red-500">{t.outOfStock}</span>
												</>
											)}
										</div>
										{activeVariant?.sku && (
											<span className="text-xs text-gray-400">
												{t.sku}: {activeVariant.sku}
											</span>
										)}
									</div>

									{/* Price — hidden when Subscribe & Save is available, since that box
									    already shows its own (crossed-out / discounted) price breakdown */}
									{subscriptionPlans.length === 0 && (
										<div>
											<div className="text-2xl font-black text-black">{price !== null ? formatCurrency(price, currencyCode, locale) : fromPrice !== null ? t.fromPrice(formatCurrency(fromPrice, currencyCode, locale)) : "-"}</div>
											{pricePerServing !== null && <div className="text-xs text-gray-500 mt-0.5">{t.perServing(formatCurrency(pricePerServing, activeVariant?.currencyCode ?? "QAR", locale))}</div>}
											{hasDiscount && rrp !== null && (
												<div className="flex items-center gap-2 mt-1 flex-wrap">
													<span className="text-sm text-gray-400 line-through">{formatCurrency(rrp, activeVariant?.currencyCode ?? "QAR", locale)}</span>
													<span className="bg-lime-300 text-black text-xs font-bold px-2 py-0.5 rounded-full">{t.percentOff(discountPct)}</span>
												</div>
											)}
										</div>
									)}

									<div className="flex flex-col gap-3">
										{subscriptionPlans.length > 0 && (
											<div className="w-full max-w-xl mx-auto">

												<div className="flex flex-col gap-3">
													<div onClick={() => setPurchaseType("subscribe")} className={`relative min-w-0 cursor-pointer rounded-xl border p-3.5 transition-colors duration-150 ${purchaseType === "subscribe" ? "border-primary ring-1 ring-lime-400" : "border-gray-300"}`}>
														{price !== null && subscribePrice !== null && <span className="absolute -top-3 end-3 whitespace-nowrap bg-lime-300 text-black text-xs font-bold px-2.5 py-1 rounded-full shadow-sm">{t.saveAmount(formatCurrency(price - subscribePrice, activeVariant?.currencyCode ?? "QAR", locale))}</span>}
														{/* Radio, name and price stay on one line; the frequency picker and the
														    note use the card's full width instead of sitting indented under the radio. */}
														<div className="flex items-center justify-between gap-2">
															<div className="flex items-center gap-2.5 min-w-0">
																<div className="shrink-0 flex items-center justify-center w-5 h-5 rounded-full border border-gray-400 bg-white">{purchaseType === "subscribe" && <div className="w-3 h-3 rounded-full bg-lime-500" />}</div>
																<span className="font-bold text-gray-900 text-[13px] min-[380px]:text-sm whitespace-nowrap">{t.subscribeAndSave}</span>
															</div>
															{price !== null && subscribePrice !== null && (
																<div className="shrink-0 text-end whitespace-nowrap leading-tight">
																	<div className="text-xs text-gray-500 line-through font-medium">{formatCurrency(price, activeVariant?.currencyCode ?? "QAR", locale)}</div>
																	<div className="text-base font-extrabold text-orange-500">{formatCurrency(subscribePrice, activeVariant?.currencyCode ?? "QAR", locale)}</div>
																</div>
															)}
														</div>

														<div className="mt-3 bg-stone-100 border border-gray-300 rounded-xl px-3 py-2.5 relative">
															<label className="block text-[10px] font-black tracking-widest text-gray-500 uppercase mb-1">{t.deliverEvery}</label>
															<PlanFrequencySelect plans={subscriptionPlans} value={selectedPlanId} onChange={setSelectedPlanId} disabled={purchaseType !== "subscribe"} locale={locale} recommendedLabel={t.recommended} />
														</div>

														<p className="text-xs text-gray-500 mt-2.5 italic">{t.skipModifyCancel}</p>
													</div>

													<div onClick={() => setPurchaseType("once")} className={`cursor-pointer rounded-xl border px-3.5 py-3.5 bg-stone-100 transition-colors duration-150 ${purchaseType === "once" ? "border-lime-100 ring-1 ring-lime-500" : "border-gray-300"}`}>
														<div className="flex items-center justify-between gap-3">
															<div className="flex items-center gap-3">
																<div className="shrink-0 flex items-center justify-center w-5 h-5 rounded-full border border-gray-400 bg-white">{purchaseType === "once" && <div className="w-3 h-3 rounded-full bg-lime-500" />}</div>
																<span className="font-semibold text-gray-900 text-[13px] min-[380px]:text-sm whitespace-nowrap">{t.oneTimePurchase}</span>
															</div>
															<span className="shrink-0 whitespace-nowrap font-extrabold text-gray-900 text-base">{price !== null ? formatCurrency(price, activeVariant?.currencyCode ?? "QAR", locale) : "-"}</span>
														</div>
													</div>
												</div>
											</div>
										)}
										{/* Delivery promise and area fee for the picked location */}
										{!noSelection && <DeliveryEstimate priceCents={price} qty={qty} currencyCode={currencyCode} isExpress={isExpressDelivery} inStock={inStock} />}

										{/* Quantity stepper */}
										<div className="flex items-center justify-between gap-3">
											<div className="flex items-center border border-gray-300 bg-white rounded-full overflow-hidden">
												<button onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-10 h-10 flex items-center justify-center text-gray-600 hover:bg-gray-100 transition-colors" aria-label={t.decrease}>
													<Minus size={13} />
												</button>
												<span className="w-7 text-center text-sm font-semibold select-none">{qty}</span>
												<button onClick={() => setQty((q) => q + 1)} className="w-10 h-10 flex items-center justify-center text-gray-600 hover:bg-gray-100 transition-colors" aria-label={t.increase}>
													<Plus size={13} />
												</button>
											</div>
										</div>

										{/* Add to Cart, or Notify Me (back-in-stock email) when sold out; on the bare
										    product URL, a disabled prompt until an option is picked */}
										<div ref={buyCtaRef}>
											{noSelection ? (
												<button disabled className="w-full text-white font-bold text-base py-4 bg-gray-300 cursor-not-allowed rounded-full">
													{t.selectAnOption}
												</button>
											) : inStock ? (
												<button disabled={cartFetcher.state !== "idle"} onClick={addToCart} className={`w-full text-white font-bold text-base py-4 transition-colors cursor-pointer ${cartButtonColor} rounded-full`}>
													{cartButtonLabel}
												</button>
											) : activeVariant ? (
												<BackInStockForm productVariantId={activeVariant.id} locale={locale} defaultEmail={rootData?.activeCustomer?.emailAddress} />
											) : null}
										</div>

										{/* Mobile only: order by WhatsApp (replaces the floating WhatsApp icon on this page) */}
										<a href={whatsappOrderHref} target="_blank" rel="noopener noreferrer" translate="no" className="md:hidden flex items-center justify-center gap-2 w-full bg-[#25D366] hover:bg-[#128C7E] text-white font-bold text-base py-3.5 rounded-full transition-colors">
											<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 flex-shrink-0" aria-hidden="true">
												<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
											</svg>
											{t.orderByWhatsapp}
										</a>

										{isExpressDelivery && (
											<span className="absolute top-0 start-4 -translate-y-1/2 z-10 bg-yellow-400 text-black text-[9px] font-extrabold italic lowercase tracking-wide ps-2.5 pe-4 py-0.5 rounded-s-sm" style={{ clipPath: "polygon(0 0, 100% 0, 85% 100%, 0 100%)" }}>
												{t.quickDelivery}
											</span>
										)}
									</div>

									{/* Wishlist + Share — moved here from the gallery's floating icons */}
									<div className="flex items-center justify-between gap-6">
										<button onClick={() => !noSelection && toggle(wishlistItem)} disabled={noSelection}className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-red-500 transition-colors">
											<Heart size={16} fill={wishlisted ? "currentColor" : "none"} className={wishlisted ? "text-red-500" : ""} />
											{wishlisted ? t.removeFromWishlist : t.addToWishlist}
										</button>
										<div className="relative" ref={shareRef}>
											<button onClick={() => setShowShare((s) => !s)} className={`flex items-center gap-1.5 text-sm transition-colors ${showShare ? "text-primary" : "text-gray-600 hover:text-primary"}`}>
												<Share2 size={16} />
												{t.share}
											</button>
											{showShare && (
												<div className="absolute start-1/2 -translate-x-1/2 top-full mt-2 w-36 bg-white border border-gray-100 rounded-xl shadow-xl overflow-hidden z-20">
													{shareLinks.map((link) => (
														<a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer" onClick={() => setShowShare(false)} className={`flex items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors ${link.color}`}>
															{link.icon}
															{link.label}
														</a>
													))}
													<button onClick={handleCopy} className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 w-full transition-colors border-t border-gray-100">
														<Link2 size={15} className="flex-shrink-0" />
														{copied ? t.copied : t.copyLink}
													</button>
												</div>
											)}
										</div>
									</div>
								</div>
								{/* Bundle offers */}
								{activeVariant && <ProductBundleOffers productId={product.id} triggerVariantId={activeVariant.id} triggerVariantPrice={activeVariant?.priceWithTax || activeVariant?.price || 0} triggerImage={activeVariant?.featuredAsset?.preview || product.featuredAsset?.preview} placement="below" vendureBase={vendureBase} />}

								{/* WhatsApp Inquiry */}
								{/* <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi, I'm interested in this product and would like to enquire:\n\n*${product.name}*\n\n${typeof window !== "undefined" ? window.location.href : ""}`)}`} target="_blank" rel="noopener noreferrer" translate="no" className="flex mt-4 items-center justify-center gap-2 w-full bg-green-500 hover:bg-[#128C7E] text-white font-semibold text-sm py-3 rounded-full transition-colors">
									<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 flex-shrink-0">
										<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
									</svg>
									{t.whatsappEnquiry}
								</a> */}

								{/* Trust badges */}
								<div className="grid grid-cols-2 gap-x-3 gap-y-3 mt-3 p-4 bg-white/50 border border-gray-200 rounded-2xl">
									{t.trustBadges(isExpressDelivery, freeShippingThreshold ?? "99").map((badge, i) => {
										const Icon = TRUST_BADGE_ICONS[i];
										return (
											<div key={badge.title} className={`flex items-start gap-2.5 ${i < 2 ? "pb-3 border-b border-gray-100" : ""}`}>
												<div className="w-8 h-8 rounded-full bg-[#3b8578]/10 flex items-center justify-center flex-shrink-0">
													<Icon size={16} className="text-[#3b8578]" />
												</div>
												<div className="min-w-0 pt-1">
													<div className="text-xs font-semibold text-gray-800 leading-tight">{badge.title}</div>
													<div className="text-[11px] text-gray-500 leading-tight mt-0.5">{badge.subtitle}</div>
												</div>
											</div>
										);
									})}
								</div>
							</div>
						</div>
						{/* end inner 2-col */}

						{/* Mobile only — after the Add to Cart box, as a swipeable row of cards (always visible) */}
						<div className="md:hidden">
							<ProductHighlights highlights={activeVariant?.highlights ?? []} title={t.productHighlights} scroll />
						</div>
					</div>
					{/* end detail column */}
				</div>

				{/* ── Description / Disclaimer / Q&A tabs + Nutrition Facts ──
				    Prefer the selected variant's own values; fall back to the product's
				    defaults only when this variant hasn't got its own override. */}
				{(() => {
					const nutritionInfo = activeVariant?.customFields?.keyInfo ?? "";
					const variantInfo = activeVariant?.customFields?.additionalInfo ?? "";
					const disclaimer = product.customFields?.disclaimer ?? "";
					// The variant's own description replaces the product's (never both); the product
					// description is only a fallback for variants that have none of their own. The
					// parent page (bare URL) keeps the product description even with an option
					// preselected, so it stays the product-family page, distinct from each variant.
					const descriptionHtml = isProductUrl ? product.description || variantInfo : variantInfo.trim() ? variantInfo : (product.description ?? "");
					if (!descriptionHtml && !nutritionInfo && !disclaimer) return null;
					return (
						<div data-pdp-info-grid className="mt-4 md:mt-12 grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-10 items-start">
							<div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
								<ProductInfoTabs description={descriptionHtml} warnings={disclaimer} productId={product.id} productSlug={product.slug} productVariantId={activeVariant?.id ?? null} initialQuestions={initialQuestions} initialQuestionsTotal={initialQuestionsTotal} />
							</div>

							{/* Nutrition Facts */}
							{nutritionInfo && (
								<div className="lg:sticky lg:top-6">
									{/* prose-sm renders tables at 12px but paragraphs/lists at 14px, so
									    the Ingredients/Allergen text looked bigger than the facts table.
									    Paragraphs and list items match the table size; headings unchanged. */}
									<NutritionFacts html={nutritionInfo} />
								</div>
							)}
						</div>
					);
				})()}

				{/* ── More from this brand: every collection this product is in, as a brand x category
				    landing page link. Plain text links (no extra query -- product.collections is
				    already loaded), server-rendered so crawlers see them. ── */}
				{brandFacetValue &&
					(() => {
						const seen = new Set<string>();
						const links = product.collections.filter((c) => c.name !== "__root_collection__" && !seen.has(c.slug) && seen.add(c.slug));
						if (links.length === 0) return null;
						const heading = locale === "ar" ? `المزيد من ${brandFacetValue.name}` : `More from ${brandFacetValue.name}`;
						return (
							<section className="mt-10" aria-label={heading}>
								<h2 className="font-heading text-lg font-extrabold text-black mb-3">
									<Link to={`/brands/${brandFacetValue.code}`} className="hover:underline">
										{heading}
									</Link>
								</h2>
								<ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
									{links.map((c) => (
										<li key={c.id}>
											<Link to={`/brands/${brandFacetValue.code}/${c.slug}`} className="text-blue-600 hover:underline">
												{brandFacetValue.name} {c.name}
											</Link>
										</li>
									))}
								</ul>
							</section>
						);
					})()}

				{/* ── Product video ── */}
				{videoUrl && (
					<div className="mt-12">
						<h2 className="font-heading text-xl font-extrabold text-black mb-4">{t.productVideo}</h2>
						<div className="aspect-video rounded-2xl overflow-hidden bg-gray-100 shadow-sm max-w-2xl">
							<iframe src={videoUrl} title={`${product.name} video`} className="w-full h-full" allowFullScreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" />
						</div>
					</div>
				)}
			</div>
			{/* ── Comparison table ── */}
			{comparisonGroupId && (
				<div className="container mx-auto px-4 mt-12">
					<ProductComparisonTable comparisonGroupId={comparisonGroupId} flavorOption={comparisonFlavorOption} vendureBase={vendureBase} currentProductId={product.id} />
				</div>
			)}
			{/* ── Ratings & Reviews ── */}
			<div className="container mx-auto px-4 mt-12 mb-10">{ratingSummary && ratingSummary.totalReviews > 0 ? <RatingPanel summary={ratingSummary} productSlug={product.slug} productName={product.name} initialReviews={initialReviews} onWrite={() => setWriteReviewOpen(true)} onOpenAll={openAllReviews} /> : <NoReviews onWrite={() => setWriteReviewOpen(true)} />}</div>
			{writeReviewOpen && <WriteReviewModal pageSlug={pageSlug} productId={product.id} customer={rootData?.activeCustomer ?? null} onClose={() => setWriteReviewOpen(false)} />}
			{allReviewsFilters && ratingSummary && (
				<AllReviewsModal
					productSlug={product.slug}
					productName={product.name}
					summary={ratingSummary}
					initialFilters={allReviewsFilters}
					isLoggedIn={!!rootData?.activeCustomer}
					onWrite={() => {
						setAllReviewsFilters(null);
						setWriteReviewOpen(true);
					}}
					onClose={() => setAllReviewsFilters(null)}
				/>
			)}

			{similarProducts.length > 0 && (
				<HomeTopSelling
					products={similarProducts}
					vendureBase={vendureBase}
					title={
						<>
							<strong>{t.youMay}</strong> <span className="font-light">{t.alsoLike}</span>
						</>
					}
				/>
			)}
			<RecentlyViewed vendureBase={vendureBase} excludeProductId={product.id} />

			{/* Mobile only: sticky bottom bar with price + Add to Cart, while the buy box's own
			    button is off screen. With no option picked (or sold out) the button scrolls back
			    to the buy box instead. The spacer keeps the footer clear of the bar. */}
			<div className="md:hidden h-20" aria-hidden="true" />
			<div className={`md:hidden fixed inset-x-0 bottom-0 z-40 bg-white border-t border-gray-200 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-3 transition-transform duration-200 ${buyCtaVisible ? "translate-y-full pointer-events-none" : "translate-y-0"}`} aria-hidden={buyCtaVisible}>
				<div className="min-w-0 shrink-0">
					{subscribing && subscribePrice !== null && price !== null ? (
						// Subscribe & Save selected: show what the customer will actually pay.
						<>
							<div className="text-lg font-black text-orange-500 leading-tight">{formatCurrency(subscribePrice, currencyCode, locale)}</div>
							<div className="text-xs text-gray-400 line-through">{formatCurrency(price, currencyCode, locale)}</div>
						</>
					) : (
						<>
							<div className="text-lg font-black text-black leading-tight">{price !== null ? formatCurrency(price, currencyCode, locale) : fromPrice !== null ? t.fromPrice(formatCurrency(fromPrice, currencyCode, locale)) : "-"}</div>
							{hasDiscount && rrp !== null && <div className="text-xs text-gray-400 line-through">{formatCurrency(rrp, currencyCode, locale)}</div>}
						</>
					)}
				</div>
				{!noSelection && inStock ? (
					<button disabled={cartFetcher.state !== "idle"} onClick={addToCart} tabIndex={buyCtaVisible ? -1 : 0} className={`flex-1 max-w-[50%] ms-auto text-white font-bold text-base py-3 rounded-full transition-colors ${cartButtonColor}`}>
						{cartButtonLabel}
					</button>
				) : (
					<button onClick={() => buyCtaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })} tabIndex={buyCtaVisible ? -1 : 0} className="flex-1 max-w-[50%] ms-auto text-white font-bold text-base py-3 rounded-full bg-gray-400">
						{noSelection ? t.selectAnOption : t.outOfStock}
					</button>
				)}
			</div>
		</>
	);
}

// ── Shared helpers ──────────────────────────────────────────────────────────

function Stars({ value, size = 14 }: { value: number; size?: number }) {
	const t = PDP_COPY[getLocaleFromPathname(useLocation().pathname)];
	return (
		<span className="flex items-center gap-0.5" aria-label={t.starsOutOf5(value)}>
			{[1, 2, 3, 4, 5].map((s) => {
				const fill = value >= s ? 1 : value >= s - 0.5 ? 0.5 : 0;
				return (
					<span key={s} className="relative inline-block" style={{ width: size, height: size }}>
						<Star size={size} className="text-gray-200" fill="currentColor" />
						{fill > 0 && (
							<span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
								<Star size={size} className="text-amber-400" fill="currentColor" />
							</span>
						)}
					</span>
				);
			})}
		</span>
	);
}

function formatDate(iso: string, locale: "en" | "ar" = "en") {
	return new Date(iso).toLocaleDateString(locale === "ar" ? "ar-QA" : "en-US", { year: "numeric", month: "long", day: "numeric" });
}

function ReviewCard({ review, productName, compact = false, onVote, isLoggedIn }: { review: ReviewItem; productName: string; compact?: boolean; onVote?: (id: string, vote: "HELPFUL" | "NOT_HELPFUL") => void; isLoggedIn?: boolean }) {
	const locale = getLocaleFromPathname(useLocation().pathname);
	const t = PDP_COPY[locale];
	return (
		<div className={`border border-gray-100 rounded-xl p-4 md:p-5 bg-white ${compact ? "" : "shadow-sm"}`}>
			<div className="flex items-start justify-between gap-3 mb-2">
				<div>
					<Stars value={review.rating} size={13} />
					{review.title && <p className="font-semibold text-sm text-gray-900 mt-1">{review.title}</p>}
				</div>
				{review.isVerifiedPurchase && (
					<span className="flex items-center gap-1 text-[11px] text-green-700 bg-green-50 border border-green-100 rounded-full px-2 py-0.5 shrink-0">
						<BadgeCheck size={11} />
						{t.verified}
					</span>
				)}
			</div>
			<p className={`text-sm text-gray-700 leading-relaxed ${compact ? "line-clamp-4" : ""}`}>{review.body}</p>
			{review.images.length > 0 && (
				<div className="flex gap-2 mt-3 flex-wrap">
					{review.images.slice(0, 4).map((img, i) => (
						<img key={i} src={img.url} alt={`${t.customerPhotoAlt} - ${productName}`} className="w-16 h-16 object-cover rounded-lg border border-gray-100" loading="lazy" />
					))}
				</div>
			)}
			<div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-50 flex-wrap gap-2">
				<div className="text-xs text-gray-400">
					<span className="font-medium text-gray-600">{review.authorName}</span>
					{review.authorLocation && <span> · {review.authorLocation}</span>}
					<span> · {formatDate(review.createdAt, locale)}</span>
				</div>
				{onVote && isLoggedIn ? (
					<div className="flex items-center gap-3 text-xs text-gray-400">
						<span>{t.helpfulQuestion}</span>
						<button onClick={() => onVote(review.id, "HELPFUL")} className={`flex items-center gap-1 hover:text-green-600 transition-colors ${review.myVote === "HELPFUL" ? "text-green-600 font-medium" : ""}`}>
							<ThumbsUp size={12} /> {review.helpfulCount}
						</button>
						<button onClick={() => onVote(review.id, "NOT_HELPFUL")} className={`flex items-center gap-1 hover:text-red-500 transition-colors ${review.myVote === "NOT_HELPFUL" ? "text-red-500 font-medium" : ""}`}>
							<ThumbsDown size={12} /> {review.notHelpfulCount}
						</button>
					</div>
				) : review.helpfulCount > 0 ? (
					<span className="text-xs text-gray-400 flex items-center gap-1">
						<ThumbsUp size={11} /> {review.helpfulCount} {t.helpfulSuffix}
					</span>
				) : null}
			</div>
		</div>
	);
}

// ── No Reviews ───────────────────────────────────────────────────────────────

// ── Rating Summary Badge (hover dropdown) ────────────────────────────────────

function RatingSummaryBadge({ summary, onOpenAll }: { summary: ProductRatingSummary; onOpenAll: () => void }) {
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	const maxCount = Math.max(...summary.distribution.map((d) => d.count), 1);
	const t = PDP_COPY[getLocaleFromPathname(useLocation().pathname)];

	useEffect(() => {
		function onClickOutside(e: MouseEvent) {
			if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
		}
		document.addEventListener("mousedown", onClickOutside);
		return () => document.removeEventListener("mousedown", onClickOutside);
	}, []);

	return (
		<div ref={ref} className="relative inline-block" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
			<button onClick={() => setOpen((v) => !v)} className="flex items-center gap-1.5 cursor-pointer" aria-expanded={open} aria-haspopup="true">
				<Stars value={summary.averageRating} size={14} />
				<span className="text-sm text-gray-600 font-medium">
					{summary.totalReviews.toLocaleString()} {t.reviewsCap}
				</span>
				<ChevronDown size={13} className={`text-gray-400 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
			</button>

			{open && (
				<div className="absolute start-0 top-full z-30 w-64 pt-1" role="dialog" aria-label={t.ratingSummary}>
					<div className="bg-white border border-gray-100 rounded-2xl shadow-xl p-4">
						{/* Score row */}
						<div className="flex items-center gap-3 mb-3 pb-3 border-b border-gray-100">
							<span className="text-3xl font-black text-gray-900">{summary.averageRating.toFixed(1)}</span>
							<div>
								<Stars value={summary.averageRating} size={14} />
								<p className="text-xs text-gray-400 mt-0.5">
									{summary.totalReviews.toLocaleString()} {t.reviews}
								</p>
							</div>
						</div>

						{/* Distribution bars */}
						<div className="space-y-1.5 mb-4">
							{[5, 4, 3, 2, 1].map((star) => {
								const count = summary.distribution.find((d) => d.rating === star)?.count ?? 0;
								const pct = Math.round((count / maxCount) * 100);
								return (
									<div key={star} className="flex items-center gap-2">
										<span className="text-xs text-gray-500 w-4 text-end shrink-0">{star}</span>
										<Star size={10} className="text-amber-400 shrink-0" fill="currentColor" />
										<div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
											<div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
										</div>
										<span className="text-xs text-gray-400 w-10 shrink-0 text-end">{count.toLocaleString()}</span>
									</div>
								);
							})}
						</div>

						<button
							type="button"
							onClick={() => {
								setOpen(false);
								onOpenAll();
							}}
							className="block w-full text-center bg-[#3b8578] hover:bg-[#2e6b61] text-white text-sm font-semibold py-2.5 rounded-full transition-colors"
						>
							{t.seeCustomerReviews}
						</button>
					</div>
				</div>
			)}
		</div>
	);
}

// ── No Reviews ───────────────────────────────────────────────────────────────

function NoReviews({ onWrite }: { onWrite: () => void }) {
	const t = PDP_COPY[getLocaleFromPathname(useLocation().pathname)];
	return (
		<section aria-label={t.customerReviewsAria}>
			<h2 className="font-heading text-xl font-extrabold text-black mb-6">{t.customerReviews}</h2>
			<div className="border border-dashed border-amber-300 rounded-2xl px-6 py-10 flex flex-col items-center text-center gap-5 bg-amber-50/40">
				<div className="flex items-center gap-1">
					{[1, 2, 3, 4, 5].map((s) => (
						<Star key={s} size={28} className="text-amber-300" strokeWidth={1.5} />
					))}
				</div>
				<p className="text-gray-500 text-sm">{t.noOneReviewedYet}</p>
				<button type="button" onClick={onWrite} className="text-primary underline font-semibold text-sm hover:text-primary/80 transition-colors">
					{t.writeAReview}
				</button>
			</div>
		</section>
	);
}

// ── Rating Panel ────────────────────────────────────────────────────────────

function getSortOptions(t: (typeof PDP_COPY)[keyof typeof PDP_COPY]): { value: ReviewSortOrder; label: string }[] {
	return [
		{ value: "MOST_RELEVANT", label: t.sortMostRelevant },
		{ value: "NEWEST", label: t.sortNewest },
		{ value: "HIGHEST_RATED", label: t.sortHighestRated },
		{ value: "LOWEST_RATED", label: t.sortLowestRated },
		{ value: "MOST_HELPFUL", label: t.sortMostHelpful },
	];
}

// productSlug (always the base product slug) feeds the data fetch — reviews
// are a shared, product-level pool, so the aggregate query has to stay on the
// same slug regardless of variant. Writing a review and browsing every review
// happen in popups on this page (onWrite / onOpenAll), never on a separate URL.
function RatingPanel({ summary, productSlug, productName, initialReviews, onWrite, onOpenAll }: { summary: ProductRatingSummary; productSlug: string; productName: string; initialReviews: ReviewItem[]; onWrite: () => void; onOpenAll: (filters?: Partial<ReviewFilters>) => void }) {
	const t = PDP_COPY[getLocaleFromPathname(useLocation().pathname)];
	const SORT_OPTIONS = getSortOptions(t);
	const maxCount = Math.max(...summary.distribution.map((d) => d.count), 1);

	// Auth
	const rootData = useSession();
	const isLoggedIn = !!rootData?.activeCustomer;

	const [sort, setSort] = useState<ReviewSortOrder>("MOST_RELEVANT");
	const reviewsFetcher = useFetcher<{ reviews: ReviewItem[]; totalItems: number }>();

	// No mount-time fetch — the loader already fetched the first (MOST_RELEVANT)
	// page of reviews server-side (initialReviews), so this content is present in
	// the initial HTML instead of appearing only after a client fetch. This
	// fetcher is only used for an actual sort change from here on.
	function handleSortChange(newSort: ReviewSortOrder) {
		setSort(newSort);
		reviewsFetcher.load(`/api/product-reviews?slug=${productSlug}&sort=${newSort}&take=5`);
	}

	const reviews: ReviewItem[] = reviewsFetcher.data?.reviews ?? initialReviews;
	const totalReviews = reviewsFetcher.data?.totalItems ?? summary.totalReviews;
	const loading = reviewsFetcher.state !== "idle";

	// Optimistic vote overrides: reviewId → patched fields
	const [voteOverrides, setVoteOverrides] = useState<Record<string, Partial<ReviewItem>>>({});

	const voteFetcher = useFetcher<{ ok: boolean }>();
	function handleVote(reviewId: string, vote: "HELPFUL" | "NOT_HELPFUL") {
		const base = reviews.find((x) => x.id === reviewId);
		if (!base) return;
		const current = { ...base, ...voteOverrides[reviewId] };
		const toggling = current.myVote === vote;
		const nextVote = toggling ? null : vote;
		const hDelta = vote === "HELPFUL" ? (toggling ? -1 : 1) : current.myVote === "HELPFUL" ? -1 : 0;
		const nhDelta = vote === "NOT_HELPFUL" ? (toggling ? -1 : 1) : current.myVote === "NOT_HELPFUL" ? -1 : 0;
		setVoteOverrides((prev) => ({
			...prev,
			[reviewId]: { myVote: nextVote, helpfulCount: current.helpfulCount + hDelta, notHelpfulCount: current.notHelpfulCount + nhDelta },
		}));
		voteFetcher.submit({ _intent: "vote", reviewId, vote }, { method: "POST", action: "/api/reviews", encType: "application/json" });
	}

	const displayReviews = reviews.map((r) => (voteOverrides[r.id] ? { ...r, ...voteOverrides[r.id] } : r));

	return (
		<section aria-label={t.customerReviewsAria}>
			{/* Header */}
			<div className="flex items-center justify-between gap-4 mb-6">
				<h2 className="font-heading text-xl font-extrabold text-black">{t.customerReviews}</h2>
				<button type="button" onClick={onWrite} className="shrink-0 bg-black hover:bg-gray-800 text-white font-semibold text-sm px-5 py-2 rounded-full transition-colors">
					{t.writeAReview}
				</button>
			</div>

			<div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-8 items-start">
				{/* Left sidebar */}
				<div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-5">
					<div className="flex flex-col items-center py-2">
						<span className="text-5xl font-black text-gray-900">{summary.averageRating.toFixed(1)}</span>
						<Stars value={summary.averageRating} size={18} />
						<span className="text-xs text-gray-500 mt-1">
							{summary.totalReviews.toLocaleString()} {t.reviews}
						</span>
					</div>

					<div className="space-y-1.5">
						{[5, 4, 3, 2, 1].map((star) => {
							const count = summary.distribution.find((d) => d.rating === star)?.count ?? 0;
							const pct = Math.round((count / maxCount) * 100);
							return (
								<button type="button" key={star} onClick={() => onOpenAll({ rating: star })} className="flex items-center gap-2 w-full group rounded-lg px-1 py-0.5 hover:bg-gray-50 transition-colors">
									<span className="text-xs text-gray-500 w-4 text-end shrink-0">{star}</span>
									<Star size={10} className="text-amber-400 shrink-0" fill="currentColor" />
									<div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
										<div className="h-full bg-amber-400 rounded-full group-hover:bg-amber-500 transition-all" style={{ width: `${pct}%` }} />
									</div>
									<span className="text-xs text-gray-400 w-12 shrink-0 text-end">{count.toLocaleString()}</span>
								</button>
							);
						})}
					</div>

					<div>
						<p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{t.filter}</p>
						<div className="space-y-1">
							<button type="button" onClick={() => onOpenAll({ verified: true })} className="flex items-center gap-2 w-full text-sm px-2 py-1.5 rounded-lg hover:bg-gray-50 text-gray-600 transition-colors">
								<BadgeCheck size={13} />
								{t.verifiedOnly}
							</button>
							<button type="button" onClick={() => onOpenAll({ images: true })} className="flex items-center gap-2 w-full text-sm px-2 py-1.5 rounded-lg hover:bg-gray-50 text-gray-600 transition-colors">
								<ImagePlus size={13} />
								{t.withPhotos}
							</button>
						</div>
					</div>
				</div>

				{/* Right — sort + reviews */}
				<div id="reviews" className="space-y-3">
					<div className="flex items-center justify-between gap-3 pb-1">
						<span className="text-sm text-gray-500">
							{totalReviews.toLocaleString()} {t.reviews}
						</span>
						<SortDropdown options={SORT_OPTIONS} value={sort} onChange={handleSortChange} />
					</div>

					{loading && reviews.length === 0 ? (
						<div className="space-y-3">
							{[1, 2, 3].map((i) => (
								<div key={i} className="border border-gray-100 rounded-xl p-5 bg-white shadow-sm animate-pulse">
									<div className="h-3 bg-gray-100 rounded w-24 mb-3" />
									<div className="h-3 bg-gray-100 rounded w-full mb-2" />
									<div className="h-3 bg-gray-100 rounded w-3/4" />
								</div>
							))}
						</div>
					) : displayReviews.length > 0 ? (
						displayReviews.map((r) => <ReviewCard key={r.id} review={r} productName={productName} onVote={handleVote} isLoggedIn={isLoggedIn} />)
					) : (
						<p className="text-sm text-gray-400 py-4">{t.noReviewsYet}</p>
					)}

					{totalReviews > 5 && (
						<div className="pt-2">
							<button type="button" onClick={() => onOpenAll()} className="w-full block text-center bg-[#3b8578] hover:bg-[#2e6b61] text-white font-semibold text-sm py-3 rounded-full transition-colors">
								{t.moreReviews(totalReviews.toLocaleString())}
							</button>
						</div>
					)}
				</div>
			</div>
		</section>
	);
}
