"use client";

import { AlertTriangle, Loader2, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, Label } from "@/components/ui/input";
import { QuantitySelector } from "@/components/product/quantity-selector";
import { formatIDR } from "@/lib/constants";
import type { DesignerColor, DesignerPrintingMethod, DesignerSize } from "@/lib/design-types";
import type { PriceQuote } from "@/lib/pricing-client";
import type { DesignWarning } from "@/lib/design-types";

export function OrderPanel({
  colors,
  sizes,
  colorId,
  sizeId,
  onColorChange,
  onSizeChange,
  printingMethods,
  printingMethodId,
  onPrintingMethodChange,
  quantity,
  onQuantityChange,
  quote,
  quoteLoading,
  quoteError,
  warnings,
  onAddToCart,
  addToCartDisabled,
  stockAvailable,
}: {
  colors: DesignerColor[];
  sizes: DesignerSize[];
  colorId: string;
  sizeId: string;
  onColorChange: (id: string) => void;
  onSizeChange: (id: string) => void;
  printingMethods: DesignerPrintingMethod[];
  printingMethodId: string | null;
  onPrintingMethodChange: (id: string | null) => void;
  quantity: number;
  onQuantityChange: (n: number) => void;
  quote: PriceQuote | null;
  quoteLoading: boolean;
  quoteError: string | null;
  warnings: DesignWarning[];
  onAddToCart: () => void;
  addToCartDisabled: boolean;
  stockAvailable: number | null;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Label>Color</Label>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {colors.map((c) => (
            <button
              key={c.id}
              onClick={() => onColorChange(c.id)}
              className={`h-8 w-8 rounded-full border-2 transition-transform ${
                colorId === c.id ? "border-ink scale-110" : "border-transparent"
              }`}
              style={{ backgroundColor: c.hex, boxShadow: "0 0 0 1px rgba(19,19,19,0.12)" }}
              title={c.name}
              aria-label={c.name}
            />
          ))}
        </div>
      </div>

      <div>
        <Label>Size</Label>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {sizes.map((s) => (
            <button
              key={s.id}
              onClick={() => onSizeChange(s.id)}
              className={`h-9 min-w-9 rounded-lg border px-2.5 text-sm font-semibold transition-colors ${
                sizeId === s.id
                  ? "border-ink bg-ink text-paper"
                  : "border-border text-ink-soft hover:border-border-strong"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        {stockAvailable !== null && (
          <p className="mt-1.5 text-xs text-ink-muted">
            {stockAvailable > 0 ? `${stockAvailable} in stock` : "Out of stock for this color/size"}
          </p>
        )}
      </div>

      <div>
        <Label>Printing Method</Label>
        <Select
          value={printingMethodId ?? ""}
          onChange={(e) => onPrintingMethodChange(e.target.value || null)}
          className="mt-1.5"
        >
          <option value="">Select a printing method...</option>
          {printingMethods.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} (min. {m.minQuantity} pcs)
            </option>
          ))}
        </Select>
      </div>

      <div className="flex items-center justify-between">
        <Label>Quantity</Label>
        <QuantitySelector value={quantity} onChange={onQuantityChange} />
      </div>

      {warnings.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-xl bg-warning-soft p-3">
          {warnings.map((w, i) => (
            <p key={i} className="flex items-start gap-1.5 text-xs text-warning">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {w.message}
            </p>
          ))}
        </div>
      )}

      {quoteError && <p className="text-sm text-danger">{quoteError}</p>}

      <div className="flex flex-col gap-2 rounded-2xl border border-border bg-paper p-4">
        {quoteLoading ? (
          <span className="flex items-center gap-2 text-sm text-ink-muted">
            <Loader2 size={14} className="animate-spin" /> Calculating price...
          </span>
        ) : quote ? (
          <>
            <Row label="Base product" value={formatIDR(quote.productUnitPrice)} />
            {quote.printUnitPrice > 0 && <Row label="Printing" value={formatIDR(quote.printUnitPrice)} />}
            {quote.discountAmountPerUnit > 0 && (
              <Row label="Quantity discount" value={`-${formatIDR(quote.discountAmountPerUnit)}`} accent />
            )}
            <Row label="Unit price" value={formatIDR(quote.unitPrice)} strong />
            <Row label={`Subtotal × ${quote.quantity}`} value={formatIDR(quote.subtotal)} strong />
          </>
        ) : (
          <span className="text-sm text-ink-muted">Set a printing method and quantity to see pricing.</span>
        )}
      </div>

      <Button
        variant="accent"
        size="lg"
        fullWidth
        onClick={onAddToCart}
        disabled={addToCartDisabled || quoteLoading || !quote}
      >
        <ShoppingBag size={18} /> Add to Cart
      </Button>
    </div>
  );
}

function Row({
  label,
  value,
  strong,
  accent,
}: {
  label: string;
  value: string;
  strong?: boolean;
  accent?: boolean;
}) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className={strong ? "font-semibold text-ink" : accent ? "text-success" : "text-ink"}>
        {value}
      </span>
    </div>
  );
}
