import { Fragment, useEffect, useState } from "react";
import { useLocation } from "react-router";
import Link from "~/components/LocaleLink";
import VendureImage from "~/components/VendureImage";
import { formatBundleSavings, type ActiveBundleOffer } from "~/graphql/bundle";
import { getLocaleFromPathname } from "~/lib/i18n";
import { useInView } from "~/hooks/useInView";

// Client-fetched (not in the home loader's SSR payload) and lazy, same pattern as
// HomeTrending: a skeleton holds the spot and the fetch starts only when it scrolls
// near the viewport. Lists only bundles marked "Featured" in the admin, and only
// renders when MORE than 1 is featured: a single bundle isn't worth a home-page
// row; the /bundles page (linked from the main menu) covers it. In that case the
// skeleton collapses; it sits near the bottom of the page, so that's below the fold.
const MIN_BUNDLES = 2;

const COPY = {
	en: { title: "Bundle Deals", viewAll: "View All", viewAllLabel: "View all bundle deals", items: (n: number) => `${n} products`, cta: "View bundle" },
	ar: { title: "عروض الباقات", viewAll: "عرض الكل", viewAllLabel: "عرض جميع عروض الباقات", items: (n: number) => `${n} منتجات`, cta: "عرض الباقة" },
} as const;

export default function HomeBundleDeals({ vendureBase }: { vendureBase: string }) {
	const locale = getLocaleFromPathname(useLocation().pathname);
	const [bundles, setBundles] = useState<ActiveBundleOffer[] | null>(null);
	const { ref, inView } = useInView<HTMLElement>();

	useEffect(() => {
		if (!inView) return;
		let cancelled = false;
		fetch(`/api/bundle?active=1&lang=${locale}`)
			.then((r): Promise<{ activeBundleOffers: ActiveBundleOffer[] } | null> => (r.ok ? r.json() : Promise.resolve(null)))
			.then((data) => {
				if (!cancelled) setBundles(data?.activeBundleOffers ?? []);
			})
			.catch(() => {
				if (!cancelled) setBundles([]);
			});
		return () => {
			cancelled = true;
		};
	}, [locale, inView]);

	if (!bundles) {
		return (
			<section ref={ref} aria-hidden="true" className="py-2 md:py-4 container mx-auto px-4">
				<div className="h-7 w-40 bg-black/10 rounded mb-4 md:mb-5 animate-pulse" />
				<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
					{[...Array(4)].map((_, i) => (
						<div key={i} className={`rounded-2xl border border-gray-100 overflow-hidden ${i > 0 ? "hidden sm:block" : ""} ${i > 1 ? "sm:hidden lg:block" : ""}`}>
							<div className="aspect-square w-full bg-black/10 animate-pulse" />
							<div className="p-4 space-y-2">
								<div className="h-4 w-3/4 bg-black/10 rounded animate-pulse" />
								<div className="h-3 w-1/2 bg-black/10 rounded animate-pulse" />
							</div>
						</div>
					))}
				</div>
			</section>
		);
	}
	if (bundles.length < MIN_BUNDLES) return null;
	const t = COPY[locale];

	return (
		<section className="py-2 md:py-4 container mx-auto px-4" aria-labelledby="home-bundle-deals-title">
			<div className="mb-4 md:mb-5 flex items-center justify-between gap-4">
				<h2 id="home-bundle-deals-title" className="font-heading2 text-2xl font-extrabold text-black">
					{t.title}
				</h2>
				<Link to="/bundles" aria-label={t.viewAllLabel} className="flex-shrink-0 inline-flex items-center rounded-full border border-black text-black font-bold text-xs px-4 py-1.5 hover:bg-black hover:text-white transition-colors">
					{t.viewAll}
				</Link>
			</div>

			<ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
				{bundles.map((bundle) => (
					<li key={bundle.id}>
						<BundleCard bundle={bundle} vendureBase={vendureBase} locale={locale} />
					</li>
				))}
			</ul>
		</section>
	);
}

function BundleCard({ bundle, vendureBase, locale }: { bundle: ActiveBundleOffer; vendureBase: string; locale: "en" | "ar" }) {
	const t = COPY[locale];
	const href = bundle.triggerProduct ? `/products/${bundle.triggerProduct.variantSlug ?? bundle.triggerProduct.slug}` : "/bundles";
	const items = [...bundle.items].sort((a, b) => a.sortOrder - b.sortOrder);
	// Trigger product first, then each bundle item, as a "A + B + C" image row.
	const thumbs = [
		...(bundle.triggerProduct ? [{ key: `t-${bundle.triggerProduct.id}`, src: bundle.triggerProduct.featuredAsset?.preview ?? "", alt: bundle.triggerProduct.name, qty: 1 }] : []),
		...items.map((i) => ({ key: i.productVariantId, src: i.featuredAsset?.preview ?? "", alt: i.productName, qty: i.requiredQuantity })),
	];

	return (
		<Link to={href} className="group bg-white rounded-2xl flex flex-col h-full border border-gray-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
			{/* Edge-to-edge square image area like the /bundles page card, badges
			    floating over it. The bundle's own image (admin "Image" field) fills
			    it when set; otherwise the products themselves as an "A + B + C" row. */}
			<div className="relative aspect-square flex items-center justify-center bg-gray-50 overflow-hidden">
				<span className="absolute top-2 start-2 z-10 bg-lime-300 text-black text-[11px] font-bold px-3 py-1 rounded-full">{formatBundleSavings(bundle, locale)}</span>
				<span className="absolute top-2 end-2 z-10 bg-white rounded-full px-2 py-1 shadow-sm text-[11px] font-semibold text-gray-800">{t.items(thumbs.length)}</span>
			{bundle.imageUrl ? (
				<VendureImage src={bundle.imageUrl} vendureBase={vendureBase} alt={bundle.name} width={300} height={300} objectFit="contain" imgClassName="mix-blend-multiply group-hover:scale-105 transition-transform duration-300" />
			) : (
			<div className="flex items-center justify-center gap-1">
				{thumbs.map((thumb, i) => (
					<Fragment key={thumb.key}>
						{i > 0 && <span className="text-lg font-bold text-gray-300" aria-hidden="true">+</span>}
						<div className="relative w-[72px] h-[72px] flex-none rounded-xl bg-white">
							{thumb.src ? (
								<VendureImage src={thumb.src} vendureBase={vendureBase} alt={thumb.alt} width={72} height={72} objectFit="contain" imgClassName="mix-blend-multiply" />
							) : (
								<div className="w-full h-full rounded-xl bg-gray-100" />
							)}
							{thumb.qty > 1 && <span className="absolute -top-1 -end-1 bg-primary text-white text-[10px] font-bold rounded-full px-1.5 py-0.5">{thumb.qty}×</span>}
						</div>
					</Fragment>
				))}
			</div>
			)}
			</div>

			<div className="flex flex-col flex-1 p-4">
				<h3 className="text-sm font-bold text-gray-900 group-hover:text-primary transition-colors line-clamp-2">{bundle.name}</h3>
				{bundle.description && <p className="text-xs text-gray-500 mt-1 line-clamp-2">{bundle.description}</p>}
				<span className="mt-auto pt-3 text-xs font-semibold text-primary">
					{t.cta} <span className="inline-block rtl:rotate-180">→</span>
				</span>
			</div>
		</Link>
	);
}
