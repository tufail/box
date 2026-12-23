import { type RouteConfig, index, route } from "@react-router/dev/routes";

// Content/SEO-facing routes get an Arabic mirror under /ar/* (English keeps its
// existing unprefixed URLs — see app/lib/i18n.ts for the URL scheme rationale).
// Same file backs both registrations; the loader/component tells them apart from
// the request URL itself (getLocaleFromPathname), so nothing else needs to change
// per-route to support both locales.
//
// checkout/account/auth pages are mirrored too (customers expect the whole
// purchase flow, not just browsing, in their chosen language). checkout/callback
// is deliberately NOT mirrored — it's a payment-gateway webhook target (Sadad
// redirects/POSTs there directly), not a page a user navigates to, and it has no
// locale info to act on.
const CONTENT_ROUTES: [path: string, file: string][] = [
	["about", "routes/about.tsx"],
	["contact-us", "routes/contact-us.tsx"],
	["search", "routes/search.tsx"],
	["collections", "routes/collections.tsx"],
	["bundles", "routes/bundles.tsx"],
	["c/*", "routes/c.$.tsx"],
	["brands", "routes/brands.tsx"],
	["brands/:slug", "routes/brands.$slug.tsx"],
	["brands/:slug/:category", "routes/brands.$slug.$category.tsx"],
	["products/:slug", "routes/products.$slug.tsx"],
	["products/:slug/reviews", "routes/products.$slug.reviews.tsx"],
	["wishlist", "routes/wishlist.tsx"],
	["wellness", "routes/wellness.tsx"],
	["blog", "routes/blog.tsx"],
	["blog/:slug", "routes/blog.$slug.tsx"],
	["pages/:slug", "routes/pages.$slug.tsx"],
	["checkout", "routes/checkout.tsx"],
	["checkout/success", "routes/checkout.success.tsx"],
	["checkout/failed", "routes/checkout.failed.tsx"],
	["order-confirmation", "routes/order-confirmation.tsx"],
	["login", "routes/login.tsx"],
	["register", "routes/register.tsx"],
	["forgot-password", "routes/forgot-password.tsx"],
	["reset-password", "routes/reset-password.tsx"],
	["verify-email", "routes/verify-email.tsx"],
	["account", "routes/account.profile.tsx"],
	["account/addresses", "routes/account.addresses.tsx"],
	["account/orders", "routes/account.orders.tsx"],
	["account/orders/:id", "routes/account.orders.$id.tsx"],
	["account/social", "routes/account.social.tsx"],
	["account/reset-password", "routes/account.reset-password.tsx"],
	["account/wallet", "routes/account.wallet.tsx"],
	["account/wellness", "routes/account.wellness.tsx"],
	["account/subscriptions", "routes/account.subscriptions.tsx"],
	["subscription-checkout", "routes/subscription-checkout.tsx"],
	// Per-product card subscription (SkipCash recurring), separate from the cart.
	["subscribe", "routes/subscribe.tsx"],
];

export default [
	index("routes/home.tsx"),
	route("ar", "routes/home.tsx", { id: "routes/home.ar" }),
	route("sitemap.xml", "routes/sitemap.xml.ts"),
	route("sitemap-pages.xml", "routes/sitemap-pages.xml.ts"),
	route("sitemap-collections-en.xml", "routes/sitemap-collections-en.xml.ts"),
	route("sitemap-collections-ar.xml", "routes/sitemap-collections-ar.xml.ts"),
	route("sitemap-brands-en.xml", "routes/sitemap-brands-en.xml.ts"),
	route("sitemap-brands-ar.xml", "routes/sitemap-brands-ar.xml.ts"),
	route("sitemap-blog-en.xml", "routes/sitemap-blog-en.xml.ts"),
	route("sitemap-blog-ar.xml", "routes/sitemap-blog-ar.xml.ts"),
	route("sitemap-products-en.xml", "routes/sitemap-products-en.xml.ts"),
	route("sitemap-products-ar.xml", "routes/sitemap-products-ar.xml.ts"),
	route("sitemap-product-groups-en.xml", "routes/sitemap-product-groups-en.xml.ts"),
	route("sitemap-product-groups-ar.xml", "routes/sitemap-product-groups-ar.xml.ts"),
	route("robots.txt", "routes/robots.txt.ts"),
	route("llms.txt", "routes/llms.txt.ts"),
	route("llms-full.txt", "routes/llms-full.txt.ts"),
	// AI product catalogue (lib/aiCatalogue.ts), English + /ar mirror. Access is
	// meant for verified bots only, enforced by a Cloudflare WAF rule, not here.
	...([
		["ai-products.json", "routes/ai-products.json.ts"],
		["ai-products.txt", "routes/ai-products.txt.ts"],
		// Static names win over the ai-products/:file param route below.
		["ai-products/manifest.json", "routes/ai-products.manifest.json.ts"],
		["ai-products/categories.json", "routes/ai-products.categories.json.ts"],
		["ai-products/brands.json", "routes/ai-products.brands.json.ts"],
		["ai-products/category/:file", "routes/ai-products.category.$file.ts"],
		["ai-products/brand/:file", "routes/ai-products.brand.$file.ts"],
		["ai-products/:file", "routes/ai-products.$file.ts"],
	] as const).flatMap(([path, file]) => [route(path, file), route(`ar/${path}`, file, { id: `${file}.ar` })]),
	// Plain-markdown mirrors for AI retrieval (see markdownPage.ts) -- English
	// only, deliberately not mirrored under /ar/* like CONTENT_ROUTES below.
	route("pages/:slug.md", "routes/pages.$slug.md.ts"),
	route("blog/:slug.md", "routes/blog.$slug.md.ts"),
	...CONTENT_ROUTES.flatMap(([path, file]) => [route(path, file), route(`ar/${path}`, file, { id: `${file}.ar` })]),
	route("checkout/callback", "routes/checkout.callback.tsx"),
	// PayLater return target (success and failure); not mirrored under /ar, same as checkout/callback.
	route("checkout/paylater/return", "routes/checkout.paylater-return.tsx"),
	route("api/loyalty", "routes/api.loyalty.ts"),
	route("api/search", "routes/api.search.ts"),
	route("api/cart", "routes/api.cart.ts"),
	route("api/session", "routes/api.session.ts"),
	route("api/bundle", "routes/api.bundle.ts"),
	route("api/wellness", "routes/api.wellness.ts"),
	route("api/checkout", "routes/api.checkout.ts"),
	route("api/auth", "routes/api.auth.ts"),
	route("api/account", "routes/api.account.ts"),
	route("api/reviews", "routes/api.reviews.ts"),
	route("review-images/upload", "routes/review-images.upload.ts"),
	route("api/product-reviews", "routes/api.product-reviews.ts"),
	route("api/variant-rankings", "routes/api.variant-rankings.ts"),
	route("api/concern-products", "routes/api.concern-products.ts"),
	route("api/product-comparison", "routes/api.product-comparison.ts"),
	route("api/google-reviews", "routes/api.google-reviews.ts"),
	route("api/shipping-areas", "routes/api.shipping-areas.ts"),
	route("api/locate-area", "routes/api.locate-area.ts"),
	route("api/shipping-quote", "routes/api.shipping-quote.ts"),
	route("api/subscription-plans", "routes/api.subscription-plans.ts"),
	route("api/subscriptions", "routes/api.subscriptions.ts"),
	route("api/questions", "routes/api.questions.ts"),
	route("api/newsletter", "routes/api.newsletter.ts"),
	route("api/stock-notification", "routes/api.stock-notification.ts"),
	route("api/trending", "routes/api.trending.ts"),
	route("api/track-view", "routes/api.track-view.ts"),
	route("api/track-blog-view", "routes/api.track-blog-view.ts"),
	route("api/track-search", "routes/api.track-search.ts"),
] satisfies RouteConfig;
