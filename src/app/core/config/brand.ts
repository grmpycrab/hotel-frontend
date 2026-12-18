/**
 * The product's names, in one place. Every screen that shows the product
 * name, tagline or company reads them from here ("Innora" is a working
 * name). The API has its own copy in Config\Hotel ($productName, ...).
 */
export const BRAND = {
  product: 'Innora',
  tagline: 'The system behind every stay.',
  company: 'SoftTech Solutions and Services Co.',
} as const;

/** Browser tab title for a page: "Bookings · Innora". */
export function pageTitle(page: string | null | undefined): string {
  return page ? `${page} · ${BRAND.product}` : BRAND.product;
}
