import Link from "next/link";
import { type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const VARIANTS = {
  primary: "bg-ink text-paper hover:bg-ink/90 border border-ink",
  accent: "bg-accent text-accent-foreground hover:bg-accent/90 border border-accent",
  outline: "bg-transparent text-ink border border-ink/25 hover:border-ink hover:bg-ink/5",
  ghost: "bg-transparent text-ink border border-transparent hover:bg-ink/5",
  subtle: "bg-paper-raised text-ink border border-border hover:border-border-strong",
} as const;

const SIZES = {
  sm: "h-9 px-3.5 text-sm gap-1.5",
  md: "h-11 px-5 text-sm gap-2",
  lg: "h-14 px-7 text-base gap-2.5",
} as const;

type BaseProps = {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  className?: string;
  children: ReactNode;
  fullWidth?: boolean;
};

const baseClass =
  "inline-flex items-center justify-center rounded-full font-medium tracking-tight transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap";

export function Button({
  variant = "primary",
  size = "md",
  className,
  fullWidth,
  ...props
}: BaseProps & ComponentProps<"button">) {
  return (
    <button
      className={cn(baseClass, VARIANTS[variant], SIZES[size], fullWidth && "w-full", className)}
      {...props}
    />
  );
}

export function LinkButton({
  variant = "primary",
  size = "md",
  className,
  fullWidth,
  href,
  ...props
}: BaseProps & ComponentProps<typeof Link>) {
  return (
    <Link
      href={href}
      className={cn(baseClass, VARIANTS[variant], SIZES[size], fullWidth && "w-full", className)}
      {...props}
    />
  );
}
