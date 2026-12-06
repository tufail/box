import type { Route } from "./+types/api.product-reviews";
import { graphqlRequest } from "workers/graphqlClient";
import { PRODUCT_REVIEWS_QUERY, type ProductReviewsData, type ReviewSortOrder } from "~/graphql/product";

// Reviews for the product page's review section and its "all reviews" popup.
// Query params: slug (product slug -- reviews are a product-level pool), sort, take (max 20),
// skip, rating (1-5), lang, verified=true, images=true.
export async function loader({ request, context }: Route.LoaderArgs) {
	const url = new URL(request.url);
	const q = url.searchParams;
	const slug = q.get("slug") ?? "";
	const sort = (q.get("sort") ?? "MOST_RELEVANT") as ReviewSortOrder;
	const take = Math.min(Math.max(Number(q.get("take") ?? "5") || 5, 1), 20);
	const skip = Math.max(Number(q.get("skip") ?? "0") || 0, 0);
	const rating = Number(q.get("rating"));
	const ratingFilter = rating >= 1 && rating <= 5 ? rating : undefined;
	const languageCode = q.get("lang") || undefined;
	const verifiedOnly = q.get("verified") === "true" ? true : undefined;
	const withImagesOnly = q.get("images") === "true" ? true : undefined;

	if (!slug) return Response.json({ reviews: [], totalItems: 0 });

	const env = context.cloudflare.env;
	try {
		const { data } = await graphqlRequest<ProductReviewsData>(
			env,
			PRODUCT_REVIEWS_QUERY,
			{ slug, sort, take, skip, ratingFilter, languageCode, verifiedOnly, withImagesOnly },
			{ request },
		);
		return Response.json({
			reviews: data.productReviewsBySlug?.items ?? [],
			totalItems: data.productReviewsBySlug?.totalItems ?? 0,
		});
	} catch {
		return Response.json({ reviews: [], totalItems: 0 });
	}
}
