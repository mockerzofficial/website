"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, X, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
import { CanvasStage } from "./canvas-stage";
import { DesignToolbar, MAX_UPLOAD_BYTES, ACCEPTED_TYPES } from "./toolbar";
import { PropertiesPanel } from "./properties-panel";
import { LayerPanel } from "./layer-panel";
import { SideTabs } from "./side-tabs";
import { OrderPanel } from "./order-panel";
import { useDesignerCanvas } from "./use-designer-canvas";
import { useCartStore } from "@/lib/cart-store";
import { fetchPriceQuote, type PriceQuote } from "@/lib/pricing-client";
import type { DesignSideKey } from "@/lib/constants";
import type { DesignerProduct, ToolId } from "@/lib/design-types";

type RightTab = "properties" | "layers" | "order";

export function Designer({ product }: { product: DesignerProduct }) {
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const dc = useDesignerCanvas();

  const [activeSide, setActiveSide] = useState<DesignSideKey>(product.sides[0]);
  const [activeTool, setActiveTool] = useState<ToolId>("select");
  const [rightTab, setRightTab] = useState<RightTab>("order");
  const [colorId, setColorId] = useState(product.colors[0]?.id ?? "");
  const [sizeId, setSizeId] = useState(product.sizes[0]?.id ?? "");
  const [quantity, setQuantity] = useState(product.printingMethods[0]?.minQuantity ?? 1);
  const [printingMethodId, setPrintingMethodId] = useState<string | null>(
    product.printingMethods[0]?.id ?? null
  );
  const [sideHasContent, setSideHasContent] = useState<Record<string, boolean>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [addedMessage, setAddedMessage] = useState<string | null>(null);

  const sideDataRef = useRef<Partial<Record<DesignSideKey, Record<string, unknown>>>>({});
  const initializedRef = useRef(false);

  // Initial side load once the canvas is ready.
  useEffect(() => {
    if (!dc.ready || initializedRef.current) return;
    initializedRef.current = true;
    dc.setPrintArea(product.printableAreas[activeSide] ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dc.ready]);

  // Live view of which sides have content: stored flags for inactive sides,
  // plus the active side's flag derived directly from the mounted canvas
  // (no effect needed — this is a pure render-time derivation).
  const liveSideHasContent = useMemo(
    () => ({ ...sideHasContent, [activeSide]: dc.layers.length > 0 }),
    [sideHasContent, activeSide, dc.layers]
  );

  const mockupUrl = useMemo(() => {
    return (
      product.mockups.find((m) => m.colorId === colorId && m.side === activeSide)?.imageUrl ?? null
    );
  }, [product.mockups, colorId, activeSide]);

  const printArea = product.printableAreas[activeSide] ?? null;

  function handleSideChange(next: DesignSideKey) {
    if (next === activeSide) return;
    const json = dc.exportSideJson();
    sideDataRef.current[activeSide] = json ?? undefined;
    setSideHasContent((prev) => ({ ...prev, [activeSide]: json !== null }));
    setActiveSide(next);
    dc.setPrintArea(product.printableAreas[next] ?? null);
    dc.loadSideJson(sideDataRef.current[next] ?? null).then(() => {
      setSideHasContent((prev) => ({ ...prev, [next]: dc.layers.length > 0 }));
    });
  }

  async function handleUploadFile(file: File) {
    setUploadError(null);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setUploadError("Unsupported file. Please upload a PNG, JPG, or SVG image.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError("File is too large — the maximum upload size is 15MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        dc.addImageFromDataUrl(reader.result).catch(() =>
          setUploadError("Unable to upload image. Please try a different file.")
        );
      }
    };
    reader.onerror = () => setUploadError("Unable to upload image. Please try a different file.");
    reader.readAsDataURL(file);
  }

  const printingSides = useMemo(
    () => product.sides.filter((s) => liveSideHasContent[s]),
    [product.sides, liveSideHasContent]
  );

  const selectedMethod = product.printingMethods.find((m) => m.id === printingMethodId) ?? null;

  // Debounced server-side price quote.
  useEffect(() => {
    const handle = setTimeout(async () => {
      setQuoteError(null);
      setQuoteLoading(true);
      const hasSides = printingSides.length > 0;
      const { data, error } = await fetchPriceQuote({
        productId: product.id,
        quantity,
        printingMethodId: hasSides ? printingMethodId : null,
        printingSides: hasSides ? printingSides : [],
      });
      setQuoteLoading(false);
      if (error) {
        setQuoteError(error);
        setQuote(null);
        return;
      }
      setQuote(data);
    }, 350);
    return () => clearTimeout(handle);
  }, [product.id, quantity, printingMethodId, printingSides]);

  const variant = product.variants.find((v) => v.colorId === colorId && v.sizeId === sizeId);
  const hasAnyDesign = printingSides.length > 0;
  const needsPrintingMethod = hasAnyDesign && !printingMethodId;
  const outOfStock = (variant?.available ?? 0) <= 0;

  function handleAddToCart() {
    if (!variant || !quote) return;
    sideDataRef.current[activeSide] = dc.exportSideJson() ?? undefined;
    setSideHasContent((prev) => ({ ...prev, [activeSide]: sideDataRef.current[activeSide] !== undefined }));

    const designSidesJson: Partial<Record<DesignSideKey, string>> = {};
    for (const side of product.sides) {
      const json = sideDataRef.current[side];
      if (json) designSidesJson[side] = JSON.stringify(json);
    }

    const preview = dc.exportPreviewDataUrl();
    const color = product.colors.find((c) => c.id === colorId);
    const size = product.sizes.find((s) => s.id === sizeId);

    addItem({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      variantId: variant.id,
      colorName: color?.name ?? "",
      colorHex: color?.hex ?? "#000000",
      sizeLabel: size?.label ?? "",
      quantity,
      printingMethodId,
      printingMethodName: selectedMethod?.name ?? null,
      printingSides,
      designId: null,
      designPreviewUrl: preview,
      designSidesJson: Object.keys(designSidesJson).length > 0 ? designSidesJson : null,
      thumbnailUrl: preview ?? mockupUrl ?? "",
      unitPrice: quote.unitPrice,
      subtotal: quote.subtotal,
    });
    setAddedMessage(`Added ${quantity} × ${product.name} to your cart.`);
  }

  return (
    <div className="flex flex-col gap-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/produk/${product.slug}`} className="text-xs font-semibold text-ink-muted hover:text-ink">
            ← Back to product
          </Link>
          <h1 className="font-display text-2xl font-bold text-ink">{product.name} Designer</h1>
        </div>
        <SideTabs sides={product.sides} active={activeSide} hasContent={liveSideHasContent} onChange={handleSideChange} />
      </div>

      {uploadError && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">
          <span className="flex items-center gap-2">
            <AlertTriangle size={15} /> {uploadError}
          </span>
          <button onClick={() => setUploadError(null)} aria-label="Dismiss">
            <X size={15} />
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[auto_1fr_320px]">
        <DesignToolbar
          activeTool={activeTool}
          onToolSelect={setActiveTool}
          onAddText={dc.addText}
          onUploadFile={handleUploadFile}
          onAddShape={dc.addShape}
          onToggleLayers={() => setRightTab("layers")}
          onUndo={dc.undo}
          onRedo={dc.redo}
          canUndo={dc.canUndo}
          canRedo={dc.canRedo}
        />

        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-paper-raised p-4">
          <div className="flex items-center justify-end gap-1.5">
            <IconBtn title="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))}>
              <ZoomOut size={15} />
            </IconBtn>
            <span className="w-12 text-center text-xs text-ink-muted">{Math.round(zoom * 100)}%</span>
            <IconBtn title="Zoom in" onClick={() => setZoom((z) => Math.min(2, z + 0.1))}>
              <ZoomIn size={15} />
            </IconBtn>
            <IconBtn title="Reset zoom" onClick={() => setZoom(1)}>
              <RotateCcw size={15} />
            </IconBtn>
          </div>
          <CanvasStage canvasElRef={dc.canvasElRef} mockupUrl={mockupUrl} printArea={printArea} zoom={zoom} />
        </div>

        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-paper-raised p-4">
          <div className="flex gap-1 rounded-full bg-ink/5 p-1">
            {(["order", "properties", "layers"] as RightTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setRightTab(tab)}
                className={`flex-1 rounded-full py-1.5 text-xs font-semibold capitalize transition-colors ${
                  rightTab === tab ? "bg-paper-raised text-ink shadow-sm" : "text-ink-muted"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {rightTab === "properties" && (
            <PropertiesPanel
              selected={dc.selected}
              onUpdate={dc.updateSelected}
              onReorder={dc.reorder}
              onDuplicate={dc.duplicateSelected}
              onDelete={dc.deleteSelected}
            />
          )}
          {rightTab === "layers" && (
            <LayerPanel
              layers={dc.layers}
              onSelect={dc.selectLayer}
              onToggleLock={dc.toggleLayerLock}
              onToggleVisible={dc.toggleLayerVisible}
              onDelete={dc.deleteLayer}
            />
          )}
          {rightTab === "order" && (
            <OrderPanel
              colors={product.colors}
              sizes={product.sizes}
              colorId={colorId}
              sizeId={sizeId}
              onColorChange={setColorId}
              onSizeChange={setSizeId}
              printingMethods={product.printingMethods}
              printingMethodId={printingMethodId}
              onPrintingMethodChange={setPrintingMethodId}
              quantity={quantity}
              onQuantityChange={setQuantity}
              quote={quote}
              quoteLoading={quoteLoading}
              quoteError={quoteError ?? (needsPrintingMethod ? "Select a printing method to price your design." : null)}
              warnings={dc.warnings}
              onAddToCart={handleAddToCart}
              addToCartDisabled={!variant || outOfStock || needsPrintingMethod}
              stockAvailable={variant?.available ?? null}
            />
          )}
        </div>
      </div>

      {addedMessage && (
        <div className="flex items-center justify-between rounded-xl bg-success-soft px-4 py-3 text-sm text-success">
          <span>{addedMessage}</span>
          <button
            onClick={() => router.push("/cart")}
            className="font-semibold underline underline-offset-4"
          >
            View cart
          </button>
        </div>
      )}
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-ink/5"
    >
      {children}
    </button>
  );
}
