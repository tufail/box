import { useEffect, useLayoutEffect, useRef } from "react";
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useFetcher, useLoaderData, useLocation, useNavigationType } from "react-router";

import type { Route } from "./+types/root";
import "./app.css";
import MainLayout from "./layouts/MainLayout";
import NavigationProgress from "./components/NavigationProgress";
import { CartProvider } from "./context/CartContext";
import { NotificationProvider, useNotification } from "./context/NotificationContext";
import { WishlistProvider } from "./context/WishlistContext";
import { graphqlRequest } from "workers/graphqlClient";
import { GET_MEGA_MENU, type MegaMenuData } from "./graphql/megamenu";
import { SessionProvider, useSession } from "./context/SessionContext";
import { GET_PAGE_SECTIONS, type PageSectionsData, type PageSection } from "./graphql/pages";
import { SITE_NAME, SITE_URL } from "./lib/seo";
import { BUSINESS_CR_NUMBER } from "./lib/business";
import { getLocaleFromPathname, stripLocalePrefix } from "./lib/i18n";

// Rendered on every page — establishes NutriBox as a single consistent entity for
// Google's Knowledge Graph and for AI systems (ChatGPT/Gemini/Claude) grounding
// answers about the business, rather than each page describing itself in isolation.
// ["Store", "OnlineStore"] because NutriBox is both: a real physical storefront
// (Al Sadd, used for pickup -- see address below) covered by "Store" (a
// LocalBusiness subtype, which is what keeps it eligible for Maps/local-pack
// results), plus a genuine online storefront covered by "OnlineStore" (an
// OnlineBusiness subtype). A Google-suggested draft also proposed
// "HealthAndBeautyShop" as a type, but that string isn't real schema.org (the
// closest real one, HealthAndBeautyBusiness, only covers salons/spas/gyms, not
// retail), so it's deliberately left out rather than shipping a semantic mismatch.
const ORGANIZATION_JSON_LD = {
	"@context": "https://schema.org",
	"@type": ["Store", "OnlineStore"],
	name: SITE_NAME,
	alternateName: ["NutriBox Supplements Doha", "NutriBox Qatar Protein & Beauty Store"],
	description: "Shop authentic sports nutrition, protein powders, vitamins, health supplements, wellness essentials, and premium collagen and beauty products online in Qatar with NutriBox.",
	url: SITE_URL,
	logo: `${SITE_URL}/images/logo.png`,
	image: `${SITE_URL}/images/logo.png`,
	"@id": SITE_URL,
	priceRange: "$$",
	currenciesAccepted: "QAR",
	paymentAccepted: "Cash, Credit Card",
	knowsAbout: ["Sports Nutrition", "Dietary Supplements", "Whey Protein Isolate", "Nutricosmetics", "Marine Collagen Gel", "Hair Skin and Nails Vitamins", "Wellness and Beauty Products"],
	// Matches the address used everywhere else on the site (Footer.tsx's store
	// address line, checkout.tsx's pickup address streetLine1) — a Google-
	// suggested draft had it reordered ("343 Al Sadd St, Building No. 41, 1st
	// Floor, Office No. 2") plus a redundant containedInPlace nested Place
	// duplicating the same building under a different string; both dropped so
	// there's exactly one address text for this business site-wide.
	address: {
		"@type": "PostalAddress",
		streetAddress: "AK Group Building Office no 2, 1st Floor Building No. 41, 343 Al Sadd St",
		addressLocality: "Doha",
		addressCountry: "QA",
	},
	// "Store" is a LocalBusiness subtype -- without an explicit areaServed, the
	// default assumption is that a local business only serves the vicinity of its
	// listed address (Doha). Orders ship nationwide, so this states that plainly
	// rather than letting it default to Doha-only.
	areaServed: "QA",
	// Qatar Commercial Registration number, only once it's filled in (~/lib/business).
	...(BUSINESS_CR_NUMBER
		? { identifier: { "@type": "PropertyValue", propertyID: "Qatar Commercial Registration (CR)", value: BUSINESS_CR_NUMBER } }
		: {}),
	// Top-level telephone is what Google reads for a LocalBusiness (contactPoint
	// alone isn't enough); hasMap points at the store's Google Maps listing (same
	// cid as the Contact page's embedded map).
	telephone: "+974-7015-7900",
	email: "sales@nutribox.qa",
	hasMap: "https://www.google.com/maps?cid=14438553157542370874",
	// From the Google Business Profile (same cid as hasMap). Note: an admin
	// "Office Latitude" field once held 25.0603658 -- a typo ~25km south of the
	// store; the correct value is 25.2803658.
	geo: { "@type": "GeoCoordinates", latitude: 25.2803658, longitude: 51.5001443 },
	contactPoint: {
		"@type": "ContactPoint",
		telephone: "+974-7015-7900",
		email: "sales@nutribox.qa",
		contactType: "customer service",
		areaServed: "QA",
	},
	// Must match the Google Business Profile hours exactly (verified 2026-11-27):
	// Sat-Thu 11:00-22:00, Fri 15:30-21:30. Also shown in Footer.tsx,
	// contact-us.tsx and llms.txt.ts -- change all together.
	openingHoursSpecification: [
		{
			"@type": "OpeningHoursSpecification",
			dayOfWeek: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"],
			opens: "11:00",
			closes: "22:00",
		},
		{
			"@type": "OpeningHoursSpecification",
			dayOfWeek: "Friday",
			opens: "15:30",
			closes: "21:30",
		},
	],
	// Matches Footer.tsx's socialLinks exactly — all four real profiles. The
	// Google-suggested draft had genericized these to bare "https://facebook.com" /
	// "https://tiktok.com" placeholders, so the real profile URLs are kept here.
	sameAs: ["https://www.facebook.com/nutribox.qa", "https://www.instagram.com/nutribox.qa/", "https://www.tiktok.com/@nutribox.qa", "https://share.google/m4uyBRqwEYe654INv"],
};

// useLayoutEffect warns ("does nothing on the server") when it runs during SSR —
// this falls back to useEffect there and only uses the real layout effect once
// in the browser, the standard fix for that warning.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const PENDING_REFERRAL_CODE_KEY = "pendingReferralCode";

// Captures a "Share & Earn" link's `?ref=CODE` on any page (the referral email
// points at the homepage, but this covers a friend landing anywhere), and applies
// it via the existing Loyalty applyReferralCode mutation once the visitor has a
// session. That's deliberately NOT at the registration form — a new signup isn't
// authenticated until they verify their email (or sign up via Google/Facebook,
// which authenticates immediately) — so this fires from a global effect keyed off
// activeCustomer instead of any single auth entry point. Rendered inside
// NotificationProvider (not in App() itself) purely so it can call useNotification.
function ReferralCapture() {
	const { activeCustomer } = useSession();
	const location = useLocation();
	const fetcher = useFetcher<{ error?: string; referral?: unknown }>();
	const { notify } = useNotification();
	const appliedThisSession = useRef(false);
	const locale = getLocaleFromPathname(location.pathname);

	useEffect(() => {
		const ref = new URLSearchParams(location.search).get("ref");
		if (!ref) return;
		try {
			localStorage.setItem(PENDING_REFERRAL_CODE_KEY, ref);
		} catch {
			// localStorage unavailable (private mode / blocked) — the referral simply
			// isn't captured for this visit; nothing else to do about it.
		}
	}, [location.search]);

	useEffect(() => {
		if (!activeCustomer || appliedThisSession.current) return;
		let pending: string | null = null;
		try {
			pending = localStorage.getItem(PENDING_REFERRAL_CODE_KEY);
		} catch {
			return;
		}
		if (!pending) return;
		// Mark applied and clear storage *before* the request resolves — this is a
		// one-shot, best-effort attempt. A rejection (self-referral, already applied,
		// stale code) is terminal either way, so there's nothing to gain by retrying.
		appliedThisSession.current = true;
		try {
			localStorage.removeItem(PENDING_REFERRAL_CODE_KEY);
		} catch {
			// best-effort cleanup
		}
		fetcher.submit({ _intent: "applyReferralCode", code: pending }, { method: "post", encType: "application/json", action: "/api/loyalty" });
		// fetcher intentionally omitted — its identity changes every render, and the
		// pending-code check above already makes this effect run at most once.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [activeCustomer]);

	useEffect(() => {
		if (fetcher.state !== "idle" || !fetcher.data) return;
		// Silent on failure (stale/self/already-applied code) — a background referral
		// attempt should never interrupt the page the customer actually came for.
		if (fetcher.data.referral) {
			notify(locale === "ar" ? "تم تطبيق رمز الإحالة! ستحصلان أنتما وصديقك على مكافآت بعد تأكيد أول طلب له." : "Referral code applied! You and your friend will both earn rewards once their first order is confirmed.", "success");
		}
	}, [fetcher.state, fetcher.data, notify, locale]);

	return null;
}

export const links: Route.LinksFunction = () => [
	{ rel: "preconnect", href: "https://fonts.googleapis.com" },
	{ rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
	{
		rel: "stylesheet",
		href: "https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;500;600;700;800&family=Urbanist:wght@700;800;900&family=Merriweather:ital,wght@0,400;0,700;0,900;1,400&family=Noto+Sans+Arabic:wght@400;500;600;700;800;900&display=swap",
	},
	{ rel: "icon", type: "image/x-icon", href: "/favicon.ico" },
	{ rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
	{ rel: "apple-touch-icon", sizes: "57x57", href: "/apple-icon-57x57.png" },
	{ rel: "apple-touch-icon", sizes: "60x60", href: "/apple-icon-60x60.png" },
	{ rel: "apple-touch-icon", sizes: "72x72", href: "/apple-icon-72x72.png" },
	{ rel: "apple-touch-icon", sizes: "76x76", href: "/apple-icon-76x76.png" },
	{ rel: "apple-touch-icon", sizes: "114x114", href: "/apple-icon-114x114.png" },
	{ rel: "apple-touch-icon", sizes: "120x120", href: "/apple-icon-120x120.png" },
	{ rel: "apple-touch-icon", sizes: "144x144", href: "/apple-icon-144x144.png" },
	{ rel: "apple-touch-icon", sizes: "152x152", href: "/apple-icon-152x152.png" },
	{ rel: "apple-touch-icon", sizes: "180x180", href: "/apple-icon-180x180.png" },
	{ rel: "icon", type: "image/png", sizes: "192x192", href: "/android-icon-192x192.png" },
	{ rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png" },
	{ rel: "icon", type: "image/png", sizes: "96x96", href: "/favicon-96x96.png" },
	{ rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16x16.png" },
	{ rel: "manifest", href: "/manifest.json" },
];

export async function loader({ context, request }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	const locale = getLocaleFromPathname(new URL(request.url).pathname);
	const [megaMenuResult, pageSectionsResult] = await Promise.allSettled([
		graphqlRequest<MegaMenuData>(env, GET_MEGA_MENU, { slug: "main-nav" }, { request, cf: { cacheTtl: 300, cacheEverything: true } }),
		// Locale is baked into the cache key via the request URL (/ar/* vs /*), so caching
		// per-locale response bodies here is still safe.
		graphqlRequest<PageSectionsData>(env, GET_PAGE_SECTIONS, { languageCode: locale }, { request, cf: { cacheTtl: 600, cacheEverything: true } }),
	]);

	const rawSections = pageSectionsResult.status === "fulfilled" ? (pageSectionsResult.value.data.getPageSections?.items ?? []) : [];

	const pageSections: PageSection[] = rawSections
		.filter((s) => s.position === "DEFAULT")
		.sort((a, b) => a.orderId - b.orderId)
		.map((section) => ({
			...section,
			pages: section.pages.filter((p) => p.active).sort((a, b) => a.orderId - b.orderId),
		}));

	return {
		megaMenu: megaMenuResult.status === "fulfilled" ? megaMenuResult.value.data.getMegaMenu : null,
		// Only whether a session cookie exists (it is HttpOnly) -- the cart count and customer are loaded
		// in the browser (SessionContext), so this render makes no per-visitor backend calls.
		hasSession: /(?:^|;\s*)vendure-auth-token=/.test(request.headers.get("cookie") ?? ""),
		pageSections,
	};
}

export function Layout({ children }: { children: React.ReactNode }) {
	// Derived from the URL (/ar/* prefix) — real translated content now comes from
	// the backend per-locale, so the old Google Translate widget (which used to
	// machine-translate the English DOM in place) has been removed; it would only
	// fight with genuinely Arabic-rendered pages.
	const locale = getLocaleFromPathname(useLocation().pathname);

	return (
		<html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<meta name="msapplication-TileColor" content="#ffffff" />
				<meta name="msapplication-TileImage" content="/ms-icon-144x144.png" />
				<meta name="theme-color" content="#ffffff" />
				<meta name="application-name" content="NutriBox" />
				<Meta />
				<Links />
				{/* Google Tag Manager (GTM-NZ2FLDHT), production hostname only: local
				    dev and preview builds must not send visits or test conversions
				    into the live accounts. The container already holds the GA4
				    (G-T5GQGKSJM2) and Google Ads (AW-18541647227) Google tags and the
				    Meta pixel, so gtag.js is no longer loaded separately (that would
				    double-count). window.gtag stays defined as a dataLayer push so
				    trackPurchaseConversion's gtag('event','conversion',…) is still
				    picked up by the Google tag inside the container; off the real
				    site it stays undefined, which that helper treats as "don't send". */}
				<script
					dangerouslySetInnerHTML={{
						__html: `
							if (/^(www\\.)?nutribox\\.qa$/.test(location.hostname)) {
								window.dataLayer = window.dataLayer || [];
								window.gtag = function(){dataLayer.push(arguments);};
								dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});
								var s = document.createElement('script');
								s.async = true;
								s.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-NZ2FLDHT';
								document.head.appendChild(s);
							}
						`,
					}}
				/>
			</head>
			<body>
				{children}
				<ScrollRestoration />
				<Scripts />
			</body>
		</html>
	);
}

export default function App() {
	const loaderData = useLoaderData<typeof loader>();
	const { megaMenu, hasSession, pageSections } = loaderData;
	const location = useLocation();
	const navigationType = useNavigationType();
	// stripLocalePrefix first — otherwise this never matches on Arabic pages,
	// since /ar/checkout starts with "/ar/", not "/checkout".
	const bareRoutePath = stripLocalePrefix(location.pathname);
	// /subscribe is the per-product subscription checkout: same bare checkout layout.
	const isCheckoutRoute = bareRoutePath.startsWith("/checkout") || bareRoutePath.startsWith("/order-confirmation") || bareRoutePath === "/subscribe";

	// A deploy replaces the hashed build files (/assets/*.js). A tab opened before it still points at
	// the old ones, so the next lazy route chunk 404s and the navigation breaks until a manual refresh.
	// Vite fires `vite:preloadError` for exactly that; reload once to pick up the new build. The
	// sessionStorage stamp stops a reload loop if the file is genuinely missing.
	useEffect(() => {
		const onPreloadError = () => {
			try {
				const last = Number(sessionStorage.getItem("preloadErrorReloadAt") ?? 0);
				if (Date.now() - last < 30_000) return;
				sessionStorage.setItem("preloadErrorReloadAt", String(Date.now()));
			} catch {
				// sessionStorage unavailable: still reload once rather than stay broken.
			}
			window.location.reload();
		};
		window.addEventListener("vite:preloadError", onPreloadError);
		return () => window.removeEventListener("vite:preloadError", onPreloadError);
	}, []);
	// Belt-and-suspenders alongside <ScrollRestoration /> — on a real page change
	// (not back/forward, where preserving position is the whole point) force the
	// scroll to the top of the new page. Without this, following a link from far
	// down a long page (e.g. clicking the logo from the bottom of a collection
	// page) could land you at the same scroll offset on the new page instead.
	// useLayoutEffect (not useEffect) so this runs before paint, same timing as
	// React Router's own <ScrollRestoration /> — otherwise there'd be a visible
	// flash of the old scroll position before the jump to top.
	useIsomorphicLayoutEffect(() => {
		if (navigationType !== "POP") {
			window.scrollTo(0, 0);
		}
	}, [location.pathname, navigationType]);

	return (
		<>
			<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION_JSON_LD) }} />
			<NotificationProvider>
				<WishlistProvider>
					<CartProvider initialCount={0}>
						<SessionProvider hasSession={hasSession} revalidationKey={loaderData}>
							<ReferralCapture />
							<NavigationProgress />
							{isCheckoutRoute ? (
								<Outlet />
							) : (
								<MainLayout megaMenu={megaMenu} pageSections={pageSections}>
									<Outlet />
								</MainLayout>
							)}
						</SessionProvider>
					</CartProvider>
				</WishlistProvider>
			</NotificationProvider>
		</>
	);
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
	const is404 = isRouteErrorResponse(error) && error.status === 404;

	if (is404) {
		return (
			<main className="min-h-screen bg-white flex flex-col items-center justify-center px-6 py-16 relative overflow-hidden">
				{/* Ambient blobs */}
				<div className="absolute top-0 right-0 w-[500px] h-[500px] rounded-full bg-[#458500]/6 blur-3xl -translate-y-1/3 translate-x-1/3 pointer-events-none" />
				<div className="absolute bottom-0 left-0 w-[400px] h-[400px] rounded-full bg-[#f38a00]/6 blur-3xl translate-y-1/3 -translate-x-1/3 pointer-events-none" />

				{/* Watermark 404 */}
				<div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden>
					<span className="text-[22vw] font-black text-[#458500]/5 leading-none tracking-tighter">404</span>
				</div>

				<div className="relative z-10 flex flex-col items-center text-center max-w-lg">
					{/* Illustration */}
					<div className="mb-8">
						<svg width="160" height="160" viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
							{/* Bag body */}
							<rect x="28" y="58" width="104" height="82" rx="14" fill="#458500" fillOpacity="0.08" />
							<rect x="34" y="64" width="92" height="70" rx="11" stroke="#458500" strokeWidth="3.5" fill="white" />
							{/* Handle */}
							<path d="M58 64 C58 40 102 40 102 64" stroke="#458500" strokeWidth="3.5" fill="none" strokeLinecap="round" />
							{/* Question mark */}
							<text x="80" y="112" textAnchor="middle" fontSize="38" fontWeight="900" fill="#458500" fillOpacity="0.55">
								?
							</text>
							{/* Sparkles */}
							<circle cx="138" cy="44" r="5" fill="#f38a00" fillOpacity="0.75" />
							<circle cx="22" cy="74" r="3.5" fill="#f38a00" fillOpacity="0.55" />
							<circle cx="148" cy="98" r="3" fill="#458500" fillOpacity="0.45" />
							<circle cx="16" cy="118" r="2.5" fill="#458500" fillOpacity="0.35" />
							<circle cx="143" cy="62" r="2" fill="#f38a00" fillOpacity="0.5" />
							<circle cx="152" cy="78" r="1.5" fill="#f38a00" fillOpacity="0.4" />
						</svg>
					</div>

					{/* Badge */}
					<span className="inline-flex items-center gap-1.5 bg-[#f38a00]/10 text-[#f38a00] text-xs font-bold px-3.5 py-1.5 rounded-full mb-5 tracking-wide uppercase">404 - Page Not Found</span>

					<h1 className="text-4xl md:text-5xl font-black text-gray-900 mb-4 leading-tight">
						This page went
						<br className="hidden sm:block" /> on a detour.
					</h1>

					<p className="text-gray-500 text-base md:text-lg leading-relaxed mb-10">It may have been moved, renamed, or it never existed. Let's get you back on track.</p>

					<div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
						<a href="/" className="px-8 py-3.5 bg-[#458500] text-white rounded-full font-bold text-sm hover:bg-[#3a7000] transition-all duration-200 shadow-lg shadow-[#458500]/20 hover:shadow-xl hover:shadow-[#458500]/30 hover:-translate-y-0.5 text-center">
							Back to Home
						</a>
						<a href="/collections" className="px-8 py-3.5 border-2 border-gray-200 text-gray-700 rounded-full font-bold text-sm hover:border-[#458500] hover:text-[#458500] transition-all duration-200 hover:-translate-y-0.5 text-center">
							Browse Products
						</a>
					</div>

					<p className="mt-8 text-sm text-gray-400">
						Looking for something specific?{" "}
						<a href="/search" className="text-[#458500] font-semibold hover:underline">
							Try searching
						</a>
					</p>
				</div>
			</main>
		);
	}

	let details = "An unexpected error occurred.";
	let stack: string | undefined;
	if (isRouteErrorResponse(error)) {
		details = error.statusText || details;
	} else if (import.meta.env.DEV && error && error instanceof Error) {
		details = error.message;
		stack = error.stack;
	}

	return (
		<main className="min-h-screen flex items-center justify-center p-4">
			<div className="text-center max-w-xl">
				<span className="inline-block bg-red-50 text-red-500 text-xs font-bold px-3 py-1.5 rounded-full uppercase tracking-wide mb-6">Something went wrong</span>
				<h1 className="text-5xl font-black text-gray-900 mb-4">Oops!</h1>
				<p className="text-gray-500 mb-6">{details}</p>
				{stack && (
					<pre className="w-full p-4 overflow-x-auto bg-gray-50 rounded-xl text-left text-xs text-gray-500 mb-6">
						<code>{stack}</code>
					</pre>
				)}
				<a href="/" className="inline-block px-8 py-3.5 bg-primary text-white rounded-full font-bold text-sm hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20">
					Back to Home
				</a>
			</div>
		</main>
	);
}
