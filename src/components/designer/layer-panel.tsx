"use client";

import { Eye, EyeOff, Lock, Unlock, Trash2, Type, Image as ImageIcon, Square, Circle, Minus } from "lucide-react";
import { cn } from "@/lib/cn";
import type { LayerItem } from "./use-designer-canvas";

const ICONS: Record<string, typeof Type> = {
  textbox: Type,
  image: ImageIcon,
  rect: Square,
  circle: Circle,
  line: Minus,
};

export function LayerPanel({
  layers,
  onSelect,
  onToggleLock,
  onToggleVisible,
  onDelete,
}: {
  layers: LayerItem[];
  onSelect: (id: string) => void;
  onToggleLock: (id: string) => void;
  onToggleVisible: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  if (layers.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-ink-muted">
        No layers on this side yet. Add text or an image to get started.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      {layers.map((layer) => {
        const Icon = ICONS[layer.type] ?? Square;
        return (
          <div
            key={layer.id}
            onClick={() => onSelect(layer.id)}
            className={cn(
              "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors",
              layer.active ? "border-ink bg-ink/5" : "border-border hover:border-border-strong"
            )}
          >
            <Icon size={14} className="shrink-0 text-ink-soft" />
            <span className="flex-1 truncate text-sm text-ink">{layer.label}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleVisible(layer.id);
              }}
              className="text-ink-muted hover:text-ink"
              title={layer.visible ? "Hide" : "Show"}
            >
              {layer.visible ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleLock(layer.id);
              }}
              className="text-ink-muted hover:text-ink"
              title={layer.locked ? "Unlock" : "Lock"}
            >
              {layer.locked ? <Lock size={14} /> : <Unlock size={14} />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(layer.id);
              }}
              className="text-ink-muted hover:text-danger"
              title="Delete"
            >
              <Trash2 size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
