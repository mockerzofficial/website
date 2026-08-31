import { type ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-xl border border-border bg-paper-raised px-3.5 text-sm text-ink placeholder:text-ink-muted outline-none transition-colors focus:border-ink/40",
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-11 w-full rounded-xl border border-border bg-paper-raised px-3.5 text-sm text-ink outline-none transition-colors focus:border-ink/40",
        className
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      className={cn("text-xs font-semibold uppercase tracking-wide text-ink-muted", className)}
      {...props}
    />
  );
}
