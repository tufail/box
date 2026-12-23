import type { SubscriptionPlan } from "~/graphql/subscription";
import type { Locale } from "~/lib/i18n";

// "month", "2 weeks", "3 months"... used after "Delivered every" / "every".
export function subscriptionIntervalLabel(plan: Pick<SubscriptionPlan, "interval" | "intervalCount">, locale: Locale): string {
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

// graphqlRequest() throws with e.message set to JSON.stringify(errors). The
// subscription mutations return customer-readable messages, so pull the first one out.
export function graphqlErrorMessage(e: unknown, fallback: string): string {
	if (!(e instanceof Error)) return fallback;
	try {
		const parsed = JSON.parse(e.message);
		const first = Array.isArray(parsed) ? parsed[0] : parsed;
		return typeof first?.message === "string" ? first.message : fallback;
	} catch {
		return fallback;
	}
}
