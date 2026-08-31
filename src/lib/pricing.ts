// Server-side pricing engine (spec §18, §34, §35).
// The frontend never computes or sends a final price — it sends the inputs
// (product, printing method, sides, quantity, customer type) and this module
// returns the authoritative breakdown. Pure functions here are given
// already-fetched DB rows so they stay unit-testable without a database.

import type { CustomerType, DesignSideKey } from "./constants";

export type PricingProduct = {
  basePrice: number;
  customerPrices: { customerType: string; price: number }[];
};

export type PricingPrintingMethod = {
  id: string;
  name: string;
  minQuantity: number;
  pricingRules: { side: string; price: number }[];
  allowedProductIds: string[];
};

export type PricingQuantityTier = {
  printingMethodId: string | null;
  minQty: number;
  maxQty: number | null;
  discountType: "FIXED_PRICE" | "PERCENTAGE" | string;
  discountValue: number;
};

export type PricingInput = {
  productId: string;
  quantity: number;
  customerType: CustomerType;
  printingMethod: PricingPrintingMethod | null;
  printingSides: DesignSideKey[];
};

export type PricingResult = {
  productUnitPrice: number;
  printUnitPrice: number;
  sideBreakdown: { side: DesignSideKey; price: number }[];
  unitPriceBeforeDiscount: number;
  matchedTier: PricingQuantityTier | null;
  discountAmountPerUnit: number;
  unitPrice: number;
  quantity: number;
  subtotal: number;
};

export class PricingError extends Error {}

function roundToWhole(amount: number): number {
  return Math.max(0, Math.round(amount));
}

export function resolveProductUnitPrice(
  product: PricingProduct,
  customerType: CustomerType
): number {
  if (customerType === "RETAIL") return product.basePrice;
  const override = product.customerPrices.find((p) => p.customerType === customerType);
  return override ? override.price : product.basePrice;
}

export function findQuantityTier(
  tiers: PricingQuantityTier[],
  quantity: number,
  printingMethodId: string | null
): PricingQuantityTier | null {
  const inRange = (t: PricingQuantityTier) =>
    quantity >= t.minQty && (t.maxQty === null || quantity <= t.maxQty);

  const scoped = printingMethodId
    ? tiers.find((t) => t.printingMethodId === printingMethodId && inRange(t))
    : undefined;
  if (scoped) return scoped;

  return tiers.find((t) => t.printingMethodId === null && inRange(t)) ?? null;
}

export function calculatePrice(
  input: PricingInput,
  product: PricingProduct,
  quantityTiers: PricingQuantityTier[]
): PricingResult {
  const { quantity, customerType, printingMethod, printingSides, productId } = input;

  if (quantity < 1) throw new PricingError("Quantity must be at least 1.");

  const productUnitPrice = resolveProductUnitPrice(product, customerType);

  let printUnitPrice = 0;
  const sideBreakdown: { side: DesignSideKey; price: number }[] = [];

  if (printingMethod) {
    if (!printingMethod.allowedProductIds.includes(productId)) {
      throw new PricingError(
        `${printingMethod.name} is not available for this product.`
      );
    }
    if (quantity < printingMethod.minQuantity) {
      throw new PricingError(
        `${printingMethod.name} requires a minimum quantity of ${printingMethod.minQuantity}.`
      );
    }
    if (printingSides.length === 0) {
      throw new PricingError("Select at least one printing position.");
    }
    for (const side of printingSides) {
      const rule = printingMethod.pricingRules.find((r) => r.side === side);
      if (!rule) {
        throw new PricingError(`${printingMethod.name} is not configured for ${side}.`);
      }
      sideBreakdown.push({ side, price: rule.price });
      printUnitPrice += rule.price;
    }
  }

  const unitPriceBeforeDiscount = productUnitPrice + printUnitPrice;
  const matchedTier = findQuantityTier(quantityTiers, quantity, printingMethod?.id ?? null);

  let unitPrice = unitPriceBeforeDiscount;
  let discountAmountPerUnit = 0;

  if (matchedTier) {
    if (matchedTier.discountType === "PERCENTAGE") {
      discountAmountPerUnit = roundToWhole(
        (unitPriceBeforeDiscount * matchedTier.discountValue) / 100
      );
      unitPrice = unitPriceBeforeDiscount - discountAmountPerUnit;
    } else if (matchedTier.discountType === "FIXED_PRICE") {
      unitPrice = matchedTier.discountValue;
      discountAmountPerUnit = Math.max(0, unitPriceBeforeDiscount - unitPrice);
    }
  }

  unitPrice = roundToWhole(unitPrice);

  return {
    productUnitPrice,
    printUnitPrice,
    sideBreakdown,
    unitPriceBeforeDiscount: roundToWhole(unitPriceBeforeDiscount),
    matchedTier,
    discountAmountPerUnit,
    unitPrice,
    quantity,
    subtotal: unitPrice * quantity,
  };
}
