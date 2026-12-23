// Field shapes match the subscriptions plugin shop API extensions
// (D:\others\ecom\nutrient\src\plugins\subscriptions\api\subscription-shop.extensions.ts).

export type SubscriptionInterval = "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "ANNUAL";

export type SubscriptionState = "PENDING" | "TRIAL" | "ACTIVE" | "PAUSED" | "PAST_DUE" | "CANCELLED" | "EXPIRED";

export type SubscriptionCycleState = "PENDING" | "AWAITING_PAYMENT" | "SUCCESS" | "FAILED" | "SKIPPED" | "AWAITING_STOCK" | "NEEDS_REVIEW";

// EMAIL = old flow (pay each cycle from an email link); GATEWAY = card charged
// automatically by SkipCash (the per-product subscribe flow).
export type SubscriptionBillingMode = "EMAIL" | "GATEWAY";

export interface SubscriptionAddress {
	fullName: string | null;
	streetLine1: string | null;
	streetLine2: string | null;
	city: string | null;
	province: string | null;
	phoneNumber: string | null;
}

export interface SubscriptionPlan {
	id: string;
	name: string;
	description: string | null;
	interval: SubscriptionInterval;
	intervalCount: number;
	discountPercent: number;
	trialDays: number;
	maxCycles: number;
	isActive: boolean;
	sortOrder: number;
}

export interface SubscriptionCyclePublic {
	id: string;
	createdAt: string;
	cycleNumber: number;
	state: SubscriptionCycleState;
	scheduledAt: string;
	processedAt: string | null;
	amount: number;
	currencyCode: string;
}

export interface CustomerSubscription {
	id: string;
	createdAt: string;
	updatedAt: string;
	plan: SubscriptionPlan;
	productVariantId: string;
	quantity: number;
	state: SubscriptionState;
	unitPrice: number;
	currencyCode: string;
	nextBillingDate: string | null;
	currentCycleNumber: number;
	cancelledAt: string | null;
	pausedAt: string | null;
	pausedUntil: string | null;
	trialEndsAt: string | null;
	cycles: SubscriptionCyclePublic[];
	billingMode: SubscriptionBillingMode;
	recurringAmount: number | null;
	deliveryAddress: SubscriptionAddress | null;
	productVariant: SubscriptionVariantInfo | null;
}

export interface AvailableSubscriptionPlansData {
	availableSubscriptionPlans: SubscriptionPlan[];
}

export interface MySubscriptionsData {
	mySubscriptions: CustomerSubscription[];
}

export interface CancelMySubscriptionData {
	cancelMySubscription: CustomerSubscription;
}

export interface PauseMySubscriptionData {
	pauseMySubscription: CustomerSubscription;
}

export interface ResumeMySubscriptionData {
	resumeMySubscription: CustomerSubscription;
}

// CustomerSubscription only carries productVariantId (a scalar) — this is used
// to separately look up display info (name/image/product link) for the
// account "My Subscriptions" page.
export interface SubscriptionVariantInfo {
	id: string;
	name: string;
	sku: string;
	featuredAsset: { preview: string } | null;
	customFields: { slug: string | null } | null;
	product: { name: string; slug: string; featuredAsset: { preview: string } | null };
}

export interface SubscriptionVariantData {
	productVariant: SubscriptionVariantInfo | null;
}

// ─── Queries ─────────────────────────────────────────────────────────────────

// Display info for the subscribed product. The Shop API has no productVariant(id)
// query, so the backend returns it on CustomerSubscription and SubscriptionCheckout.
const SUBSCRIPTION_VARIANT_FIELDS = `
	id
	name
	sku
	featuredAsset { preview }
	customFields { slug }
	product { name slug featuredAsset { preview } }
`;

const SUBSCRIPTION_PLAN_FIELDS = `
	id
	name
	description
	interval
	intervalCount
	discountPercent
	trialDays
	maxCycles
	isActive
	sortOrder
`;

export const AVAILABLE_SUBSCRIPTION_PLANS_QUERY = `
	query AvailableSubscriptionPlans($productVariantId: ID!) {
		availableSubscriptionPlans(productVariantId: $productVariantId) {
			${SUBSCRIPTION_PLAN_FIELDS}
		}
	}
`;

export const MY_SUBSCRIPTIONS_QUERY = `
	query MySubscriptions {
		mySubscriptions {
			id
			createdAt
			updatedAt
			plan { ${SUBSCRIPTION_PLAN_FIELDS} }
			productVariantId
			quantity
			state
			unitPrice
			currencyCode
			nextBillingDate
			currentCycleNumber
			cancelledAt
			pausedAt
			pausedUntil
			trialEndsAt
			billingMode
			recurringAmount
			deliveryAddress { fullName streetLine1 streetLine2 city province phoneNumber }
			productVariant { ${SUBSCRIPTION_VARIANT_FIELDS} }
			cycles {
				id
				createdAt
				cycleNumber
				state
				scheduledAt
				processedAt
				amount
				currencyCode
			}
		}
	}
`;


// ─── Mutations ───────────────────────────────────────────────────────────────

export const CANCEL_MY_SUBSCRIPTION_MUTATION = `
	mutation CancelMySubscription($id: ID!, $reason: String) {
		cancelMySubscription(id: $id, reason: $reason) {
			id
			state
			cancelledAt
		}
	}
`;

export const PAUSE_MY_SUBSCRIPTION_MUTATION = `
	mutation PauseMySubscription($id: ID!, $until: DateTime) {
		pauseMySubscription(id: $id, until: $until) {
			id
			state
			pausedAt
			pausedUntil
		}
	}
`;

export const RESUME_MY_SUBSCRIPTION_MUTATION = `
	mutation ResumeMySubscription($id: ID!) {
		resumeMySubscription(id: $id) {
			id
			state
			nextBillingDate
		}
	}
`;

export interface SubscriptionRenewalOrder {
	orderCode: string;
	totalWithTax: number;
	currencyCode: string;
}

export interface InitiateSubscriptionRenewalData {
	initiateSubscriptionRenewal: SubscriptionRenewalOrder;
}

// ─── Per-product card subscription (SkipCash recurring) ─────────────────────
// Separate from the cart: the backend builds its own order for the subscription,
// so the customer's cart is never touched. Login required. Every amount here is
// computed and locked by the server; the storefront only displays it.

export type SubscriptionCheckoutState = "OPEN" | "PAYMENT_INITIATED" | "COMPLETED";

export interface SubscriptionCheckout {
	id: string;
	orderCode: string;
	state: SubscriptionCheckoutState;
	productVariantId: string;
	planId: string;
	quantity: number;
	currencyCode: string;
	unitPriceWithTax: number;
	subTotalWithTax: number;
	shippingWithTax: number;
	totalWithTax: number;
	recurringAmount: number | null;
	firstRenewalDate: string;
	hasShippingAddress: boolean;
	shippingMethodId: string | null;
	productVariant: SubscriptionVariantInfo | null;
}

export interface SubscriptionCheckoutShippingMethod {
	id: string;
	code: string;
	name: string;
	description: string;
	priceWithTax: number;
}

const SUBSCRIPTION_CHECKOUT_FIELDS = `
	id
	orderCode
	state
	productVariantId
	planId
	quantity
	currencyCode
	unitPriceWithTax
	subTotalWithTax
	shippingWithTax
	totalWithTax
	recurringAmount
	firstRenewalDate
	hasShippingAddress
	shippingMethodId
	productVariant { ${SUBSCRIPTION_VARIANT_FIELDS} }
`;

export const SUBSCRIPTION_CHECKOUT_QUERY = `
	query SubscriptionCheckout($id: ID!) {
		subscriptionCheckout(id: $id) { ${SUBSCRIPTION_CHECKOUT_FIELDS} }
	}
`;

export const SUBSCRIPTION_CHECKOUT_SHIPPING_METHODS_QUERY = `
	query SubscriptionCheckoutShippingMethods($id: ID!) {
		subscriptionCheckoutShippingMethods(id: $id) { id code name description priceWithTax }
	}
`;

export const START_SUBSCRIPTION_CHECKOUT_MUTATION = `
	mutation StartSubscriptionCheckout($input: StartSubscriptionCheckoutInput!) {
		startSubscriptionCheckout(input: $input) { ${SUBSCRIPTION_CHECKOUT_FIELDS} }
	}
`;

export const SET_SUBSCRIPTION_CHECKOUT_ADDRESS_MUTATION = `
	mutation SetSubscriptionCheckoutAddress($id: ID!, $addressId: ID!) {
		setSubscriptionCheckoutAddress(id: $id, addressId: $addressId) { ${SUBSCRIPTION_CHECKOUT_FIELDS} }
	}
`;

export const SET_SUBSCRIPTION_CHECKOUT_SHIPPING_METHOD_MUTATION = `
	mutation SetSubscriptionCheckoutShippingMethod($id: ID!, $shippingMethodId: ID!) {
		setSubscriptionCheckoutShippingMethod(id: $id, shippingMethodId: $shippingMethodId) { ${SUBSCRIPTION_CHECKOUT_FIELDS} }
	}
`;

export const INITIATE_SUBSCRIPTION_PAYMENT_MUTATION = `
	mutation InitiateSubscriptionPayment($id: ID!) {
		initiateSubscriptionPayment(id: $id) { payUrl orderCode }
	}
`;

export interface UpdateMySubscriptionAddressData {
	updateMySubscriptionAddress: { id: string; state: SubscriptionState; deliveryAddress: SubscriptionAddress | null };
}

export const UPDATE_MY_SUBSCRIPTION_ADDRESS_MUTATION = `
	mutation UpdateMySubscriptionAddress($id: ID!, $addressId: ID!) {
		updateMySubscriptionAddress(id: $id, addressId: $addressId) {
			id
			state
			deliveryAddress { fullName streetLine1 streetLine2 city province phoneNumber }
		}
	}
`;

export const REQUEST_SUBSCRIPTION_CARD_UPDATE_MUTATION = `
	mutation RequestSubscriptionCardUpdate($id: ID!) {
		requestSubscriptionCardUpdate(id: $id)
	}
`;

export const INITIATE_SUBSCRIPTION_RENEWAL_MUTATION = `
	mutation InitiateSubscriptionRenewal($subscriptionId: ID!, $cycleId: ID) {
		initiateSubscriptionRenewal(subscriptionId: $subscriptionId, cycleId: $cycleId) {
			orderCode
			totalWithTax
			currencyCode
		}
	}
`;
