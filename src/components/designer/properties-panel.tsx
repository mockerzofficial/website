"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  BringToFront,
  Copy,
  Italic,
  SendToBack,
  Trash2,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { Input, Label, Select } from "@/components/ui/input";
import type { SelectedObjectSnapshot } from "./use-designer-canvas";

const FONT_OPTIONS = ["Inter", "Space Grotesk", "Arial", "Georgia", "Courier New", "Times New Roman"];

export function PropertiesPanel({
  selected,
  onUpdate,
  onReorder,
  onDuplicate,
  onDelete,
}: {
  selected: SelectedObjectSnapshot | null;
  onUpdate: (patch: Record<string, unknown>) => void;
  onReorder: (action: "front" | "back" | "forward" | "backward") => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  if (!selected) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border p-8 text-center text-sm text-ink-muted">
        Select an object on the canvas to edit its properties.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          {selected.type}
        </span>
        <div className="flex gap-1">
          <IconButton title="Duplicate" onClick={onDuplicate}>
            <Copy size={14} />
          </IconButton>
          <IconButton title="Delete" onClick={onDelete}>
            <Trash2 size={14} />
          </IconButton>
        </div>
      </div>

      {selected.type === "textbox" && (
        <div className="flex flex-col gap-3">
          <div>
            <Label>Text</Label>
            <textarea
              value={selected.text ?? ""}
              onChange={(e) => onUpdate({ text: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded-xl border border-border bg-paper-raised p-2.5 text-sm outline-none focus:border-ink/40"
            />
          </div>
          <div>
            <Label>Font</Label>
            <Select
              value={selected.fontFamily}
              onChange={(e) => onUpdate({ fontFamily: e.target.value })}
              className="mt-1"
            >
              {FONT_OPTIONS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Size</Label>
              <Input
                type="number"
                value={selected.fontSize}
                onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Color</Label>
              <input
                type="color"
                value={selected.fill}
                onChange={(e) => onUpdate({ fill: e.target.value })}
                className="mt-1 h-11 w-full rounded-xl border border-border"
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <IconButton
              title="Bold"
              active={selected.fontWeight === "bold"}
              onClick={() => onUpdate({ fontWeight: selected.fontWeight === "bold" ? "normal" : "bold" })}
            >
              <Bold size={14} />
            </IconButton>
            <IconButton
              title="Italic"
              active={selected.fontStyle === "italic"}
              onClick={() => onUpdate({ fontStyle: selected.fontStyle === "italic" ? "normal" : "italic" })}
            >
              <Italic size={14} />
            </IconButton>
            <div className="mx-1 h-6 w-px bg-border" />
            <IconButton title="Align left" active={selected.textAlign === "left"} onClick={() => onUpdate({ textAlign: "left" })}>
              <AlignLeft size={14} />
            </IconButton>
            <IconButton title="Align center" active={selected.textAlign === "center"} onClick={() => onUpdate({ textAlign: "center" })}>
              <AlignCenter size={14} />
            </IconButton>
            <IconButton title="Align right" active={selected.textAlign === "right"} onClick={() => onUpdate({ textAlign: "right" })}>
              <AlignRight size={14} />
            </IconButton>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Letter spacing</Label>
              <Input
                type="number"
                value={selected.charSpacing ?? 0}
                onChange={(e) => onUpdate({ charSpacing: Number(e.target.value) })}
                className="mt-1"
              />
            </div>
            <div>
              <Label>Line height</Label>
              <Input
                type="number"
                step="0.1"
                value={selected.lineHeight ?? 1.16}
                onChange={(e) => onUpdate({ lineHeight: Number(e.target.value) })}
                className="mt-1"
              />
            </div>
          </div>
        </div>
      )}

      {selected.type !== "textbox" && (
        <div>
          <Label>Color</Label>
          <input
            type="color"
            value={selected.fill}
            onChange={(e) => onUpdate({ fill: e.target.value })}
            className="mt-1 h-11 w-full rounded-xl border border-border"
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>X</Label>
          <Input type="number" value={selected.left} onChange={(e) => onUpdate({ left: Number(e.target.value) })} className="mt-1" />
        </div>
        <div>
          <Label>Y</Label>
          <Input type="number" value={selected.top} onChange={(e) => onUpdate({ top: Number(e.target.value) })} className="mt-1" />
        </div>
        <div>
          <Label>Width</Label>
          <Input type="number" value={selected.width} onChange={(e) => onUpdate({ width: Number(e.target.value) })} className="mt-1" />
        </div>
        <div>
          <Label>Height</Label>
          <Input type="number" value={selected.height} onChange={(e) => onUpdate({ height: Number(e.target.value) })} className="mt-1" />
        </div>
        <div>
          <Label>Rotation</Label>
          <Input type="number" value={selected.angle} onChange={(e) => onUpdate({ angle: Number(e.target.value) })} className="mt-1" />
        </div>
        <div>
          <Label>Opacity</Label>
          <Input
            type="number"
            min={0}
            max={1}
            step={0.05}
            value={selected.opacity}
            onChange={(e) => onUpdate({ opacity: Number(e.target.value) })}
            className="mt-1"
          />
        </div>
      </div>

      <div>
        <Label>Layer order</Label>
        <div className="mt-1 flex gap-1.5">
          <IconButton title="Bring to front" onClick={() => onReorder("front")}>
            <BringToFront size={14} />
          </IconButton>
          <IconButton title="Forward" onClick={() => onReorder("forward")}>
            <ChevronUp size={14} />
          </IconButton>
          <IconButton title="Backward" onClick={() => onReorder("backward")}>
            <ChevronDown size={14} />
          </IconButton>
          <IconButton title="Send to back" onClick={() => onReorder("back")}>
            <SendToBack size={14} />
          </IconButton>
        </div>
      </div>
    </div>
  );
}

function IconButton({
  children,
  onClick,
  title,
  active,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
        active ? "border-ink bg-ink text-paper" : "border-border text-ink-soft hover:border-border-strong"
      }`}
    >
      {children}
    </button>
  );
}
