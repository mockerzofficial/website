"use client";

import type { DesignSideKey, CustomerType } from "./constants";
import type { PricingResult } from "./pricing";

export type PriceQuoteRequest = {
  productId: string;
  quantity: number;
  customerType?: CustomerType;
  printingMethodId?: string | null;
  printingSides?: DesignSideKey[];
};

export type PriceQuote = PricingResult;

export async function fetchPriceQuote(
  req: PriceQuoteRequest
): Promise<{ data: PriceQuote | null; error: string | null }> {
  try {
    const res = await fetch("/api/pricing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    });
    const json = await res.json();
    if (!res.ok) {
      return { data: null, error: json.error ?? "Unable to calculate price." };
    }
    return { data: json as PriceQuote, error: null };
  } catch {
    return { data: null, error: "Unable to reach the pricing service." };
  }
}
