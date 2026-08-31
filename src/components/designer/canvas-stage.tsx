"use client";

import { useEffect, useRef, useState } from "react";
import { CANVAS_WIDTH, CANVAS_HEIGHT, type PrintableAreaRect } from "@/lib/design-types";

export function CanvasStage({
  canvasElRef,
  mockupUrl,
  printArea,
  zoom,
}: {
  canvasElRef: React.RefObject<HTMLCanvasElement | null>;
  mockupUrl: string | null;
  printArea: PrintableAreaRect | null;
  zoom: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [autoScale, setAutoScale] = useState(1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setAutoScale(Math.min(1, width / CANVAS_WIDTH));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = autoScale * zoom;

  return (
    <div ref={containerRef} className="flex w-full items-start justify-center">
      <div style={{ width: CANVAS_WIDTH * scale, height: CANVAS_HEIGHT * scale }}>
        <div
          style={{
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
          className="relative"
        >
          {mockupUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={mockupUrl}
              alt="Product mockup"
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              className="pointer-events-none absolute inset-0 select-none"
              draggable={false}
            />
          ) : (
            <div className="absolute inset-0 bg-paper" />
          )}

          {printArea && (
            <div
              className="pointer-events-none absolute rounded-md border-2 border-dashed border-accent/50"
              style={{
                left: printArea.x,
                top: printArea.y,
                width: printArea.width,
                height: printArea.height,
              }}
            />
          )}

          <canvas ref={canvasElRef} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} className="absolute inset-0" />
        </div>
      </div>
    </div>
  );
}
