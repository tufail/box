import { useState, useRef } from "react";
import Link from "~/components/LocaleLink";
import { Headphones, RotateCcw, Truck, ShieldCheck, MapPin, Phone, Mail, ArrowUpRight, ArrowRight, CheckCircle2 } from "lucide-react";
import type { PageSection } from "~/graphql/pages";
import { useLocation, useFetcher, Link as RouterLink } from "react-router";
import { getLocaleFromPathname, toggleLocalePath } from "~/lib/i18n";
import RegisteredBusinessBadge from "~/components/RegisteredBusinessBadge";

// ── SVG icons ─────────────────────────────────────────────────────────────────

function FacebookIcon() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6" aria-hidden="true">
			<path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
		</svg>
	);
}

function InstagramIcon() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6" aria-hidden="true">
			<path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
		</svg>
	);
}

function TikTokIcon() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6" aria-hidden="true">
			<path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
		</svg>
	);
}

// The Google Business Profile mark (storefront icon), not the plain "G" logo —
// this link points at our Business Profile listing, not generic Google.
function GoogleBusinessIcon() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6" aria-hidden="true">
			<path d="M3.273 1.636c-.736 0-1.363.492-1.568 1.16L0 9.272c0 1.664 1.336 3 3 3a3 3 0 003-3c0 1.664 1.336 3 3 3a3 3 0 003-3c0 1.65 1.35 3 3 3 1.664 0 3-1.336 3-3 0 1.664 1.336 3 3 3s3-1.336 3-3l-1.705-6.476a1.646 1.646 0 00-1.568-1.16zm8.729 9.326c-.604 1.063-1.703 1.81-3.002 1.81-1.304 0-2.398-.747-3-1.806-.604 1.06-1.702 1.806-3 1.806-.484 0-.944-.1-1.363-.277v8.232c0 .9.736 1.637 1.636 1.637h17.454c.9 0 1.636-.737 1.636-1.637v-8.232a3.48 3.48 0 01-1.363.277c-1.304 0-2.398-.746-3-1.804-.602 1.058-1.696 1.804-3 1.804-1.299 0-2.394-.75-2.998-1.81zm5.725 3.765c.808 0 1.488.298 2.007.782l-.859.859a1.623 1.623 0 00-1.148-.447c-.98 0-1.772.827-1.772 1.806 0 .98.792 1.807 1.772 1.807.882 0 1.485-.501 1.615-1.191h-1.615v-1.16h2.826c.035.196.054.4.054.613 0 1.714-1.147 2.931-2.88 2.931a3 3 0 010-6z" />
		</svg>
	);
}

function WhatsAppIcon() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7" aria-hidden="true">
			<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
		</svg>
	);
}

// ── Data ──────────────────────────────────────────────────────────────────────

// AI-translated (not yet reviewed by a native Arabic speaker) — fine as a
// starting point, but worth a marketing/native review pass before this is
// considered final customer-facing copy.
const FOOTER_COPY = {
	en: {
		trustBadges: [
			{ icon: Headphones, title: "Customer Support", desc: "Sat-Thu 11am-10pm, Fri 3:30-9:30pm" },
			{ icon: RotateCcw, title: "Easy returns and refunds", desc: "Hassle-free returns" },
			{ icon: Truck, title: "Fast Delivery Service", desc: "Express delivery within 2 hours to same day" },
			{ icon: ShieldCheck, title: "100% Authentic Products", desc: "We only deal with original products" },
		],
		shop: "Shop",
		hours: "Sat-Thu 11am-10pm, Fri 3:30-9:30pm",
		followUs: "Follow Us",
		tagline: "Your trusted destination for authentic sports nutrition, health supplements, and wellness products across Qatar.",
		contactUs: "Contact Us",
		newsletterBannerTitle: "Subscribe to our newsletter for the latest deals and updates",
		newsletterBlurb: "Be the first to get promo offers and reward perks straight to your inbox.",
		newsletterSignup: "Newsletter signup",
		emailAddress: "Email Address",
		subscribe: "Subscribe",
		subscribing: "Subscribing…",
		subscribed: "Thanks - you're subscribed!",
		subscribeError: "Couldn't subscribe you - please try again.",
		unsubscribeNote: "You can unsubscribe at any time. Read our privacy policy",
		here: "here",
		copyright: (year: number) => `Copyright © ${year} NutriBox. All rights reserved.`,
		acceptedPaymentMethods: "Accepted payment methods",
		language: "Language",
		paymentMethod: (n: number) => `Payment method ${n}`,
		chatOnWhatsapp: "Chat with us on WhatsApp",
	},
	ar: {
		trustBadges: [
			{ icon: Headphones, title: "دعم العملاء", desc: "السبت-الخميس 11 ص-10 م، الجمعة 3:30-9:30 م" },
			{ icon: RotateCcw, title: "إرجاع واسترداد سهل", desc: "إرجاع بدون تعقيد" },
			{ icon: Truck, title: "خدمة توصيل سريعة", desc: "توصيل سريع من ساعتين إلى نفس اليوم" },
			{ icon: ShieldCheck, title: "منتجات أصلية 100%", desc: "نتعامل فقط مع المنتجات الأصلية" },
		],
		shop: "تسوق",
		hours: "السبت-الخميس 11 ص-10 م، الجمعة 3:30-9:30 م",
		followUs: "تابعنا",
		tagline: "وجهتك الموثوقة للمكملات الرياضية الأصلية والمكملات الصحية ومنتجات العافية في جميع أنحاء قطر.",
		contactUs: "تواصل معنا",
		newsletterBannerTitle: "اشترك في نشرتنا الإخبارية لأحدث العروض والتحديثات",
		newsletterBlurb: "كن أول من يحصل على العروض الترويجية ومكافآت الولاء مباشرة في بريدك الإلكتروني.",
		newsletterSignup: "الاشتراك في النشرة الإخبارية",
		emailAddress: "البريد الإلكتروني",
		subscribe: "اشتراك",
		subscribing: "جارٍ الاشتراك…",
		subscribed: "شكرًا لك - تم اشتراكك!",
		subscribeError: "تعذّر الاشتراك - يرجى المحاولة مرة أخرى.",
		unsubscribeNote: "يمكنك إلغاء الاشتراك في أي وقت. اطلع على سياسة الخصوصية",
		here: "هنا",
		copyright: (year: number) => `جميع الحقوق محفوظة © ${year} نوتري بوكس.`,
		acceptedPaymentMethods: "طرق الدفع المقبولة",
		language: "اللغة",
		paymentMethod: (n: number) => `طريقة الدفع ${n}`,
		chatOnWhatsapp: "تحدث معنا عبر واتساب",
	},
} as const;

// PAY-1.jpg (NAPS) is rendered separately from public/images/payments/naps.svg.
const paymentMethods = [2, 3, 4, 5];

// PageSection.name comes from the CMS pages plugin and has no `translations` field on
// the backend at all (confirmed via introspection — unlike CmsPage.title, which has the
// translations relation but no Arabic rows entered yet), so it can never come back
// translated from the API regardless of locale. This is a frontend-only stopgap keyed
// by the section's stable slug; real fix is adding translation support on the backend.
const SECTION_LABEL_OVERRIDES: Record<string, { en: string; ar: string }> = {
	company: { en: "Company", ar: "الشركة" },
	help: { en: "Help", ar: "المساعدة" },
};

const socialLinks = [
	{ href: "https://www.facebook.com/nutribox.qa", label: "Facebook", Icon: FacebookIcon },
	{ href: "https://www.instagram.com/nutribox.qa/", label: "Instagram", Icon: InstagramIcon },
	{ href: "https://www.tiktok.com/@nutribox.qa", label: "TikTok", Icon: TikTokIcon },
	{ href: "https://share.google/m4uyBRqwEYe654INv", label: "Google", Icon: GoogleBusinessIcon },
];

// Real, verified category/brand destinations — a footer nav that only ever points at
// pages that exist beats one padded out with guessed slugs. Arabic brand names match the
// Arabic names on the brand facet values in Vendure, so the footer agrees with filters.
const SHOP_LINKS: { to: string; en: string; ar: string }[] = [
	{ to: "/c/sports-nutrition/protein", en: "Protein", ar: "بروتين" },
	{ to: "/c/sports-nutrition/creatine", en: "Creatine", ar: "كرياتين" },
	{ to: "/c/sports-nutrition/pre-workout", en: "Pre-Workout", ar: "قبل التمرين" },
	{ to: "/c/sports-nutrition/protein/mass-gainers", en: "Mass Gainers", ar: "معززات الكتلة" },
	{ to: "/c/supplements", en: "Vitamins & Supplements", ar: "الفيتامينات والمكملات" },
	{ to: "/brands/optimum-nutrition", en: "Optimum Nutrition", ar: "أوبتيموم نيوتريشن" },
	{ to: "/brands/dymatize", en: "Dymatize", ar: "ديماتيز" },
	{ to: "/brands/muscletech", en: "MuscleTech", ar: "مسل تك" },
	{ to: "/collections", en: "All Categories", ar: "جميع الفئات" },
	{ to: "/brands", en: "All Brands", ar: "جميع الماركات" },
];

// ── Component ─────────────────────────────────────────────────────────────────

interface FooterProps {
	pageSections: PageSection[];
	// Checkout is the one place this doesn't belong -- a customer mid-payment
	// shouldn't be invited to sign up for a newsletter. Every other page keeps
	// showing it (default false).
	hideNewsletter?: boolean;
}

export default function Footer({ pageSections, hideNewsletter = false }: FooterProps) {
	const [email, setEmail] = useState("");
	const location = useLocation();
	const locale = getLocaleFromPathname(location.pathname);
	const t = FOOTER_COPY[locale];
	const newsletterFetcher = useFetcher<{ ok?: boolean; error?: string }>();
	const subscribing = newsletterFetcher.state !== "idle";
	const subscribed = newsletterFetcher.data?.ok === true;
	// Anti-bot: renderedAt lets the server reject submissions that arrive faster
	// than a human could plausibly fill the field; "company" is a honeypot real
	// users never see or fill (see api.newsletter.ts for how these are used).
	const formRenderedAt = useRef(Date.now());

	return (
		<>
			<footer>
				{/* Trust badges */}
				<div className="border-t border-stone-200 bg-white py-5">
					<div className="container mx-auto px-4">
						<div className="grid grid-cols-2 md:grid-cols-4">
							{t.trustBadges.map(({ icon: Icon, title, desc }, i) => (
								<div key={title} className={`flex items-center gap-3 py-4 px-4 md:py-3 ${i !== 0 ? "md:border-l md:border-gray-200" : ""} ${i >= 2 ? "border-t border-gray-100 md:border-t-0" : ""} ${i % 2 === 1 ? "border-l border-gray-100 md:border-l md:border-gray-200" : ""}`}>
									<span className="flex-shrink-0 w-12 h-12 rounded-full bg-lime-100 flex items-center justify-center">
										<Icon size={22} strokeWidth={1.5} className={`shrink-0 ${i === 1 ? "text-primary" : "text-gray-800"}`} aria-hidden="true" />
									</span>
									<div>
										<p className="font-semibold text-xs md:text-sm text-gray-900 leading-tight">{title}</p>
										<p className="text-xs text-gray-500 mt-0.5">{desc}</p>
									</div>
								</div>
							))}
						</div>
					</div>
				</div>

				{/* Newsletter — full-bleed band (edge to edge), dark teal with a soft lime glow
				    and a faint dot texture; heading on one side, a single pill form on the other. */}
				{!hideNewsletter && (
				<section className="relative overflow-hidden bg-gradient-to-br from-primary via-[#173f44] to-[#0a2023] text-white" aria-labelledby="footer-newsletter-title">
					<div className="pointer-events-none absolute -top-24 -end-16 w-[360px] h-[220px] rounded-full bg-lime-300/15 blur-3xl" aria-hidden="true" />
					<div className="pointer-events-none absolute -bottom-24 -start-16 w-[320px] h-[200px] rounded-full bg-teal-300/10 blur-3xl" aria-hidden="true" />
					<div className="pointer-events-none absolute inset-0 opacity-60 bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent)]" aria-hidden="true" />

					<div className="relative container mx-auto px-4 py-5 md:py-6">
						<div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 md:gap-10">
							<div className="min-w-0">
								<h2 id="footer-newsletter-title" className="text-base md:text-lg font-bold leading-snug">
									{t.newsletterBannerTitle}
								</h2>
								<p className="mt-0.5 text-xs md:text-sm text-white/65 truncate">{t.newsletterBlurb}</p>
							</div>

							<div className="w-full md:w-[420px] md:shrink-0">
								{subscribed ? (
									<p className="flex items-center gap-2 rounded-full border border-lime-300/40 bg-lime-300/10 px-5 py-2.5 text-sm font-semibold text-lime-300">
										<CheckCircle2 size={18} aria-hidden="true" />
										{t.subscribed}
									</p>
								) : (
									<form
										onSubmit={(e) => {
											e.preventDefault();
											const fd = new FormData(e.currentTarget);
											newsletterFetcher.submit(
												{ email, company: String(fd.get("company") ?? ""), renderedAt: formRenderedAt.current },
												{ method: "post", encType: "application/json", action: "/api/newsletter" }
											);
											setEmail("");
										}}
										className="flex items-center gap-2 rounded-full border border-white/15 bg-white/10 p-1 backdrop-blur-sm transition-colors focus-within:border-lime-300/60 focus-within:bg-white/15"
										aria-label={t.newsletterSignup}
									>
										{/* Honeypot — off-screen and out of tab order, so real users never
										    see or fill it; bots that blanket-fill every field on the page do. */}
										<input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden" />
										<Mail size={18} className="ms-3 shrink-0 text-white/50" aria-hidden="true" />
										<label htmlFor="footer-banner-email" className="sr-only">
											{t.emailAddress}
										</label>
										<input id="footer-banner-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.emailAddress} required autoComplete="email" disabled={subscribing} className="flex-1 min-w-0 bg-transparent px-1 py-2 text-sm text-white placeholder:text-white/45 focus:outline-none disabled:opacity-70" />
										<button type="submit" disabled={subscribing} className="group inline-flex items-center gap-1.5 rounded-full bg-lime-300 px-5 py-2 text-sm font-bold text-primary whitespace-nowrap transition-colors hover:bg-lime-200 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed">
											{subscribing ? t.subscribing : t.subscribe}
											{!subscribing && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />}
										</button>
									</form>
								)}
								{newsletterFetcher.data?.error && <p className="text-xs text-red-300 mt-2 ps-4">{newsletterFetcher.data.error}</p>}
								<p className="text-[11px] text-white/45 mt-1.5 ps-4">
									{t.unsubscribeNote}{" "}
									<Link to="/pages/privacy-policy" className="underline underline-offset-2 hover:text-white">
										{t.here}
									</Link>
								</p>
							</div>
						</div>
					</div>
				</section>
				)}
				{/* Main footer section — matches the page body background (bg-stone-100), not
				    its own dark block; the newsletter banner above is the only raised/colored
				    element. */}
				<div className="bg-stone-100 text-gray-900">
					<div className="container mx-auto px-4 py-10">
						{/* 2 columns from mobile up: Shop | Help, then Company | Contact Us; only the
						    logo/tagline block spans the full row on mobile. */}
						<div className="grid grid-cols-2 lg:grid-cols-5 gap-x-4 gap-y-8 sm:gap-8 lg:gap-6">
							{/* Col 1 — Logo, tagline, social */}
							<div className="col-span-2 sm:col-span-1">
								<Link to="/" className="inline-block mb-3">
									<img src="/images/logo.png" alt="NutriBox Logo" width={772} height={223} className="h-8 w-auto" />
								</Link>
								<p className="text-xs text-gray-600 leading-relaxed mb-5">{t.tagline}</p>
								{/* Mobile/tablet only — on desktop the socials live in the bottom bar */}
								<div className="flex lg:hidden items-center gap-3">
									{socialLinks.map(({ href, label, Icon }) => (
										<a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="text-gray-500 hover:text-primary transition-colors">
											<Icon />
										</a>
									))}
								</div>
							</div>

							{/* Col 2 — Shop (top categories + brands) — appears on every page, unlike
							    the mega menu's hover-only dropdown, this is plain crawlable HTML. */}
							<nav aria-label={t.shop}>
								<h3 className="font-bold text-gray-900 mb-2 text-sm">{t.shop}</h3>
								<div className="h-1 w-18 rounded-full bg-gradient-to-r from-lime-400 to-transparent mb-4" />
								<ul>
									{SHOP_LINKS.map((link) => (
										<li key={link.to}>
											<Link to={link.to} className="text-xs text-gray-600 hover:text-primary transition-colors">
												{link[locale]}
											</Link>
										</li>
									))}
								</ul>
							</nav>

							{/* Cols 3–4 — Dynamic page sections (Help, Company, …) */}
							{pageSections.length > 0
								? pageSections.slice(0, 2).map((section, idx) => {
										const label = SECTION_LABEL_OVERRIDES[section.slug]?.[locale] ?? section.name;
										return (
										<nav key={section.id} aria-label={label}>
											<h3 className="font-bold text-gray-900 mb-2 text-sm">{label}</h3>
											<div className="h-1 w-18 rounded-full bg-gradient-to-r from-lime-400 to-transparent mb-4" />
											<ul>
												{section.pages.map((page) => {
													const url = page.externalUrl?.trim();
													const isExternal = !!url;
													const isNewTab = isExternal && url.startsWith("http");
													return (
														<li key={page.id}>
															{isExternal ? (
																<a href={url} {...(isNewTab ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="text-xs text-gray-600 hover:text-primary transition-colors">
																	{page.title}
																</a>
															) : (
																<Link to={`/pages/${page.slug}`} className="text-xs text-gray-600 hover:text-primary transition-colors">
																	{page.title}
																</Link>
															)}
														</li>
													);
												})}
												{/* Not a CMS-managed page like its siblings above -- this is the one
												    static link this list always gets, so Contact Us shows up in Help
												    regardless of what's authored in the CMS pages plugin. */}
												{section.slug === "help" && (
													<li>
														<Link to="/contact-us" className="text-xs text-gray-600 hover:text-primary transition-colors">
															{t.contactUs}
														</Link>
													</li>
												)}
											</ul>
										</nav>
										);
									})
								: null}

							{/* Col 5 — Contact Us */}
							<address className="not-italic min-w-0">
								<h3 className="font-bold text-gray-900 mb-2 text-sm">
									<Link to="/contact-us" className="hover:text-primary transition-colors">
										{t.contactUs}
									</Link>
								</h3>
								<div className="h-1 w-18 rounded-full bg-gradient-to-r from-lime-400 to-transparent mb-4" />
								<div className="space-y-3 text-xs">
									<a href="https://maps.app.goo.gl/5mGR6br5M2dZexCR7" target="_blank" rel="noopener noreferrer" className="group flex items-start gap-2">
										<MapPin size={14} className="mt-0.5 shrink-0 text-gray-400 group-hover:text-primary transition-colors" aria-hidden="true" />
										<span className="leading-relaxed text-gray-600 group-hover:text-primary transition-colors">
											AK Group Building Office no 2, 1st Floor Building No. 41, 343 Al Sadd St, Doha, Qatar{" "}
											<ArrowUpRight size={13} strokeWidth={2} className="inline align-text-top" aria-hidden="true" />
										</span>
									</a>
									<div className="flex items-start gap-2">
										<Phone size={14} className="shrink-0 text-gray-400 mt-0.5" aria-hidden="true" />
										<div>
											<a href="tel:+97470157900" className="text-gray-700 hover:text-primary transition-colors">
												+974 7015 7900
											</a>
											<p className="text-xs text-gray-400 mt-0.5">{t.hours}</p>
										</div>
									</div>
									<div className="flex items-center gap-2">
										<Mail size={14} className="shrink-0 text-gray-400" aria-hidden="true" />
										<a href="mailto:sales@nutribox.qa" className="text-gray-700 hover:text-primary transition-colors break-all">
											sales@nutribox.qa
										</a>
									</div>
									<RegisteredBusinessBadge locale={locale} />
								</div>
							</address>
						</div>
					</div>

					{/* Bottom bar — light band (matches the footer): payment chips row, then socials · copyright · EN/AR.
					    Stacked and centred on mobile; two spread rows on desktop. */}
					<div className="border-t border-gray-200">
						<div className="container mx-auto px-4 py-6 lg:py-8">
							{/* Row 1 — accepted payment methods */}
							<div className="flex flex-col lg:flex-row items-center justify-center gap-3 lg:gap-8 pb-6 lg:pb-7 border-b border-gray-200">
								<p className="text-[11px] lg:text-xs font-bold uppercase tracking-[0.18em] text-gray-500 shrink-0">{t.acceptedPaymentMethods}</p>
								<ul className="flex items-center flex-wrap justify-center gap-2 lg:gap-3" aria-label={t.acceptedPaymentMethods}>
									<li className="bg-white border border-gray-200 shadow-sm rounded-lg h-10 lg:h-14 px-3 lg:px-4 flex items-center">
										<img src="/images/paylater-logo-color.webp" alt="PayLater" className="h-3.5 lg:h-5 w-auto" width={3276} height={742} loading="lazy" />
									</li>
									{/* NAPS as a vector (crisp at any size) — replaces the blurry PAY-1.jpg */}
									<li className="bg-white border border-gray-200 shadow-sm rounded-lg h-10 lg:h-14 px-3 lg:px-4 flex items-center">
										<img src="/images/payments/naps.svg" alt="NAPS" className="h-3.5 lg:h-5 w-auto" width={269} height={66} loading="lazy" />
									</li>
									{paymentMethods.map((m) => (
										<li key={m} className="bg-white border border-gray-200 shadow-sm rounded-lg h-10 lg:h-14 px-1.5 lg:px-2 flex items-center">
											<img src={`/images/payments/PAY-${m}.jpg`} alt={t.paymentMethod(m)} className="h-7 lg:h-10 w-auto" width={142} height={84} loading="lazy" />
										</li>
									))}
								</ul>
							</div>

							{/* Row 2 — socials (desktop; mobile keeps them under the logo above) · copyright · language */}
							{/* lg:pe-20 keeps the EN/AR toggle clear of the fixed WhatsApp button (bottom-end corner) */}
							<div className="flex flex-col lg:flex-row items-center justify-between gap-4 pt-5 lg:pt-7 lg:pe-20">
								<div className="hidden lg:flex items-center gap-3">
									{socialLinks.map(({ href, label, Icon }) => (
										<a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="w-12 h-12 rounded-full border border-gray-300 bg-white flex items-center justify-center text-gray-600 hover:text-primary hover:border-primary transition-colors [&_svg]:w-5 [&_svg]:h-5">
											<Icon />
										</a>
									))}
									<a href="https://wa.me/97470157900" target="_blank" rel="noopener noreferrer" aria-label={t.chatOnWhatsapp} className="w-12 h-12 rounded-full border border-gray-300 bg-white flex items-center justify-center text-gray-600 hover:text-primary hover:border-primary transition-colors [&_svg]:w-5 [&_svg]:h-5">
										<WhatsAppIcon />
									</a>
								</div>
								<p className="text-xs lg:text-sm text-gray-500 text-center">{t.copyright(new Date().getFullYear())}</p>
								{/* Plain links (crawlable) to this same page in each locale */}
								<div className="flex rounded-full border border-gray-300 bg-white overflow-hidden text-sm font-bold" aria-label={t.language}>
									{(["en", "ar"] as const).map((lng) => (
										<RouterLink
											key={lng}
											to={toggleLocalePath(location.pathname, location.search, lng)}
											hrefLang={lng}
											aria-current={lng === locale ? "true" : undefined}
											className={`px-4 py-1.5 transition-colors ${lng === locale ? "bg-primary text-white" : "text-gray-500 hover:text-primary"}`}
										>
											{lng.toUpperCase()}
										</RouterLink>
									))}
								</div>
							</div>
						</div>
					</div>
				</div>
			</footer>

			{/* WhatsApp floating button -- hidden on mobile product pages, which have an "Order by
			    WhatsApp" button and a sticky Add to Cart bar at the bottom instead */}
			<a href="https://wa.me/97470157900" target="_blank" rel="noopener noreferrer" aria-label={t.chatOnWhatsapp} className={`fixed bottom-6 end-6 z-50 bg-green-500 hover:bg-green-600 text-white rounded-full p-3 shadow-xl transition-colors ${/^(\/ar)?\/products\/[^/]+\/?$/.test(location.pathname) ? "max-md:hidden" : ""}`}>
				<WhatsAppIcon />
			</a>
		</>
	);
}
