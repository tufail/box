import { useEffect, useState } from "react";
import { redirect, useFetcher, useLocation, useNavigation, Form } from "react-router";
import Link from "~/components/LocaleLink";
import type { Route } from "./+types/subscribe";
import { graphqlRequest } from "workers/graphqlClient";
import { GET_CUSTOMER_PROFILE_QUERY, type CustomerProfileData, type CustomerAddress } from "~/graphql/account";
import {
	AVAILABLE_SUBSCRIPTION_PLANS_QUERY,
	INITIATE_SUBSCRIPTION_PAYMENT_MUTATION,
	SET_SUBSCRIPTION_CHECKOUT_ADDRESS_MUTATION,
	SET_SUBSCRIPTION_CHECKOUT_SHIPPING_METHOD_MUTATION,
	START_SUBSCRIPTION_CHECKOUT_MUTATION,
	SUBSCRIPTION_CHECKOUT_QUERY,
	SUBSCRIPTION_CHECKOUT_SHIPPING_METHODS_QUERY,
	type AvailableSubscriptionPlansData,
	type SubscriptionCheckout,
	type SubscriptionCheckoutShippingMethod,
	type SubscriptionPlan,
} from "~/graphql/subscription";
import CheckoutLayout from "~/layouts/CheckoutLayout";
import { vendureImageUrl } from "~/components/VendureImage";
import { CreditCard, MapPin, Package, RefreshCw, Truck } from "lucide-react";
import { getLocaleFromPathname, localizePath, type Locale } from "~/lib/i18n";
import { formatPrice } from "~/lib/currency";
import { graphqlErrorMessage, subscriptionIntervalLabel } from "~/lib/subscriptionInterval";

// Per-product subscribe page (SkipCash card subscription).
//
//   /subscribe?variantId=..&planId=..&qty=..  -> login gate, then starts a checkout
//                                                and redirects to /subscribe?c=<id>
//   /subscribe?c=<checkoutId>                 -> address, delivery, pay
//
// The backend keeps this order separate from the cart and computes every amount
// (price, delivery, recurring charge, first renewal date). This page only shows
// what the server returns and never sends a price. After payment SkipCash returns
// the customer to /checkout/success, which confirms the payment with SkipCash.

export function meta() {
	return [{ title: "Subscribe - NutriBox" }, { name: "robots", content: "noindex, nofollow" }];
}

type Env = Parameters<typeof graphqlRequest>[0];

async function loadCustomer(env: Env, request: Request) {
	const { data } = await graphqlRequest<CustomerProfileData>(env, GET_CUSTOMER_PROFILE_QUERY, undefined, { request }).catch(() => ({ data: { activeCustomer: null } as CustomerProfileData }));
	return data.activeCustomer;
}

// Sets the delivery address (the backend checks it is one of the customer's own),
// then picks the delivery option when the address has exactly one.
async function selectAddress(env: Env, request: Request, id: string, addressId: string) {
	await graphqlRequest(env, SET_SUBSCRIPTION_CHECKOUT_ADDRESS_MUTATION, { id, addressId }, { request });
	const { data } = await graphqlRequest<{ subscriptionCheckoutShippingMethods: SubscriptionCheckoutShippingMethod[] }>(env, SUBSCRIPTION_CHECKOUT_SHIPPING_METHODS_QUERY, { id }, { request });
	if (data.subscriptionCheckoutShippingMethods.length === 1) {
		await graphqlRequest(env, SET_SUBSCRIPTION_CHECKOUT_SHIPPING_METHOD_MUTATION, { id, shippingMethodId: data.subscriptionCheckoutShippingMethods[0].id }, { request });
	}
}

export async function loader({ request, context }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	const url = new URL(request.url);
	const locale = getLocaleFromPathname(url.pathname);
	const vendureBase = (env.VENDURE_SHOP_API ?? "").replace(/\/shop-api\/?$/, "");

	const customer = await loadCustomer(env, request);
	if (!customer) {
		const returnTo = `${url.pathname}${url.search}`;
		return redirect(localizePath(`/login?redirect=${encodeURIComponent(returnTo)}`, locale));
	}

	const checkoutId = url.searchParams.get("c");

	// Step 1: coming from the product page (or back from login). Start the checkout,
	// then move to a URL that only carries the checkout id, so a refresh does not
	// start another one.
	if (!checkoutId) {
		const productVariantId = url.searchParams.get("variantId");
		const planId = url.searchParams.get("planId");
		const quantity = Math.min(10, Math.max(1, Number.parseInt(url.searchParams.get("qty") ?? "1", 10) || 1));
		if (!productVariantId || !planId) return redirect(localizePath("/", locale));
		try {
			const { data } = await graphqlRequest<{ startSubscriptionCheckout: SubscriptionCheckout }>(
				env,
				START_SUBSCRIPTION_CHECKOUT_MUTATION,
				{ input: { productVariantId, planId, quantity } },
				{ request }
			);
			const id = data.startSubscriptionCheckout.id;
			// Pre-select the default delivery address (and its delivery option when there
			// is only one), so most customers only have to tap Pay. Best-effort: the
			// customer can still pick another address on the page.
			const defaultAddress = customer.addresses.find((a) => a.defaultShippingAddress) ?? (customer.addresses.length === 1 ? customer.addresses[0] : null);
			if (defaultAddress) {
				try {
					await selectAddress(env, request, id, defaultAddress.id);
					return redirect(localizePath(`/subscribe?c=${encodeURIComponent(id)}&a=${encodeURIComponent(defaultAddress.id)}`, locale));
				} catch {
					// fall through to the page without an address
				}
			}
			return redirect(localizePath(`/subscribe?c=${encodeURIComponent(id)}`, locale));
		} catch (e) {
			return {
				startError: graphqlErrorMessage(e, locale === "ar" ? "تعذّر بدء الاشتراك." : "Could not start the subscription."),
				customer,
				checkout: null,
				variant: null,
				plan: null,
				shippingMethods: [],
				vendureBase,
				selectedAddressId: null,
			};
		}
	}

	let checkout: SubscriptionCheckout;
	try {
		const { data } = await graphqlRequest<{ subscriptionCheckout: SubscriptionCheckout }>(env, SUBSCRIPTION_CHECKOUT_QUERY, { id: checkoutId }, { request, locale });
		checkout = data.subscriptionCheckout;
	} catch {
		// Not this customer's checkout, or it expired: start again from the product.
		return redirect(localizePath("/account/subscriptions", locale));
	}
	if (checkout.state === "COMPLETED") return redirect(localizePath("/account/subscriptions", locale));

	const [plansRes, methodsRes] = await Promise.all([
		graphqlRequest<AvailableSubscriptionPlansData>(env, AVAILABLE_SUBSCRIPTION_PLANS_QUERY, { productVariantId: checkout.productVariantId }, { request, locale }).catch(() => null),
		checkout.hasShippingAddress
			? graphqlRequest<{ subscriptionCheckoutShippingMethods: SubscriptionCheckoutShippingMethod[] }>(env, SUBSCRIPTION_CHECKOUT_SHIPPING_METHODS_QUERY, { id: checkout.id }, { request }).catch(() => null)
			: Promise.resolve(null),
	]);

	return {
		startError: null,
		customer,
		checkout,
		variant: checkout.productVariant,
		plan: plansRes?.data.availableSubscriptionPlans.find((p) => p.id === checkout.planId) ?? null,
		shippingMethods: methodsRes?.data.subscriptionCheckoutShippingMethods ?? [],
		vendureBase,
		selectedAddressId: url.searchParams.get("a"),
	};
}

// When the action hands back the SkipCash link, the page is about to leave for
// SkipCash: skip re-running the loader (several API calls) so the redirect starts at once.
export function shouldRevalidate({ actionResult, defaultShouldRevalidate }: { actionResult?: unknown; defaultShouldRevalidate: boolean }) {
	if (actionResult && typeof actionResult === "object" && "payUrl" in actionResult) return false;
	return defaultShouldRevalidate;
}

export async function action({ request, context }: Route.ActionArgs) {
	const env = context.cloudflare.env;
	const url = new URL(request.url);
	const locale = getLocaleFromPathname(url.pathname);
	const form = await request.formData();
	const intent = String(form.get("_intent") ?? "");
	const id = url.searchParams.get("c");
	if (!id) return { error: "Missing checkout" };

	try {
		if (intent === "address") {
			const addressId = String(form.get("addressId") ?? "");
			await selectAddress(env, request, id, addressId);
			return redirect(localizePath(`/subscribe?c=${encodeURIComponent(id)}&a=${encodeURIComponent(addressId)}`, locale));
		}
		if (intent === "shipping") {
			const shippingMethodId = String(form.get("shippingMethodId") ?? "");
			await graphqlRequest(env, SET_SUBSCRIPTION_CHECKOUT_SHIPPING_METHOD_MUTATION, { id, shippingMethodId }, { request });
			return { ok: true };
		}
		if (intent === "pay") {
			const { data } = await graphqlRequest<{ initiateSubscriptionPayment: { payUrl: string; orderCode: string } }>(env, INITIATE_SUBSCRIPTION_PAYMENT_MUTATION, { id }, { request });
			const payUrl = data.initiateSubscriptionPayment.payUrl;
			// The backend only ever returns an https SkipCash page; never follow anything else.
			if (!/^https:\/\//i.test(payUrl)) return { error: locale === "ar" ? "تعذّر بدء الدفع." : "Could not start the payment." };
			// Returned to the page, which navigates the browser itself: a server
			// redirect to another site is not reliably followed after a form action.
			return { payUrl, orderCode: data.initiateSubscriptionPayment.orderCode };
		}
	} catch (e) {
		return { error: graphqlErrorMessage(e, locale === "ar" ? "حدث خطأ، حاول مرة أخرى." : "Something went wrong, please try again.") };
	}
	return { error: "Unknown action" };
}

// AI-translated Arabic (not yet reviewed by a native speaker).
const COPY = {
	en: {
		title: "Subscribe & Save",
		every: "Delivered every",
		qty: "Qty",
		deliverTo: "Deliver to",
		noAddress: "Add a delivery address to continue.",
		addAddress: "Add address",
		manageAddresses: "Manage addresses",
		delivery: "Delivery",
		chooseAddressFirst: "Choose an address to see delivery options.",
		noDelivery: "No delivery option is available for this address.",
		summary: "Summary",
		subtotal: "Subtotal",
		shipping: "Delivery",
		todayTotal: "Pay today",
		recurring: (amount: string, every: string) => `Then ${amount} charged automatically every ${every}`,
		firstRenewal: (date: string) => `Next charge and delivery: ${date}`,
		cardOnly: "Credit cards only: Visa, Mastercard or American Express. Debit cards and Apple Pay are not accepted for subscriptions.",
		terms: "Your price and delivery fee stay locked while you are subscribed. Cancel anytime from My Subscriptions. Your card is not charged after you cancel.",
		pay: "Pay & subscribe",
		paying: "Opening secure payment…",
		startOver: "Back to shopping",
		unavailable: "This subscription is no longer available.",
	},
	ar: {
		title: "اشترك ووفّر",
		every: "يتم التوصيل كل",
		qty: "الكمية",
		deliverTo: "التوصيل إلى",
		noAddress: "أضف عنوان توصيل للمتابعة.",
		addAddress: "إضافة عنوان",
		manageAddresses: "إدارة العناوين",
		delivery: "التوصيل",
		chooseAddressFirst: "اختر عنوانًا لعرض خيارات التوصيل.",
		noDelivery: "لا يتوفر خيار توصيل لهذا العنوان.",
		summary: "الملخص",
		subtotal: "المجموع الفرعي",
		shipping: "التوصيل",
		todayTotal: "الدفع اليوم",
		recurring: (amount: string, every: string) => `ثم يتم خصم ${amount} تلقائيًا كل ${every}`,
		firstRenewal: (date: string) => `الخصم والتوصيل القادم: ${date}`,
		cardOnly: "بطاقات الائتمان فقط: فيزا أو ماستركارد أو أمريكان إكسبريس. لا تُقبل بطاقات الخصم المباشر وApple Pay للاشتراكات.",
		terms: "يبقى السعر ورسوم التوصيل ثابتة طوال فترة اشتراكك. يمكنك الإلغاء في أي وقت من صفحة اشتراكاتي، ولن يتم الخصم من بطاقتك بعد الإلغاء.",
		pay: "ادفع واشترك",
		paying: "جارٍ فتح صفحة الدفع الآمنة…",
		startOver: "العودة للتسوق",
		unavailable: "هذا الاشتراك لم يعد متاحًا.",
	},
} as const;

function formatIsoDate(iso: string, locale: Locale) {
	// YYYY-MM-DD, a calendar date in Qatar: format it without a timezone shift.
	const [y, m, d] = iso.split("-").map(Number);
	return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1)).toLocaleDateString(locale === "ar" ? "ar-QA" : "en-QA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function addressLine(a: CustomerAddress) {
	return [a.streetLine1, a.streetLine2, a.city].filter(Boolean).join(", ");
}

export default function SubscribePage({ loaderData, actionData }: Route.ComponentProps) {
	const { startError, checkout, variant, plan, shippingMethods, customer, vendureBase, selectedAddressId } = loaderData;
	const locale = getLocaleFromPathname(useLocation().pathname);
	const t = COPY[locale];
	const navigation = useNavigation();
	const shippingFetcher = useFetcher<{ ok?: boolean; error?: string }>();
	const payResult = actionData as { error?: string; payUrl?: string; orderCode?: string } | undefined;
	const [redirecting, setRedirecting] = useState(false);
	// Same hand-off as the main checkout: SkipCash's return URL is a fixed portal
	// setting, so stash the order code for checkout.success.tsx, then leave for
	// SkipCash's hosted page (the action only ever returns an https URL).
	useEffect(() => {
		if (!payResult?.payUrl || !payResult.orderCode) return;
		sessionStorage.setItem("pendingOrderCode", payResult.orderCode);
		setRedirecting(true);
		window.location.href = payResult.payUrl;
	}, [payResult?.payUrl, payResult?.orderCode]);
	const paying = redirecting || (navigation.state !== "idle" && navigation.formData?.get("_intent") === "pay");
	const busy = redirecting || navigation.state !== "idle" || shippingFetcher.state !== "idle";
	const error = payResult?.error ?? shippingFetcher.data?.error ?? null;

	if (startError || !checkout) {
		return (
			<CheckoutLayout>
				<div className="max-w-xl mx-auto py-16 px-4 text-center">
					<RefreshCw size={40} className="text-gray-300 mx-auto mb-4" />
					<p className="text-gray-800 font-medium mb-6">{startError ?? t.unavailable}</p>
					<Link to="/" className="inline-flex bg-emerald-600 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-emerald-700">
						{t.startOver}
					</Link>
				</div>
			</CheckoutLayout>
		);
	}

	const addresses = customer?.addresses ?? [];
	const defaultAddressId = addresses.find((a) => a.defaultShippingAddress)?.id ?? null;
	const currentAddressId = checkout.hasShippingAddress ? selectedAddressId : null;
	const image = variant?.featuredAsset?.preview ?? variant?.product.featuredAsset?.preview ?? null;
	const every = plan ? subscriptionIntervalLabel(plan as SubscriptionPlan, locale) : "";
	const canPay = checkout.hasShippingAddress && !!checkout.shippingMethodId && checkout.recurringAmount !== null && !busy;
	const money = (v: number) => formatPrice(v, checkout.currencyCode, locale);
	// The address book (with the map pin distance delivery needs). The customer
	// comes back with the browser's back button; this checkout stays open.
	const addressesHref = "/account/addresses";

	return (
		<CheckoutLayout>
			<div className="max-w-3xl mx-auto py-8 px-4 space-y-4">
				<h1 className="text-2xl font-bold text-gray-900">{t.title}</h1>

				{/* Product */}
				<div className="bg-white rounded-2xl shadow-sm p-5 flex items-center gap-4">
					<div className="w-16 h-16 rounded-xl border border-gray-100 overflow-hidden bg-gray-50 shrink-0">
						{image ? (
							<img src={vendureImageUrl(image, vendureBase, { preset: "thumb", format: "webp" })} alt="" className="w-full h-full object-cover" />
						) : (
							<div className="w-full h-full flex items-center justify-center">
								<Package size={20} className="text-gray-300" />
							</div>
						)}
					</div>
					<div className="min-w-0 flex-1">
						<p className="font-medium text-gray-900 truncate">{variant?.name ?? variant?.product.name ?? ""}</p>
						<p className="text-xs text-gray-500 mt-0.5">
							{every && `${t.every} ${every} · `}
							{t.qty} {checkout.quantity}
						</p>
					</div>
					<p className="text-sm font-semibold text-gray-900">{money(checkout.subTotalWithTax)}</p>
				</div>

				{/* Address */}
				<div className="bg-white rounded-2xl shadow-sm p-5">
					<h2 className="flex items-center gap-2 font-semibold text-gray-900 mb-3">
						<MapPin size={16} /> {t.deliverTo}
					</h2>
					{addresses.length === 0 ? (
						<div className="text-sm text-gray-600">
							<p className="mb-3">{t.noAddress}</p>
							<Link to={addressesHref} className="inline-flex bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700">
								{t.addAddress}
							</Link>
						</div>
					) : (
						<div className="space-y-2">
							{addresses.map((a) => {
								const selected = currentAddressId === a.id;
								return (
									<Form method="post" key={a.id}>
										<input type="hidden" name="_intent" value="address" />
										<input type="hidden" name="addressId" value={a.id} />
										<button
											type="submit"
											disabled={busy}
											className={`w-full text-start rounded-xl border p-3 text-sm transition-colors disabled:opacity-60 ${selected ? "border-emerald-600 ring-1 ring-emerald-500 bg-emerald-50" : "border-gray-200 hover:border-gray-400"}`}
										>
											<span className="font-medium text-gray-900">{a.fullName}</span>
											{!currentAddressId && a.id === defaultAddressId && <span className="text-xs text-emerald-700 ms-2">★</span>}
											<span className="block text-gray-500 mt-0.5">{addressLine(a)}</span>
										</button>
									</Form>
								);
							})}
							<Link to={addressesHref} className="inline-block text-xs font-medium text-emerald-700 hover:underline mt-1">
								{t.manageAddresses}
							</Link>
						</div>
					)}
				</div>

				{/* Delivery method */}
				<div className="bg-white rounded-2xl shadow-sm p-5">
					<h2 className="flex items-center gap-2 font-semibold text-gray-900 mb-3">
						<Truck size={16} /> {t.delivery}
					</h2>
					{!checkout.hasShippingAddress ? (
						<p className="text-sm text-gray-500">{t.chooseAddressFirst}</p>
					) : shippingMethods.length === 0 ? (
						<p className="text-sm text-red-600">{t.noDelivery}</p>
					) : (
						<div className="space-y-2">
							{shippingMethods.map((m) => {
								const selected = checkout.shippingMethodId === m.id;
								return (
									<button
										key={m.id}
										type="button"
										disabled={busy}
										onClick={() => shippingFetcher.submit({ _intent: "shipping", shippingMethodId: m.id }, { method: "post" })}
										className={`w-full flex items-center justify-between rounded-xl border p-3 text-sm transition-colors disabled:opacity-60 ${selected ? "border-emerald-600 ring-1 ring-emerald-500 bg-emerald-50" : "border-gray-200 hover:border-gray-400"}`}
									>
										<span className="text-start">
											<span className="font-medium text-gray-900">{m.name}</span>
											{m.description && <span className="block text-xs text-gray-500">{m.description.replace(/<[^>]*>/g, "")}</span>}
										</span>
										<span className="font-semibold text-gray-900">{money(m.priceWithTax)}</span>
									</button>
								);
							})}
						</div>
					)}
				</div>

				{/* Summary + pay */}
				<div className="bg-white rounded-2xl shadow-sm p-5">
					<h2 className="font-semibold text-gray-900 mb-3">{t.summary}</h2>
					<dl className="text-sm space-y-1.5">
						<div className="flex justify-between">
							<dt className="text-gray-500">{t.subtotal}</dt>
							<dd>{money(checkout.subTotalWithTax)}</dd>
						</div>
						<div className="flex justify-between">
							<dt className="text-gray-500">{t.shipping}</dt>
							<dd>{checkout.shippingMethodId ? money(checkout.shippingWithTax) : "-"}</dd>
						</div>
						<div className="flex justify-between font-bold text-base pt-2 border-t border-gray-100">
							<dt>{t.todayTotal}</dt>
							<dd>{money(checkout.totalWithTax)}</dd>
						</div>
					</dl>

					{checkout.recurringAmount !== null && every && (
						<div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-sm text-emerald-900 space-y-1">
							<p className="font-medium">{t.recurring(money(checkout.recurringAmount), every)}</p>
							<p className="text-xs">{t.firstRenewal(formatIsoDate(checkout.firstRenewalDate, locale))}</p>
						</div>
					)}

					<p className="mt-4 flex items-start gap-2 text-xs text-gray-600">
						<CreditCard size={14} className="shrink-0 mt-0.5" /> {t.cardOnly}
					</p>
					<p className="mt-2 text-xs text-gray-500">{t.terms}</p>

					{error && <p className="mt-3 text-sm text-red-600">{error}</p>}

					<Form method="post" className="mt-4">
						<input type="hidden" name="_intent" value="pay" />
						<button type="submit" disabled={!canPay} className="w-full text-white font-bold text-base py-4 rounded-full bg-[#3b8578] hover:bg-[#2e6b61] disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors">
							{paying ? t.paying : t.pay}
						</button>
					</Form>
				</div>
			</div>
		</CheckoutLayout>
	);
}
