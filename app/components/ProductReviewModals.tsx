// Review popups used on the product page: "Write a Review" and "All reviews".
// They replace the old standalone /products/:slug/reviews page (now a 301 to the product
// page) so reviews are read and written without leaving the product page.
// Reviews are a product-level pool shared by every variant, so data is always fetched by
// the base product slug.
import { useState, useEffect, useRef, useCallback } from "react";
import { useFetcher, useLocation } from "react-router";
import Link from "~/components/LocaleLink";
import type { ActiveCustomer } from "~/graphql/checkout";
import { Star, BadgeCheck, ThumbsUp, ThumbsDown, X, ImagePlus } from "lucide-react";
import type { ProductRatingSummary, ReviewItem, ReviewSortOrder } from "~/graphql/product";
import { getLocaleFromPathname } from "~/lib/i18n";
import { useFocusTrap } from "~/hooks/useFocusTrap";

const PAGE_SIZE = 10;

// AI-translated (not yet reviewed by a native Arabic speaker).
const REVIEWS_COPY = {
	en: {
		starsOutOf5: (n: number) => `${n} out of 5 stars`,
		verifiedPurchase: "Verified Purchase",
		customerPhotoAlt: "Customer photo",
		helpfulQuestion: "Helpful?",
		star: (s: number) => `${s} star${s > 1 ? "s" : ""}`,
		close: "Close",
		signInToWrite: "Sign in to Write a Review",
		needLoginToShare: "You need to be logged in to share your experience.",
		signIn: "Sign In",
		createAccount: "Create Account",
		cancel: "Cancel",
		reviewSubmitted: "Review Submitted!",
		pendingApproval: "Thank you. Your review is pending approval and will appear shortly.",
		writeAReview: "Write a Review",
		shareExperience: "Share your experience to help other shoppers.",
		yourRating: "Your Rating",
		selectRatingPrompt: "Please select a rating.",
		reviewTitle: "Review Title",
		summariseExperience: "Summarise your experience",
		review: "Review",
		tellOthers: "Tell others what you think...",
		location: "Location",
		locationPlaceholder: "e.g. Doha, Qatar",
		language: "Language",
		english: "English",
		arabic: "Arabic",
		other: "Other",
		photosOptional: "Photos",
		optionalUpTo5: "(optional · up to 5)",
		add: "Add",
		removeImage: "Remove image",
		uploadingPhotos: "Uploading photos…",
		submitting: "Submitting…",
		submitReview: "Submit Review",
		sortMostRelevant: "Most Relevant",
		sortNewest: "Newest",
		sortHighestRated: "Highest Rated",
		sortLowestRated: "Lowest Rated",
		sortMostHelpful: "Most Helpful",
		customerReviews: "Customer Reviews",
		allLanguages: "All",
		filter: "Filter",
		verifiedOnly: "Verified only",
		withPhotos: "With photos",
		reviews: "reviews",
		sort: "Sort:",
		noReviewsMatch: "No reviews match your filters.",
		clearAllFilters: "Clear all filters",
		loadMore: "Load more reviews",
		loading: "Loading…",
	},
	ar: {
		starsOutOf5: (n: number) => `${n} من 5 نجوم`,
		verifiedPurchase: "عملية شراء موثّقة",
		customerPhotoAlt: "صورة من العميل",
		helpfulQuestion: "مفيد؟",
		star: (s: number) => (s === 1 ? "نجمة واحدة" : s === 2 ? "نجمتان" : `${s} نجوم`),
		close: "إغلاق",
		signInToWrite: "سجّل الدخول لكتابة تقييم",
		needLoginToShare: "يجب تسجيل الدخول لمشاركة تجربتك.",
		signIn: "تسجيل الدخول",
		createAccount: "إنشاء حساب",
		cancel: "إلغاء",
		reviewSubmitted: "تم إرسال التقييم!",
		pendingApproval: "شكرًا لك. تقييمك قيد المراجعة وسيظهر قريبًا.",
		writeAReview: "أضف تقييمًا",
		shareExperience: "شارك تجربتك لمساعدة المتسوقين الآخرين.",
		yourRating: "تقييمك",
		selectRatingPrompt: "يرجى اختيار تقييم.",
		reviewTitle: "عنوان التقييم",
		summariseExperience: "لخّص تجربتك",
		review: "التقييم",
		tellOthers: "أخبر الآخرين برأيك...",
		location: "الموقع",
		locationPlaceholder: "مثال: الدوحة، قطر",
		language: "اللغة",
		english: "الإنجليزية",
		arabic: "العربية",
		other: "أخرى",
		photosOptional: "الصور",
		optionalUpTo5: "(اختياري · حتى 5 صور)",
		add: "إضافة",
		removeImage: "إزالة الصورة",
		uploadingPhotos: "جارٍ رفع الصور…",
		submitting: "جارٍ الإرسال…",
		submitReview: "إرسال التقييم",
		sortMostRelevant: "الأكثر صلة",
		sortNewest: "الأحدث",
		sortHighestRated: "الأعلى تقييمًا",
		sortLowestRated: "الأقل تقييمًا",
		sortMostHelpful: "الأكثر فائدة",
		customerReviews: "تقييمات العملاء",
		allLanguages: "الكل",
		filter: "تصفية",
		verifiedOnly: "الموثّقة فقط",
		withPhotos: "مع صور",
		reviews: "تقييمات",
		sort: "ترتيب:",
		noReviewsMatch: "لا توجد تقييمات مطابقة لعوامل التصفية.",
		clearAllFilters: "مسح جميع عوامل التصفية",
		loadMore: "عرض المزيد من التقييمات",
		loading: "جارٍ التحميل…",
	},
} as const;

function useCopy() {
	const locale = getLocaleFromPathname(useLocation().pathname);
	return { t: REVIEWS_COPY[locale], locale };
}

function Stars({ value, size = 14 }: { value: number; size?: number }) {
	const { t } = useCopy();
	return (
		<span className="flex items-center gap-0.5" aria-label={t.starsOutOf5(value)}>
			{[1, 2, 3, 4, 5].map((s) => {
				const fill = value >= s ? 1 : value >= s - 0.5 ? 0.5 : 0;
				return (
					<span key={s} className="relative inline-block" style={{ width: size, height: size }}>
						<Star size={size} className="text-gray-200" fill="currentColor" />
						{fill > 0 && (
							<span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
								<Star size={size} className="text-amber-400" fill="currentColor" />
							</span>
						)}
					</span>
				);
			})}
		</span>
	);
}

function ModalReviewCard({ review, productName, onVote }: { review: ReviewItem; productName: string; onVote?: (id: string, vote: "HELPFUL" | "NOT_HELPFUL") => void }) {
	const { t, locale } = useCopy();
	return (
		<article className="border border-gray-100 rounded-xl p-4 bg-white">
			<div className="flex items-start justify-between gap-3 mb-2">
				<div>
					<Stars value={review.rating} size={13} />
					{review.title && <p className="font-semibold text-sm text-gray-900 mt-1">{review.title}</p>}
				</div>
				{review.isVerifiedPurchase && (
					<span className="flex items-center gap-1 text-[11px] text-green-700 bg-green-50 border border-green-100 rounded-full px-2 py-0.5 shrink-0">
						<BadgeCheck size={11} />
						{t.verifiedPurchase}
					</span>
				)}
			</div>
			<p className="text-sm text-gray-700 leading-relaxed">{review.body}</p>
			{review.images.length > 0 && (
				<div className="flex gap-2 mt-3 flex-wrap">
					{review.images.map((img, i) => (
						<img key={i} src={img.url} alt={`${t.customerPhotoAlt} - ${productName}`} className="w-20 h-20 object-cover rounded-lg border border-gray-100" loading="lazy" />
					))}
				</div>
			)}
			<div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-50 flex-wrap gap-2">
				<div className="text-xs text-gray-400">
					<span className="font-medium text-gray-600">{review.authorName}</span>
					{review.authorLocation && <span> · {review.authorLocation}</span>}
					<span> · {new Date(review.createdAt).toLocaleDateString(locale === "ar" ? "ar-QA" : "en-US", { year: "numeric", month: "short", day: "numeric" })}</span>
				</div>
				{onVote && (
					<div className="flex items-center gap-3 text-xs text-gray-400">
						<span>{t.helpfulQuestion}</span>
						<button onClick={() => onVote(review.id, "HELPFUL")} className={`flex items-center gap-1 hover:text-green-600 transition-colors ${review.myVote === "HELPFUL" ? "text-green-600 font-medium" : ""}`}>
							<ThumbsUp size={12} /> {review.helpfulCount}
						</button>
						<button onClick={() => onVote(review.id, "NOT_HELPFUL")} className={`flex items-center gap-1 hover:text-red-500 transition-colors ${review.myVote === "NOT_HELPFUL" ? "text-red-500 font-medium" : ""}`}>
							<ThumbsDown size={12} /> {review.notHelpfulCount}
						</button>
					</div>
				)}
			</div>
		</article>
	);
}

function StarSelector({ value, onChange, labelledBy }: { value: number; onChange: (v: number) => void; labelledBy?: string }) {
	const [hovered, setHovered] = useState(0);
	const { t } = useCopy();
	return (
		<div className="flex gap-1" role="radiogroup" aria-labelledby={labelledBy}>
			{[1, 2, 3, 4, 5].map((s) => (
				<button
					key={s}
					type="button"
					role="radio"
					aria-checked={value === s}
					onClick={() => onChange(s)}
					onMouseEnter={() => setHovered(s)}
					onMouseLeave={() => setHovered(0)}
					className="transition-transform hover:scale-110"
					aria-label={t.star(s)}
				>
					<Star size={28} className={(hovered || value) >= s ? "text-amber-400" : "text-gray-300"} fill={(hovered || value) >= s ? "currentColor" : "none"} />
				</button>
			))}
		</div>
	);
}

// ── Write a Review ──────────────────────────────────────────────────────────

// pageSlug: the URL being viewed (variant or bare product) -- after signing in, the shopper
// comes back to that same page with ?review=write, which reopens this popup.
export function WriteReviewModal({ pageSlug, productId, onClose, customer }: { pageSlug: string; productId: string; onClose: () => void; customer: ActiveCustomer | null }) {
	const { t } = useCopy();
	const fetcher = useFetcher<{ ok: boolean; error?: string }>();
	const [rating, setRating] = useState(0);
	const [done, setDone] = useState(false);
	const [imageFiles, setImageFiles] = useState<File[]>([]);
	const [previews, setPreviews] = useState<string[]>([]);
	const [uploading, setUploading] = useState(false);
	const [uploadError, setUploadError] = useState<string | null>(null);
	const dialogRef = useRef<HTMLDivElement>(null);
	useFocusTrap(dialogRef, true, onClose);
	const returnTo = encodeURIComponent(`/products/${pageSlug}?review=write`);

	useEffect(() => {
		if (fetcher.state !== "idle" || !fetcher.data) return;
		if (fetcher.data.ok) setDone(true);
	}, [fetcher.state, fetcher.data]);

	useEffect(
		() => () => {
			previews.forEach(URL.revokeObjectURL);
		},
		[previews],
	);

	function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
		const selected = Array.from(e.target.files ?? []);
		const toAdd = selected.slice(0, 5 - imageFiles.length);
		setImageFiles((prev) => [...prev, ...toAdd]);
		setPreviews((prev) => [...prev, ...toAdd.map((f) => URL.createObjectURL(f))]);
		e.target.value = "";
	}

	function removeImage(idx: number) {
		URL.revokeObjectURL(previews[idx]);
		setImageFiles((prev) => prev.filter((_, i) => i !== idx));
		setPreviews((prev) => prev.filter((_, i) => i !== idx));
	}

	async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		if (!rating) return;
		const fd = new FormData(e.currentTarget);
		setUploadError(null);

		let imageUrls: string[] = [];
		if (imageFiles.length > 0) {
			setUploading(true);
			try {
				const form = new FormData();
				imageFiles.forEach((f) => form.append("files", f));
				const res = await fetch("/review-images/upload", { method: "POST", body: form });
				const data = (await res.json()) as { urls?: string[]; error?: string };
				if (!res.ok) throw new Error(data.error ?? "Image upload failed");
				imageUrls = data.urls ?? [];
			} catch (err) {
				setUploadError(err instanceof Error ? err.message : "Image upload failed");
				setUploading(false);
				return;
			}
			setUploading(false);
		}

		const body: Record<string, unknown> = {
			_intent: "submit",
			productId,
			rating,
			body: fd.get("body") as string,
			languageCode: fd.get("languageCode") as string,
			imageUrls,
		};
		const title = (fd.get("title") as string).trim();
		const loc = (fd.get("authorLocation") as string).trim();
		if (title) body.title = title;
		if (loc) body.authorLocation = loc;
		fetcher.submit(body as Parameters<typeof fetcher.submit>[0], { method: "POST", action: "/api/reviews", encType: "application/json" });
	}

	const busy = uploading || fetcher.state !== "idle";

	return (
		<div className="fixed inset-0 z-50 overflow-y-auto">
			<div className="fixed inset-0 bg-black/50" onClick={onClose} />
			<div className="flex min-h-full items-center justify-center p-4">
				<div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="write-review-title" tabIndex={-1} className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 z-10">
					<button onClick={onClose} className="absolute top-4 end-4 text-gray-400 hover:text-gray-600 transition-colors" aria-label={t.close}>
						<X size={20} />
					</button>

					{!customer ? (
						<div className="text-center py-8">
							<div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
								<BadgeCheck size={32} className="text-primary" />
							</div>
							<h3 id="write-review-title" className="text-lg font-bold text-gray-900 mb-2">
								{t.signInToWrite}
							</h3>
							<p className="text-sm text-gray-500 mb-6">{t.needLoginToShare}</p>
							<div className="flex flex-col gap-3">
								<Link to={`/login?redirect=${returnTo}`} onClick={onClose} className="w-full text-center bg-black hover:bg-gray-800 text-white font-semibold py-3 rounded-full transition-colors text-sm">
									{t.signIn}
								</Link>
								<Link to={`/register?redirect=${returnTo}`} onClick={onClose} className="w-full text-center border border-primary text-primary font-semibold py-3 rounded-full hover:bg-primary/5 transition-colors text-sm">
									{t.createAccount}
								</Link>
								<button onClick={onClose} className="text-sm text-gray-400 hover:text-gray-600 transition-colors">
									{t.cancel}
								</button>
							</div>
						</div>
					) : done ? (
						<div className="text-center py-8">
							<div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
								<BadgeCheck size={32} className="text-green-600" />
							</div>
							<h3 id="write-review-title" className="text-lg font-bold text-gray-900 mb-2">
								{t.reviewSubmitted}
							</h3>
							<p className="text-sm text-gray-500 mb-6">{t.pendingApproval}</p>
							<button onClick={onClose} className="bg-primary text-white px-8 py-2.5 rounded-full text-sm font-semibold hover:bg-primary/90 transition-colors">
								{t.close}
							</button>
						</div>
					) : (
						<>
							<h2 id="write-review-title" className="text-lg font-bold text-gray-900 mb-1">
								{t.writeAReview}
							</h2>
							<p className="text-sm text-gray-500 mb-5">{t.shareExperience}</p>

							<form onSubmit={handleSubmit} className="space-y-4">
								<div>
									<label id="review-rating-label" className="block text-sm font-medium text-gray-700 mb-2">
										{t.yourRating} <span className="text-red-500">*</span>
									</label>
									<StarSelector value={rating} onChange={setRating} labelledBy="review-rating-label" />
									{!rating && fetcher.data && <p className="text-xs text-red-500 mt-1">{t.selectRatingPrompt}</p>}
								</div>

								<div>
									<label htmlFor="review-title" className="block text-sm font-medium text-gray-700 mb-1">
										{t.reviewTitle}
									</label>
									<input id="review-title" name="title" type="text" placeholder={t.summariseExperience} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
								</div>

								<div>
									<label htmlFor="review-body" className="block text-sm font-medium text-gray-700 mb-1">
										{t.review} <span className="text-red-500">*</span>
									</label>
									<textarea id="review-body" name="body" required rows={4} placeholder={t.tellOthers} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary resize-none" />
								</div>

								<div>
									<label htmlFor="review-authorLocation" className="block text-sm font-medium text-gray-700 mb-1">
										{t.location}
									</label>
									<input id="review-authorLocation" name="authorLocation" type="text" placeholder={t.locationPlaceholder} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary" />
								</div>

								<div>
									<label htmlFor="review-languageCode" className="block text-sm font-medium text-gray-700 mb-1">
										{t.language}
									</label>
									<select id="review-languageCode" name="languageCode" defaultValue="en" className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white">
										<option value="en">{t.english}</option>
										<option value="ar">{t.arabic}</option>
										<option value="other">{t.other}</option>
									</select>
								</div>

								<div>
									<label className="block text-sm font-medium text-gray-700 mb-2">
										{t.photosOptional} <span className="text-gray-400 font-normal">{t.optionalUpTo5}</span>
									</label>
									<div className="flex flex-wrap gap-2">
										{previews.map((src, i) => (
											<div key={i} className="relative w-16 h-16 shrink-0">
												<img src={src} alt="" className="w-full h-full object-cover rounded-lg border border-gray-200" />
												<button type="button" onClick={() => removeImage(i)} className="absolute -top-1.5 -end-1.5 w-5 h-5 bg-white border border-gray-200 rounded-full flex items-center justify-center shadow-sm hover:bg-red-50 transition-colors" aria-label={t.removeImage}>
													<X size={10} className="text-gray-500" />
												</button>
											</div>
										))}
										{imageFiles.length < 5 && (
											<label className="w-16 h-16 border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors shrink-0">
												<ImagePlus size={16} className="text-gray-400" />
												<span className="text-[10px] text-gray-400 mt-0.5">{t.add}</span>
												<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple className="sr-only" onChange={handleFileChange} />
											</label>
										)}
									</div>
									{uploadError && <p className="text-xs text-red-500 mt-1.5">{uploadError}</p>}
								</div>

								{fetcher.data?.error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-sm">{fetcher.data.error}</div>}

								<button type="submit" disabled={busy || !rating} className="w-full bg-[#3b8578] hover:bg-[#2e6b61] disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-full transition-colors text-sm">
									{uploading ? t.uploadingPhotos : fetcher.state !== "idle" ? t.submitting : t.submitReview}
								</button>
							</form>
						</>
					)}
				</div>
			</div>
		</div>
	);
}

// ── All reviews ─────────────────────────────────────────────────────────────

export type ReviewFilters = { rating: number | null; lang: string | null; verified: boolean; images: boolean };
export const NO_REVIEW_FILTERS: ReviewFilters = { rating: null, lang: null, verified: false, images: false };

export function AllReviewsModal({
	productSlug,
	productName,
	summary,
	initialFilters,
	isLoggedIn,
	onWrite,
	onClose,
}: {
	productSlug: string;
	productName: string;
	summary: ProductRatingSummary;
	initialFilters: ReviewFilters;
	isLoggedIn: boolean;
	onWrite: () => void;
	onClose: () => void;
}) {
	const { t } = useCopy();
	const dialogRef = useRef<HTMLDivElement>(null);
	useFocusTrap(dialogRef, true, onClose);

	const [filters, setFilters] = useState<ReviewFilters>(initialFilters);
	const [sort, setSort] = useState<ReviewSortOrder>("MOST_RELEVANT");
	const [items, setItems] = useState<ReviewItem[]>([]);
	const [total, setTotal] = useState(0);
	const [loading, setLoading] = useState(false);
	const requestId = useRef(0);

	const load = useCallback(
		async (skip: number) => {
			const id = ++requestId.current;
			setLoading(true);
			const params = new URLSearchParams({ slug: productSlug, sort, take: String(PAGE_SIZE), skip: String(skip) });
			if (filters.rating) params.set("rating", String(filters.rating));
			if (filters.lang) params.set("lang", filters.lang);
			if (filters.verified) params.set("verified", "true");
			if (filters.images) params.set("images", "true");
			try {
				const res = await fetch(`/api/product-reviews?${params}`);
				const data = (await res.json()) as { reviews: ReviewItem[]; totalItems: number };
				if (id !== requestId.current) return;
				setItems((prev) => (skip === 0 ? data.reviews : [...prev, ...data.reviews]));
				setTotal(data.totalItems);
			} catch {
				if (id === requestId.current && skip === 0) setItems([]);
			} finally {
				if (id === requestId.current) setLoading(false);
			}
		},
		[productSlug, sort, filters],
	);

	// Reload from the first page whenever sort or filters change.
	useEffect(() => {
		load(0);
	}, [load]);

	// Optimistic helpful votes.
	const voteFetcher = useFetcher();
	function handleVote(reviewId: string, vote: "HELPFUL" | "NOT_HELPFUL") {
		setItems((prev) =>
			prev.map((r) => {
				if (r.id !== reviewId) return r;
				const toggling = r.myVote === vote;
				const hDelta = vote === "HELPFUL" ? (toggling ? -1 : 1) : r.myVote === "HELPFUL" ? -1 : 0;
				const nhDelta = vote === "NOT_HELPFUL" ? (toggling ? -1 : 1) : r.myVote === "NOT_HELPFUL" ? -1 : 0;
				return { ...r, myVote: toggling ? null : vote, helpfulCount: r.helpfulCount + hDelta, notHelpfulCount: r.notHelpfulCount + nhDelta };
			}),
		);
		voteFetcher.submit({ _intent: "vote", reviewId, vote }, { method: "POST", action: "/api/reviews", encType: "application/json" });
	}

	const maxCount = Math.max(...summary.distribution.map((d) => d.count), 1);
	const sortOptions: { value: ReviewSortOrder; label: string }[] = [
		{ value: "MOST_RELEVANT", label: t.sortMostRelevant },
		{ value: "NEWEST", label: t.sortNewest },
		{ value: "HIGHEST_RATED", label: t.sortHighestRated },
		{ value: "LOWEST_RATED", label: t.sortLowestRated },
		{ value: "MOST_HELPFUL", label: t.sortMostHelpful },
	];
	const hasFilters = !!(filters.rating || filters.lang || filters.verified || filters.images);
	const pill = (active: boolean) => `flex items-center gap-2 text-sm px-2 py-1.5 rounded-lg transition-colors w-full text-start ${active ? "bg-primary/10 text-primary font-medium" : "hover:bg-gray-50 text-gray-600"}`;

	return (
		<div className="fixed inset-0 z-50 overflow-y-auto">
			<div className="fixed inset-0 bg-black/50" onClick={onClose} />
			<div className="flex min-h-full items-start sm:items-center justify-center p-0 sm:p-4">
				<div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="all-reviews-title" tabIndex={-1} className="relative bg-gray-50 sm:rounded-2xl shadow-2xl w-full max-w-5xl z-10 flex flex-col max-h-screen sm:max-h-[90vh]">
					{/* Header */}
					<div className="flex items-center justify-between gap-4 px-5 py-4 bg-white border-b border-gray-200 sm:rounded-t-2xl shrink-0">
						<div className="min-w-0">
							<h2 id="all-reviews-title" className="text-lg font-bold text-gray-900">
								{t.customerReviews}
							</h2>
							<p className="text-xs text-gray-500 truncate">{productName}</p>
						</div>
						<div className="flex items-center gap-3 shrink-0">
							<button onClick={onWrite} className="bg-black hover:bg-gray-800 text-white text-sm font-semibold px-4 py-2 rounded-full transition-colors">
								{t.writeAReview}
							</button>
							<button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors" aria-label={t.close}>
								<X size={22} />
							</button>
						</div>
					</div>

					<div className="overflow-y-auto p-5">
						<div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
							{/* Sidebar: score, star filter, language, quick filters */}
							<aside className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-5 lg:sticky lg:top-0">
								<div className="flex flex-col items-center py-1">
									<span className="text-4xl font-black text-gray-900">{summary.averageRating.toFixed(1)}</span>
									<Stars value={summary.averageRating} size={16} />
									<span className="text-xs text-gray-500 mt-1">
										{summary.totalReviews.toLocaleString()} {t.reviews}
									</span>
								</div>
								<div className="space-y-1.5">
									{[5, 4, 3, 2, 1].map((star) => {
										const count = summary.distribution.find((d) => d.rating === star)?.count ?? 0;
										const pct = Math.round((count / maxCount) * 100);
										const active = filters.rating === star;
										return (
											<button key={star} onClick={() => setFilters((f) => ({ ...f, rating: active ? null : star }))} className={`flex items-center gap-2 w-full group rounded-lg px-1 py-0.5 transition-colors ${active ? "bg-amber-50" : "hover:bg-gray-50"}`}>
												<span className="text-xs text-gray-500 w-4 text-end shrink-0">{star}</span>
												<Star size={10} className="text-amber-400 shrink-0" fill="currentColor" />
												<span className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
													<span className={`block h-full rounded-full ${active ? "bg-amber-500" : "bg-amber-400 group-hover:bg-amber-500"}`} style={{ width: `${pct}%` }} />
												</span>
												<span className="text-xs text-gray-400 w-10 shrink-0 text-end">{count.toLocaleString()}</span>
											</button>
										);
									})}
								</div>
								{summary.languageSummary.length > 1 && (
									<div>
										<p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{t.language}</p>
										<div className="space-y-1">
											<button onClick={() => setFilters((f) => ({ ...f, lang: null }))} className={pill(!filters.lang)}>
												<span className="flex-1">{t.allLanguages}</span>
												<span className="text-gray-400">{summary.totalReviews.toLocaleString()}</span>
											</button>
											{summary.languageSummary.map((l) => (
												<button key={l.languageCode} onClick={() => setFilters((f) => ({ ...f, lang: f.lang === l.languageCode ? null : l.languageCode }))} className={pill(filters.lang === l.languageCode)}>
													<span className="flex-1 capitalize">{l.languageCode === "en" ? t.english : l.languageCode === "ar" ? t.arabic : l.languageCode}</span>
													<span className="text-gray-400">{l.count.toLocaleString()}</span>
												</button>
											))}
										</div>
									</div>
								)}
								<div>
									<p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{t.filter}</p>
									<div className="space-y-1">
										<button onClick={() => setFilters((f) => ({ ...f, verified: !f.verified }))} className={pill(filters.verified)}>
											<BadgeCheck size={13} />
											{t.verifiedOnly}
										</button>
										<button onClick={() => setFilters((f) => ({ ...f, images: !f.images }))} className={pill(filters.images)}>
											<ImagePlus size={13} />
											{t.withPhotos}
										</button>
									</div>
								</div>
							</aside>

							{/* Review list */}
							<div className="space-y-3">
								<div className="flex items-center gap-3 flex-wrap">
									<span className="text-sm text-gray-500">
										{total.toLocaleString()} {t.reviews}
									</span>
									{hasFilters && (
										<button onClick={() => setFilters(NO_REVIEW_FILTERS)} className="text-xs text-primary hover:underline">
											{t.clearAllFilters}
										</button>
									)}
									<label className="ms-auto flex items-center gap-2 text-sm text-gray-500">
										<span className="hidden sm:inline">{t.sort}</span>
										<select value={sort} onChange={(e) => setSort(e.target.value as ReviewSortOrder)} className="border border-gray-200 rounded-lg text-sm px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer">
											{sortOptions.map((o) => (
												<option key={o.value} value={o.value}>
													{o.label}
												</option>
											))}
										</select>
									</label>
								</div>

								{items.length === 0 && loading ? (
									<p className="text-sm text-gray-400 py-8 text-center">{t.loading}</p>
								) : items.length === 0 ? (
									<div className="text-center py-12 bg-white rounded-2xl border border-gray-100">
										<Star size={36} className="text-gray-200 mx-auto mb-3" fill="currentColor" />
										<p className="text-gray-500 font-medium text-sm">{t.noReviewsMatch}</p>
										{hasFilters && (
											<button onClick={() => setFilters(NO_REVIEW_FILTERS)} className="text-sm text-primary hover:underline mt-2">
												{t.clearAllFilters}
											</button>
										)}
									</div>
								) : (
									<>
										{items.map((r) => (
											<ModalReviewCard key={r.id} review={r} productName={productName} onVote={isLoggedIn ? handleVote : undefined} />
										))}
										{items.length < total && (
											<button onClick={() => load(items.length)} disabled={loading} className="w-full border border-gray-300 bg-white hover:border-primary hover:text-primary text-gray-700 font-semibold text-sm py-3 rounded-full transition-colors disabled:opacity-60">
												{loading ? t.loading : t.loadMore}
											</button>
										)}
									</>
								)}
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
