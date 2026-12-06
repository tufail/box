import type { Route } from "./+types/products.$slug.reviews";
import { redirect } from "react-router";
import { getLocaleFromPathname, localizePath } from "~/lib/i18n";

// The standalone reviews page is gone: reviews are now read ("all reviews" popup) and
// written ("Write a Review" popup) on the product page itself -- see
// app/components/ProductReviewModals.tsx. Old /products/:slug/reviews links (emails,
// bookmarks, previously crawled URLs -- the page was noindex) get a permanent redirect to
// that product page; the product page resolves variant slugs, bare product slugs and renamed
// (legacy) slugs on its own. A "#write" fragment on the old link is kept by the browser
// across the redirect and reopens the write popup there.
export async function loader({ params, request }: Route.LoaderArgs) {
	const locale = getLocaleFromPathname(new URL(request.url).pathname);
	throw redirect(localizePath(`/products/${params.slug}`, locale), 301);
}
