import type { Dictionary } from "./dictionaries/en";

/**
 * Dictionary sent to the browser for buyers and guests. Seller pricing and
 * admin sections are dropped (labels only, but there is no reason to ship
 * them); the seller registration flow keeps what it needs.
 */
export function publicDictionary(d: Dictionary): Dictionary {
  const { register, status, products } = d.seller;
  return {
    ...d,
    seller: { register, status, products, form: { images: d.seller.form.images } } as unknown as Dictionary["seller"],
    admin: { disputes: d.admin.disputes } as unknown as Dictionary["admin"],
  };
}
