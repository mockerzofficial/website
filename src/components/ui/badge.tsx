import { type ComponentProps } from "react";
import { cn } from "@/lib/cn";

const TONES = {
  ink: "bg-ink text-paper",
  accent: "bg-accent text-accent-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-ink/5 text-ink-soft",
} as const;

export function Badge({
  tone = "neutral",
  className,
  ...props
}: { tone?: keyof typeof TONES } & ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-wide",
        TONES[tone],
        className
      )}
      {...props}
    />
  );
}
