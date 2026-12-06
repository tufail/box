import type { Route } from "./+types/sitemap-product-groups-en.xml";
import { loadProductGroupsSitemap } from "~/lib/sitemapProductGroups";

export async function loader({ context, request }: Route.LoaderArgs) {
	return loadProductGroupsSitemap(context.cloudflare.env, request, "en");
}
