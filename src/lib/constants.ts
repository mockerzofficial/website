// Central source of truth for the string-typed "enums" used across the schema.
// SQLite has no native enum support in Prisma, so these are enforced here and
// validated with the zod schemas in src/lib/validation.ts instead of the DB.

export const USER_ROLES = ["CUSTOMER", "ADMIN", "STAFF", "PRODUCTION", "SUPER_ADMIN"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const CUSTOMER_TYPES = ["RETAIL", "COMMUNITY", "CORPORATE", "RESELLER"] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];

export const PRODUCT_STATUSES = ["ACTIVE", "ARCHIVED", "DRAFT"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const DESIGN_SIDES = ["FRONT", "BACK", "LEFT_SLEEVE", "RIGHT_SLEEVE"] as const;
export type DesignSideKey = (typeof DESIGN_SIDES)[number];

export const SIDE_LABELS: Record<DesignSideKey, string> = {
  FRONT: "Front",
  BACK: "Back",
  LEFT_SLEEVE: "Left Sleeve",
  RIGHT_SLEEVE: "Right Sleeve",
};

export const DISCOUNT_TYPES = ["FIXED_PRICE", "PERCENTAGE"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export const ORDER_STATUSES = [
  "NEW",
  "PAYMENT_PENDING",
  "PAID",
  "DESIGN_REVIEW",
  "PRODUCTION",
  "QC",
  "PACKING",
  "SHIPPED",
  "COMPLETED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED", "REFUNDED"] as const;
export const SHIPMENT_STATUSES = ["NOT_SHIPPED", "SHIPPED", "IN_TRANSIT", "DELIVERED"] as const;

export const INVENTORY_TRANSACTION_TYPES = [
  "RESTOCK",
  "RESERVE",
  "RELEASE",
  "SALE",
  "DAMAGE",
  "ADJUSTMENT",
] as const;

export const WHATSAPP_NUMBER = "6281234567890"; // placeholder — set the real Mockerz WA number via env in production
export const WHATSAPP_HELP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  "Halo Mockerz, saya butuh bantuan untuk custom apparel."
)}`;

export const CURRENCY = "IDR";

export function formatIDR(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: CURRENCY,
    maximumFractionDigits: 0,
  }).format(amount);
}
