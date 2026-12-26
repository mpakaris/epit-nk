// A pricing product linked to a line item: { id, name, image, url }.

export const NO_PRODUCT = { id: null, name: null, image: null, url: null };

export const productFromItem = (item) => ({
  id: item?.pricing_product_id || null,
  name: item?.pricing_product_name || null,
  image: item?.pricing_product_image_url || null,
  url: item?.pricing_product_url || null,
});

export const productFields = (product) => ({
  pricing_product_id: product.id || null,
  pricing_product_name: product.name || null,
  pricing_product_image_url: product.image || null,
  pricing_product_url: product.url || null,
});

/** The link for a product picked from search. The brand is added to the name. */
export const productFromResult = (p) => ({
  id: p.id,
  name: p.brand ? `${p.name} (${p.brand})` : p.name,
  image: p.image_url || null,
  url: p.product_url || null,
});

/** The shops present in a result list: [{ slug, name }]. */
export const productSources = (products) => [...new Map(
  products.filter(p => p.pricing_sources?.slug).map(p => [p.pricing_sources.slug, p.pricing_sources.name]),
).entries()].map(([slug, name]) => ({ slug, name }));
