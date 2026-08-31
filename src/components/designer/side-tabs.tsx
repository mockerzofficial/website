"use client";

import { cn } from "@/lib/cn";
import { SIDE_LABELS, type DesignSideKey } from "@/lib/constants";

export function SideTabs({
  sides,
  active,
  hasContent,
  onChange,
}: {
  sides: DesignSideKey[];
  active: DesignSideKey;
  hasContent: Record<string, boolean>;
  onChange: (side: DesignSideKey) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {sides.map((side) => (
        <button
          key={side}
          type="button"
          onClick={() => onChange(side)}
          className={cn(
            "relative flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
            active === side
              ? "border-ink bg-ink text-paper"
              : "border-border text-ink-soft hover:border-border-strong"
          )}
        >
          {SIDE_LABELS[side]}
          {hasContent[side] && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
        </button>
      ))}
    </div>
  );
}
