import { ShieldCheck } from "lucide-react";
import { BUSINESS_CR_NUMBER } from "~/lib/business";
import type { Locale } from "~/lib/i18n";

const COPY = {
	en: { title: "Qatar Registered Business", crLabel: "CR No:", compact: "Registered Qatar business · CR" },
	ar: { title: "نشاط تجاري مسجّل في قطر", crLabel: "رقم السجل التجاري:", compact: "نشاط تجاري مسجّل في قطر · سجل تجاري" },
} as const;

interface Props {
	locale: Locale;
	/** "card" for the footer (styled like the address/phone rows above it), "compact" for a single quiet line on product pages. */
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
		<div className={`flex items-start gap-2 ${className}`}>
			<ShieldCheck size={14} className="mt-0.5 shrink-0 text-gray-400" aria-hidden="true" />
			<div className="min-w-0">
				<p className="font-semibold text-gray-700 leading-tight">{t.title}</p>
				<p className="text-gray-500 mt-0.5">
					{t.crLabel} <span dir="ltr" className="font-medium text-gray-700 select-all">{BUSINESS_CR_NUMBER}</span>
				</p>
			</div>
		</div>
	);
}
