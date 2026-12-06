import type { Route } from "./+types/sitemap-product-groups-ar.xml";
import { loadProductGroupsSitemap } from "~/lib/sitemapProductGroups";

export async function loader({ context, request }: Route.LoaderArgs) {
	return loadProductGroupsSitemap(context.cloudflare.env, request, "ar");
}
