import { z } from "zod";
import { CUSTOMER_TYPES, DESIGN_SIDES } from "./constants";

export const pricingRequestSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(100_000),
  customerType: z.enum(CUSTOMER_TYPES).default("RETAIL"),
  printingMethodId: z.string().min(1).nullable().default(null),
  printingSides: z.array(z.enum(DESIGN_SIDES)).default([]),
});

export type PricingRequest = z.infer<typeof pricingRequestSchema>;
