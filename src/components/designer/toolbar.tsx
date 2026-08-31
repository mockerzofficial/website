"use client";

import { useCallback, useRef } from "react";
import { MousePointer2, Type, ImagePlus, Square, Circle, Minus, Layers, Undo2, Redo2 } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ToolId } from "@/lib/design-types";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];

export function DesignToolbar({
  activeTool,
  onToolSelect,
  onAddText,
  onUploadFile,
  onAddShape,
  onToggleLayers,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: {
  activeTool: ToolId;
  onToolSelect: (tool: ToolId) => void;
  onAddText: () => void;
  onUploadFile: (file: File) => void;
  onAddShape: (kind: "rect" | "circle" | "line") => void;
  onToggleLayers: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onUploadFile(file); // parent validates type/size and surfaces errors
  }

  const triggerUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const items: { id: ToolId; icon: typeof MousePointer2; label: string; onClick: () => void }[] = [
    { id: "select", icon: MousePointer2, label: "Select", onClick: () => onToolSelect("select") },
    { id: "text", icon: Type, label: "Text", onClick: () => { onToolSelect("text"); onAddText(); } },
    { id: "layers", icon: Layers, label: "Layers", onClick: () => { onToolSelect("layers"); onToggleLayers(); } },
  ];

  return (
    <div className="flex flex-row items-center gap-1.5 overflow-x-auto rounded-2xl border border-border bg-paper-raised p-2 sm:flex-col sm:overflow-visible">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onClick}
          title={item.label}
          className={cn(
            "flex h-11 w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl text-ink-soft transition-colors hover:bg-ink/5",
            activeTool === item.id && "bg-ink text-paper hover:bg-ink"
          )}
        >
          <item.icon size={18} />
        </button>
      ))}

      <button
        type="button"
        onClick={() => {
          onToolSelect("image");
          triggerUpload();
        }}
        title="Upload"
        className={cn(
          "flex h-11 w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl text-ink-soft transition-colors hover:bg-ink/5",
          activeTool === "image" && "bg-ink text-paper hover:bg-ink"
        )}
      >
        <ImagePlus size={18} />
      </button>

      <div className="mx-1 h-6 w-px shrink-0 bg-border sm:my-1 sm:h-px sm:w-6" />

      <ShapeMenu onAddShape={(kind) => { onToolSelect("shapes"); onAddShape(kind); }} />

      <div className="mx-1 h-6 w-px shrink-0 bg-border sm:my-1 sm:h-px sm:w-6" />

      <button
        type="button"
        onClick={onUndo}
        disabled={!canUndo}
        title="Undo"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-ink/5 disabled:opacity-30"
      >
        <Undo2 size={18} />
      </button>
      <button
        type="button"
        onClick={onRedo}
        disabled={!canRedo}
        title="Redo"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-ink/5 disabled:opacity-30"
      >
        <Redo2 size={18} />
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}

function ShapeMenu({ onAddShape }: { onAddShape: (kind: "rect" | "circle" | "line") => void }) {
  return (
    <div className="flex shrink-0 flex-row gap-1 sm:flex-col">
      <button
        type="button"
        title="Rectangle"
        onClick={() => onAddShape("rect")}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-ink/5"
      >
        <Square size={16} />
      </button>
      <button
        type="button"
        title="Circle"
        onClick={() => onAddShape("circle")}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-ink/5"
      >
        <Circle size={16} />
      </button>
      <button
        type="button"
        title="Line"
        onClick={() => onAddShape("line")}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-soft transition-colors hover:bg-ink/5"
      >
        <Minus size={16} />
      </button>
    </div>
  );
}

export { MAX_UPLOAD_BYTES, ACCEPTED_TYPES };
