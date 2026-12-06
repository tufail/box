// Old product URLs that are still indexed or linked somewhere after a product was renamed
// or resized. A plain 404 on an old URL loses whatever ranking and links it had; a 301 to
// the current page carries them over. Used by the product page (its old /reviews URL simply
// redirects to the product page, which applies these rules).

// Exact old slug -> current slug. Checked before any lookup, so the target must be live.
export const LEGACY_PRODUCT_SLUG_REDIRECTS: Record<string, string> = {
	"icy-blue-raz": "applied-nutrition-creatine-monohydrate-flavoured-250g-icy-blue-razz",
	"dragon-fruit-melon": "maryruths-liquid-morning-multivitamin-hair-growth-450ml-dragon-fruit-melon",
	"cola-blast": "applied-nutrition-creatine-gummies-3000mg-cola-blast",
	"cherry-chill": "applied-nutrition-creatine-gummies-3000mg-cherry-chill",
	// Renamed from the 13 oz / 372 g size to 16 oz / 450 g.
	"thorne-creatine-13-oz-372-g-strawberry": "thorne-creatine-16-oz-450-g-strawberry",
	// Product slug renamed when the 5lbs and 1.34lbs sizes became one product; the old
	// product URL goes to the new parent (product-family) page.
	"dymatize-iso100-hydrolyzed-whey-protein-isolate-5lbs": "dymatize-iso-100-hydrolyzed-whey-protein-isolate",
	// ON Gold Standard: the separate 1lb / 2lbs / 5lbs / 10lbs products were merged into one
	// product; each old product URL goes to the new parent page.
	"optimum-nutrition-gold-standard-whey-2lbs": "optimum-nutrition-gold-standard-whey",
	"optimum-nutrition-gold-standard-whey-5lbs": "optimum-nutrition-gold-standard-whey",
	"optimum-nutrition-gold-standard-100-whey-1lb": "optimum-nutrition-gold-standard-whey",
	"optimum-nutrition-gold-standard-100-whey-10lbs": "optimum-nutrition-gold-standard-whey",
	// Size-specific products merged into one product per family (2026-12); each old product
	// URL goes to the merged product's parent page.
	"dymatize-iso100-hydrolyzed-whey-protein-isolate-134lbs": "dymatize-iso-100-hydrolyzed-whey-protein-isolate",
	"optimum-nutrition-serious-mass-6lbs": "optimum-nutrition-serious-mass",
	"optimum-nutrition-serious-mass-12lbs-16-servings": "optimum-nutrition-serious-mass",
	"optimum-nutrition-platinum-hydrowhey-35lbs": "optimum-nutrition-platinum-hydrowhey",
	"optimum-nutrition-platinum-hydrowhey-18lbs": "optimum-nutrition-platinum-hydrowhey",
	"optimum-nutrition-gold-standard-casein-4lbs": "optimum-nutrition-gold-standard-casein",
	"optimum-nutrition-gold-standard-100-casein-1-8lbs": "optimum-nutrition-gold-standard-casein",
	"optimum-nutrition-gold-standard-100-isolate-5lbs": "optimum-nutrition-gold-standard-100-isolate",
	"optimum-nutrition-gold-standard-100-isolate-3lbs": "optimum-nutrition-gold-standard-100-isolate",
	"optimum-nutrition-gold-standard-100-isolate-1-64lbs": "optimum-nutrition-gold-standard-100-isolate",
	"optimum-nutrition-gold-standard-pro-gainer-10-19lbs": "optimum-nutrition-gold-standard-pro-gainer",
	"optimum-nutrition-gold-standard-pro-gainer-5-09lbs": "optimum-nutrition-gold-standard-pro-gainer",
	"applied-nutrition-diet-whey-18kg": "applied-nutrition-diet-whey",
	"applied-nutrition-diet-whey-450g": "applied-nutrition-diet-whey",
	"applied-nutrition-diet-whey-1-8kg-72-servings": "applied-nutrition-diet-whey",
	"xtend-original-7g-bcaa-30-servings": "xtend-original-7g-bcaa",
	"xtend-original-7g-bcaa-90-servings": "xtend-original-7g-bcaa",
	"applied-nutrition-critical-plant-protein-18kg": "applied-nutrition-critical-plant-protein",
	"applied-nutrition-critical-plant-protein-246g-plant-protein-15-servings": "applied-nutrition-critical-plant-protein",
};

// Renamed slug prefixes: [old prefix, new prefix]. Only tried after the requested slug has
// failed to resolve, and callers redirect only if the rewritten slug really exists, so a
// product that still legitimately carries the old prefix is never touched.
export const LEGACY_PRODUCT_SLUG_PREFIXES: [string, string][] = [
	// Rule 1 products were renamed "rule-1-proteins-..." -> "rule-1-...".
	["rule-1-proteins-", "rule-1-"],
	["rule-one-proteins-", "rule-1-"],
	// Thorne Creatine tub resized 13 oz / 372 g -> 16 oz / 450 g (all flavours).
	["thorne-creatine-13-oz-372-g-", "thorne-creatine-16-oz-450-g-"],
	// MaryRuth's Liquid Morning 887ml dropped; the 450ml is the live size (product + flavours).
	["maryruths-liquid-morning-multivitamin-hair-growth-887ml", "maryruths-liquid-morning-multivitamin-hair-growth-450ml"],
	// Bloom Greens slugs gained the "180g" size (all flavours).
	["bloom-greens-superfoods-30-servings", "bloom-greens-superfoods-180g-30-servings"],
];

// Groups of slugs that all mean the same page, any one of which may be the live one. Only
// consulted when the requested slug does NOT resolve, and callers redirect only to a slug
// that exists -- so every old/new spelling can be listed without a loop, and the group stays
// correct whichever slug is currently set in Vendure. Put the current slug first (tried first).
const INTERCHANGEABLE_PRODUCT_SLUGS: string[][] = [
	// Ranked as "...-unflavored"; renamed (all crawled) to "...-unflavored-284-g-unflavoured",
	// then on 2026-11-19 to "...-284g-unflavoured". The bare product slug changed too.
	[
		"vital-proteins-collagen-peptides-284g-unflavoured",
		"vital-proteins-collagen-peptides-unflavored",
		"vital-proteins-collagen-peptides-unflavored-284-g-unflavoured",
		"vital-proteins-collagen-peptides-unflavored-284-g",
	],
	// Switched back and forth between these two on 2026-11-19.
	["basix-whey-protein-strawberry-swirl-5lbs", "basix-whey-protein-strawberry-swirl"],
	// From the Search Console 404 report (2026-11-19).
	["cellucor-c4-original-pre-workout-icy-blue-raz", "cellucor-c4-original-pre-workout-icy-blue-razz"],
	["abe-ultimate-pre-workout-energy-375g", "abe-ultimate-pre-workout-390g-energy"],
	// Product slugs shortened in the 2026-12 slug fix (size dropped from the product slug).
	["muscletech-iso-whey-clear", "muscletech-iso-whey-clear-111lbs"],
	["applied-nutrition-critical-oats", "applied-nutrition-critical-oats-600g"],
	["applied-nutrition-cream-of-rice", "applied-nutrition-cream-of-rice-2kg"],
];

/** Slugs to try for an unresolved slug, in order (existence not checked -- callers must). */
export function legacyPrefixCandidates(slug: string): string[] {
	const out: string[] = [];
	for (const group of INTERCHANGEABLE_PRODUCT_SLUGS) {
		if (group.includes(slug)) out.push(...group.filter((s) => s !== slug));
	}
	for (const [oldPrefix, newPrefix] of LEGACY_PRODUCT_SLUG_PREFIXES) {
		if (slug.startsWith(oldPrefix)) out.push(newPrefix + slug.slice(oldPrefix.length));
	}
	return out;
}
