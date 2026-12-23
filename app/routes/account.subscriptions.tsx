import { useEffect, useState } from "react";
import { redirect, useFetcher, useLocation } from "react-router";
import Link from "~/components/LocaleLink";
import type { Route } from "./+types/account.subscriptions";
import { graphqlRequest } from "workers/graphqlClient";
import { GET_CUSTOMER_PROFILE_QUERY, type CustomerProfileData, type CustomerAddress } from "~/graphql/account";
import {
	MY_SUBSCRIPTIONS_QUERY,
	type MySubscriptionsData,
	type CustomerSubscription,
	type SubscriptionAddress,
	type SubscriptionState,
	type SubscriptionVariantInfo,
} from "~/graphql/subscription";
import AccountLayout from "~/layouts/AccountLayout";
import { vendureImageUrl } from "~/components/VendureImage";
import { RefreshCw, Package, PauseCircle, PlayCircle, XCircle, Clock, MapPin, CreditCard } from "lucide-react";
import { getLocaleFromPathname, localizePath, type Locale } from "~/lib/i18n";
import { formatPrice } from "~/lib/currency";
import { subscriptionIntervalLabel } from "~/lib/subscriptionInterval";

export async function loader({ request, context }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	const locale = getLocaleFromPathname(new URL(request.url).pathname);
	const vendureBase = (env.VENDURE_SHOP_API ?? "http://localhost:3000/shop-api").replace("/shop-api", "");

	try {
		const { data: profileData } = await graphqlRequest<CustomerProfileData>(env, GET_CUSTOMER_PROFILE_QUERY, undefined, { request });
		if (!profileData.activeCustomer) return redirect(localizePath("/", locale));

		const { data: subsData } = await graphqlRequest<MySubscriptionsData>(env, MY_SUBSCRIPTIONS_QUERY, undefined, { request, locale }).catch(() => ({ data: { mySubscriptions: [] as CustomerSubscription[] } }));
		const subscriptions = subsData.mySubscriptions ?? [];

		// The product's display info (name/image/slug) comes with each subscription.
		const variantsById: Record<string, SubscriptionVariantInfo> = {};
		for (const s of subscriptions) if (s.productVariant) variantsById[s.productVariantId] = s.productVariant;

		const renewalError = new URL(request.url).searchParams.get("renewalError");

		return { customer: profileData.activeCustomer, subscriptions, variantsById, vendureBase, renewalError };
	} catch {
		return redirect(localizePath("/", locale));
	}
}

export function meta() {
	return [{ title: "My Subscriptions - NutriBox" }, { name: "robots", content: "noindex" }];
}

// AI-translated (not yet reviewed by a native Arabic speaker) — fine as a
// starting point, but worth a marketing/native review pass before this is
// considered final customer-facing copy.
const COPY = {
	en: {
		title: "My Subscriptions",
		subtitle: (n: number) => `${n} subscription${n !== 1 ? "s" : ""}`,
		stateLabels: {
			PENDING: "Pending",
			TRIAL: "Free Trial",
			ACTIVE: "Active",
			PAUSED: "Paused",
			PAST_DUE: "Payment Due",
			CANCELLED: "Cancelled",
			EXPIRED: "Expired",
		} as Record<string, string>,
		noSubscriptionsYet: "No subscriptions yet",
		noSubscriptionsNote: "Subscribe & Save on eligible products to see them here.",
		startShopping: "Start Shopping",
		every: "Delivered every",
		nextBilling: (date: string) => `Next delivery: ${date}`,
		trialEnds: (date: string) => `Trial ends: ${date}`,
		cyclesCompleted: (n: number) => `${n} deliver${n !== 1 ? "ies" : "y"} completed`,
		qty: "Qty",
		pause: "Pause",
		resume: "Resume",
		cancel: "Cancel",
		cancelling: "Cancelling…",
		pausing: "Pausing…",
		resuming: "Resuming…",
		cancelQuestion: "Cancel this subscription?",
		keepIt: "Keep it",
		confirmCancel: "Yes, cancel",
		chargedEvery: (amount: string) => `${amount} charged automatically`,
		deliverTo: "Deliver to",
		changeAddress: "Change address",
		chooseAddress: "Choose a saved address",
		saveAddress: "Save",
		saving: "Saving…",
		noAddresses: "Add an address in My Addresses first.",
		updateCard: "Update card",
		openingCard: "Opening…",
		cardNote: "Replacing the card costs a 5 QAR verification charge. Credit cards only (Visa, Mastercard, AMEX).",
		paymentFailed: "Your last payment did not go through. Update your card to keep your deliveries coming.",
	},
	ar: {
		title: "اشتراكاتي",
		subtitle: (n: number) => (n === 1 ? "اشتراك واحد" : n === 2 ? "اشتراكان" : `${n} اشتراكات`),
		stateLabels: {
			PENDING: "قيد الانتظار",
			TRIAL: "تجربة مجانية",
			ACTIVE: "نشط",
			PAUSED: "متوقف مؤقتًا",
			PAST_DUE: "دفعة مستحقة",
			CANCELLED: "ملغى",
			EXPIRED: "منتهي",
		} as Record<string, string>,
		noSubscriptionsYet: "لا توجد اشتراكات بعد",
		noSubscriptionsNote: "اشترك ووفّر على المنتجات المؤهلة لتظهر هنا.",
		startShopping: "ابدأ التسوق",
		every: "يتم التوصيل كل",
		nextBilling: (date: string) => `التوصيل القادم: ${date}`,
		trialEnds: (date: string) => `تنتهي التجربة: ${date}`,
		cyclesCompleted: (n: number) => `تم إتمام ${n} عملية توصيل`,
		qty: "الكمية",
		pause: "إيقاف مؤقت",
		resume: "استئناف",
		cancel: "إلغاء",
		cancelling: "جارٍ الإلغاء…",
		pausing: "جارٍ الإيقاف…",
		resuming: "جارٍ الاستئناف…",
		cancelQuestion: "هل تريد إلغاء هذا الاشتراك؟",
		keepIt: "الاحتفاظ به",
		confirmCancel: "نعم، إلغاء",
		chargedEvery: (amount: string) => `يتم خصم ${amount} تلقائيًا`,
		deliverTo: "التوصيل إلى",
		changeAddress: "تغيير العنوان",
		chooseAddress: "اختر عنوانًا محفوظًا",
		saveAddress: "حفظ",
		saving: "جارٍ الحفظ…",
		noAddresses: "أضف عنوانًا في صفحة عناويني أولًا.",
		updateCard: "تحديث البطاقة",
		openingCard: "جارٍ الفتح…",
		cardNote: "يتطلب تغيير البطاقة رسوم تحقق بقيمة 5 ريالات. بطاقات الائتمان فقط (فيزا، ماستركارد، أمريكان إكسبريس).",
		paymentFailed: "لم تتم عملية الدفع الأخيرة. حدّث بطاقتك لتستمر عمليات التوصيل.",
	},
} as const;

const STATE_COLORS: Record<string, string> = {
	PENDING: "bg-gray-100 text-gray-600",
	TRIAL: "bg-blue-100 text-blue-700",
	ACTIVE: "bg-green-100 text-green-700",
	PAUSED: "bg-amber-100 text-amber-700",
	PAST_DUE: "bg-red-100 text-red-700",
	CANCELLED: "bg-gray-100 text-gray-500",
	EXPIRED: "bg-gray-100 text-gray-500",
};

function formatDate(iso: string | null, locale: Locale) {
	if (!iso) return "-";
	return new Date(iso).toLocaleDateString(locale === "ar" ? "ar-QA" : "en-QA", { day: "numeric", month: "short", year: "numeric" });
}

// ── Subscription card ────────────────────────────────────────────────────────

type CardFetcherData = {
	subscription?: { state: SubscriptionState; nextBillingDate?: string | null; deliveryAddress?: SubscriptionAddress | null };
	payUrl?: string;
	error?: string;
};

function SubscriptionCard({ subscription, variant, addresses, vendureBase, locale, t }: { subscription: CustomerSubscription; variant: SubscriptionVariantInfo | undefined; addresses: CustomerAddress[]; vendureBase: string; locale: Locale; t: (typeof COPY)[Locale] }) {
	const [state, setState] = useState<SubscriptionState>(subscription.state);
	const [nextBillingDate, setNextBillingDate] = useState(subscription.nextBillingDate);
	const [deliveryAddress, setDeliveryAddress] = useState(subscription.deliveryAddress);
	const [confirmingCancel, setConfirmingCancel] = useState(false);
	const [editingAddress, setEditingAddress] = useState(false);
	const [addressId, setAddressId] = useState(addresses.find((a) => a.defaultShippingAddress)?.id ?? addresses[0]?.id ?? "");
	const fetcher = useFetcher<CardFetcherData>();
	const busy = fetcher.state !== "idle";
	const pendingIntent = fetcher.json && typeof fetcher.json === "object" ? (fetcher.json as Record<string, string>)._intent : null;

	useEffect(() => {
		if (fetcher.state !== "idle" || !fetcher.data) return;
		// Update card: SkipCash's own page (the API route only passes on https URLs).
		if (fetcher.data.payUrl) {
			window.location.assign(fetcher.data.payUrl);
			return;
		}
		const updated = fetcher.data.subscription;
		if (!updated) return;
		setState(updated.state);
		if (updated.nextBillingDate !== undefined) setNextBillingDate(updated.nextBillingDate ?? null);
		if (updated.deliveryAddress !== undefined) setDeliveryAddress(updated.deliveryAddress ?? null);
		setConfirmingCancel(false);
		setEditingAddress(false);
	}, [fetcher.data, fetcher.state]);

	function submit(intent: "pause" | "resume" | "cancel" | "card" | "address", extra: Record<string, string> = {}) {
		fetcher.submit({ _intent: intent, id: subscription.id, ...extra }, { method: "post", encType: "application/json", action: "/api/subscriptions" });
	}

	const isCard = subscription.billingMode === "GATEWAY";
	const image = variant?.featuredAsset?.preview ?? variant?.product.featuredAsset?.preview ?? null;
	const productHref = variant ? `/products/${variant.customFields?.slug ?? variant.product.slug}` : "#";
	// Card subscriptions are charged by SkipCash on a fixed schedule: no pause, cancel anytime.
	const canCancel = state === "ACTIVE" || state === "TRIAL" || state === "PAST_DUE";
	const canPause = !isCard && canCancel;
	const canResume = !isCard && state === "PAUSED";
	const canManageCard = isCard && (state === "ACTIVE" || state === "PAST_DUE");
	const cyclesCompleted = Math.max(0, subscription.currentCycleNumber - 1);
	const amount = isCard && subscription.recurringAmount !== null ? subscription.recurringAmount : subscription.unitPrice * subscription.quantity;
	const addressText = deliveryAddress ? [deliveryAddress.fullName, deliveryAddress.streetLine1, deliveryAddress.streetLine2, deliveryAddress.city].filter(Boolean).join(", ") : null;

	return (
		<div className="bg-white rounded-2xl shadow-sm p-5">
			<div className="flex items-start gap-4">
				<Link to={productHref} className="w-16 h-16 rounded-xl border border-gray-100 overflow-hidden bg-gray-50 shrink-0">
					{image ? (
						<img src={vendureImageUrl(image, vendureBase, { preset: "thumb", format: "webp" })} alt="" className="w-full h-full object-cover" />
					) : (
						<div className="w-full h-full flex items-center justify-center">
							<Package size={20} className="text-gray-300" />
						</div>
					)}
				</Link>

				<div className="min-w-0 flex-1">
					<div className="flex items-start justify-between gap-3">
						<div className="min-w-0">
							<Link to={productHref} className="font-medium text-gray-900 truncate hover:text-emerald-700 transition-colors block">
								{variant?.product.name ?? subscription.plan.name}
							</Link>
							<p className="text-xs text-gray-500 mt-0.5">
								{t.every} {subscriptionIntervalLabel(subscription.plan, locale)} · {t.qty} {subscription.quantity}
							</p>
						</div>
						<span className={`text-xs font-medium px-2.5 py-1 rounded-full shrink-0 ${STATE_COLORS[state] ?? "bg-gray-100 text-gray-600"}`}>{t.stateLabels[state] ?? state}</span>
					</div>

					<div className="flex items-center justify-between gap-3 mt-3 flex-wrap">
						<div className="text-xs text-gray-500 space-y-0.5">
							{state === "TRIAL" && subscription.trialEndsAt && <p>{t.trialEnds(formatDate(subscription.trialEndsAt, locale))}</p>}
							{(state === "ACTIVE" || state === "PAST_DUE") && nextBillingDate && (
								<p className="flex items-center gap-1">
									<Clock size={12} /> {t.nextBilling(formatDate(nextBillingDate, locale))}
								</p>
							)}
							{cyclesCompleted > 0 && <p>{t.cyclesCompleted(cyclesCompleted)}</p>}
						</div>
						<div className="text-end">
							<p className="text-sm font-semibold text-gray-900">{formatPrice(amount, subscription.currencyCode, locale)}</p>
							{isCard && <p className="text-[11px] text-gray-500">{t.chargedEvery(formatPrice(amount, subscription.currencyCode, locale))}</p>}
						</div>
					</div>

					{isCard && state === "PAST_DUE" && <p className="mt-3 text-xs text-red-700 bg-red-50 rounded-lg px-3 py-2">{t.paymentFailed}</p>}

					{isCard && addressText && (
						<p className="mt-3 flex items-start gap-1.5 text-xs text-gray-600">
							<MapPin size={12} className="shrink-0 mt-0.5" />
							<span>
								{t.deliverTo}: {addressText}
							</span>
						</p>
					)}

					{editingAddress && (
						<div className="mt-3 flex flex-wrap items-center gap-2">
							{addresses.length === 0 ? (
								<Link to="/account/addresses" className="text-xs font-medium text-emerald-700 hover:underline">
									{t.noAddresses}
								</Link>
							) : (
								<>
									<select value={addressId} onChange={(e) => setAddressId(e.target.value)} aria-label={t.chooseAddress} className="text-xs border border-gray-300 rounded-lg px-2 py-1.5 max-w-full">
										{addresses.map((a) => (
											<option key={a.id} value={a.id}>
												{[a.fullName, a.streetLine1, a.city].filter(Boolean).join(", ")}
											</option>
										))}
									</select>
									<button type="button" disabled={busy || !addressId} onClick={() => submit("address", { addressId })} className="text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg px-3 py-1.5 disabled:opacity-50">
										{busy && pendingIntent === "address" ? t.saving : t.saveAddress}
									</button>
									<button type="button" onClick={() => setEditingAddress(false)} className="text-xs font-medium text-gray-500 hover:underline">
										{t.keepIt}
									</button>
								</>
							)}
						</div>
					)}

					{(canCancel || canResume) && (
						<div className="flex items-center gap-4 mt-3 pt-3 border-t border-gray-100 flex-wrap">
							{confirmingCancel ? (
								<div className="flex items-center gap-3 text-xs">
									<span className="text-gray-500">{t.cancelQuestion}</span>
									<button type="button" onClick={() => submit("cancel")} disabled={busy} className="font-medium text-red-600 hover:underline disabled:opacity-50">
										{busy && pendingIntent === "cancel" ? t.cancelling : t.confirmCancel}
									</button>
									<button type="button" onClick={() => setConfirmingCancel(false)} className="font-medium text-gray-500 hover:underline">
										{t.keepIt}
									</button>
								</div>
							) : (
								<>
									{canPause && (
										<button type="button" onClick={() => submit("pause")} disabled={busy} className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-amber-700 transition-colors disabled:opacity-50">
											<PauseCircle size={14} /> {busy && pendingIntent === "pause" ? t.pausing : t.pause}
										</button>
									)}
									{canResume && (
										<button type="button" onClick={() => submit("resume")} disabled={busy} className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-emerald-700 transition-colors disabled:opacity-50">
											<PlayCircle size={14} /> {busy && pendingIntent === "resume" ? t.resuming : t.resume}
										</button>
									)}
									{canManageCard && (
										<>
											<button type="button" onClick={() => setEditingAddress(true)} disabled={busy} className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-emerald-700 transition-colors disabled:opacity-50">
												<MapPin size={14} /> {t.changeAddress}
											</button>
											<button type="button" onClick={() => submit("card")} disabled={busy} title={t.cardNote} className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-emerald-700 transition-colors disabled:opacity-50">
												<CreditCard size={14} /> {busy && pendingIntent === "card" ? t.openingCard : t.updateCard}
											</button>
										</>
									)}
									{canCancel && (
										<button type="button" onClick={() => setConfirmingCancel(true)} disabled={busy} className="flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-red-600 transition-colors disabled:opacity-50">
											<XCircle size={14} /> {t.cancel}
										</button>
									)}
								</>
							)}
						</div>
					)}

					{canManageCard && <p className="text-[11px] text-gray-400 mt-2">{t.cardNote}</p>}

					{fetcher.data?.error && <p className="text-xs text-red-600 mt-2">{fetcher.data.error}</p>}
				</div>
			</div>
		</div>
	);
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function SubscriptionsPage({ loaderData }: Route.ComponentProps) {
	const { customer, subscriptions, variantsById, vendureBase, renewalError } = loaderData;
	const locale = getLocaleFromPathname(useLocation().pathname);
	const t = COPY[locale];

	return (
		<AccountLayout customer={customer}>
			<div className="space-y-4">
				{renewalError && (
					<div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl px-5 py-3 text-sm">{renewalError}</div>
				)}
				<div className="bg-white rounded-2xl shadow-sm p-6">
					<div className="flex items-center justify-between">
						<div>
							<h2 className="text-lg font-semibold text-gray-900">{t.title}</h2>
							<p className="text-sm text-gray-500 mt-0.5">{t.subtitle(subscriptions.length)}</p>
						</div>
						<RefreshCw size={24} className="text-gray-300" />
					</div>
				</div>

				{subscriptions.length === 0 ? (
					<div className="bg-white rounded-2xl shadow-sm p-12 text-center">
						<RefreshCw size={48} className="text-gray-200 mx-auto mb-4" />
						<p className="font-semibold text-gray-900 mb-1">{t.noSubscriptionsYet}</p>
						<p className="text-sm text-gray-500 mb-6">{t.noSubscriptionsNote}</p>
						<Link to="/" className="inline-flex items-center gap-2 bg-emerald-600 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors">
							{t.startShopping}
						</Link>
					</div>
				) : (
					<div className="space-y-3">
						{subscriptions.map((sub) => (
							<SubscriptionCard key={sub.id} subscription={sub} variant={variantsById[sub.productVariantId]} addresses={customer.addresses ?? []} vendureBase={vendureBase} locale={locale} t={t} />
						))}
					</div>
				)}
			</div>
		</AccountLayout>
	);
}
