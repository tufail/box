import { graphqlRequest, type VendureEnv } from "workers/graphqlClient";
import { GET_PRODUCT_VARIANT_ASSETS, type ProductVariantAssetsData, type ProductVariantAssetsVariables } from "~/graphql/product";
import type { ActiveBundleOffer } from "~/graphql/bundle";

/**
 * Loader-only. The bundle API gives no price for a bundle's trigger product, so
 * a PERCENTAGE bundle can't be shown as a QAR saving from its own data. This
 * fills triggerProduct.priceWithTax in one batched products-by-id request,
 * using the same representative variant the card links to (variantSlug), else
 * the product's first variant. On any failure the bundles come back unchanged
 * and the cards fall back to the percentage label.
 */
export async function withTriggerPrices(
	env: VendureEnv,
	bundles: ActiveBundleOffer[],
	request: Request,
): Promise<ActiveBundleOffer[]> {
	const ids = [...new Set(bundles.map((b) => b.triggerProduct?.id).filter((id): id is string => !!id))];
	if (!ids.length) return bundles;

	try {
		const { data } = await graphqlRequest<ProductVariantAssetsData, ProductVariantAssetsVariables>(env, GET_PRODUCT_VARIANT_ASSETS, { ids }, { request });
		const byId = new Map(data.products.items.map((p) => [p.id, p.variants]));
		return bundles.map((b) => {
			const trigger = b.triggerProduct;
			const variants = trigger ? byId.get(trigger.id) : undefined;
			if (!trigger || !variants?.length) return b;
			const variant = variants.find((v) => trigger.variantSlug && v.customFields?.slug === trigger.variantSlug) ?? variants[0];
			return { ...b, triggerProduct: { ...trigger, priceWithTax: variant.priceWithTax } };
		});
	} catch {
		return bundles;
	}
}
