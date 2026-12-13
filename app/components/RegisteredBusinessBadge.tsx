import { ShieldCheck } from "lucide-react";
import { BUSINESS_CR_NUMBER } from "~/lib/business";
import type { Locale } from "~/lib/i18n";

const COPY = {
	en: { title: "Qatar Registered Business", crLabel: "Commercial Registration No:", registered: "Registered", compact: "Registered Qatar business · CR" },
	ar: { title: "نشاط تجاري مسجّل في قطر", crLabel: "رقم السجل التجاري:", registered: "مسجّل", compact: "نشاط تجاري مسجّل في قطر · سجل تجاري" },
} as const;

interface Props {
	locale: Locale;
	/** "card" for the footer, "compact" for a single quiet line on product pages. */
	variant?: "card" | "compact";
	className?: string;
}

// Renders nothing until BUSINESS_CR_NUMBER is set in ~/lib/business.
export default function RegisteredBusinessBadge({ locale, variant = "card", className = "" }: Props) {
	if (!BUSINESS_CR_NUMBER) return null;
	const t = COPY[locale];

	if (variant === "compact") {
		return (
			<p className={`flex items-center gap-1.5 text-xs text-gray-500 ${className}`}>
				<ShieldCheck size={14} className="shrink-0 text-primary" aria-hidden="true" />
				<span>
					{t.compact} <span dir="ltr" className="font-medium text-gray-700">{BUSINESS_CR_NUMBER}</span>
				</span>
			</p>
		);
	}

	return (
		<div className={`flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2.5 ${className}`}>
			<ShieldCheck size={22} strokeWidth={1.75} className="shrink-0 text-primary" aria-hidden="true" />
			<div className="min-w-0 flex-1">
				<p className="text-xs font-bold text-gray-900 leading-tight">{t.title}</p>
				<p className="text-[11px] text-gray-600 mt-0.5">
					{t.crLabel} <span dir="ltr" className="font-medium text-gray-800 select-all">{BUSINESS_CR_NUMBER}</span>
				</p>
			</div>
			<span className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-700">{t.registered}</span>
		</div>
	);
}
