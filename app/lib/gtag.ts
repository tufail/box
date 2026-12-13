declare global {
	interface Window {
		gtag?: (...args: unknown[]) => void;
		dataLayer?: unknown[];
	}
}

// "Purchase (2)" conversion action, shared by sales@nutribox.qa (2026-12-11). The
// Google Ads tag itself is configured inside the GTM container (root.tsx).
const ADS_PURCHASE_SEND_TO = "AW-18541647227/49P8CPLzuskdEPuqrIlF";

/**
 * Fires the Google Ads purchase conversion for a confirmed order.
 * `totalWithTax` is in minor units (cents), as Vendure returns it. Google Ads
 * converts the QAR value into the account's own currency automatically.
 * Guarded per order code so reloads / loader revalidations don't double-count;
 * `transaction_id` also lets Google Ads dedupe on its side.
 */
export function trackPurchaseConversion(orderCode: string, totalWithTax: number, currencyCode: string) {
	if (typeof window === "undefined" || !window.gtag || !orderCode) return;
	const key = `adsConversion:${orderCode}`;
	try {
		if (localStorage.getItem(key)) return;
		localStorage.setItem(key, "1");
	} catch {
		// Storage unavailable — still send; transaction_id dedupes in Google Ads.
	}
	window.gtag("event", "conversion", {
		send_to: ADS_PURCHASE_SEND_TO,
		value: totalWithTax / 100,
		currency: currencyCode || "QAR",
		transaction_id: orderCode,
	});
	// Plain GTM event for tags configured in the container (e.g. the Meta pixel
	// "Purchase" tag): trigger = Custom Event "purchase".
	window.dataLayer?.push({
		event: "purchase",
		ecommerce: {
			transaction_id: orderCode,
			value: totalWithTax / 100,
			currency: currencyCode || "QAR",
		},
	});
}
