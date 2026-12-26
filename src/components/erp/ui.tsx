import Link from "next/link";
import { type ComponentProps, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { cn } from "@/lib/cn";

export const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
export const num = (n: number, digits = 1) => n.toLocaleString("id-ID", { maximumFractionDigits: digits });

export function PageHead({ title, children, note }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
        {note && <p className="mt-1 max-w-2xl text-sm text-ink-soft">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Section({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn("min-w-0 p-4 sm:p-5", className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-sm font-medium", className)}>
      {label}
      {children}
      {hint && <span className="text-xs font-normal text-ink-soft">{hint}</span>}
    </label>
  );
}

export function TextField({ label, hint, className, ...props }: { label: string; hint?: string } & ComponentProps<"input">) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Input {...props} />
    </Field>
  );
}

type Option = string | { value: string; label: string };
export function SelectField({
  label,
  options,
  placeholder,
  hint,
  className,
  ...props
}: { label: string; options: readonly Option[]; placeholder?: string; hint?: string } & ComponentProps<"select">) {
  return (
    <Field label={label} hint={hint} className={className}>
      <Select {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const { value, label: text } = typeof o === "string" ? { value: o, label: o } : o;
          return (
            <option key={value} value={value}>
              {text}
            </option>
          );
        })}
      </Select>
    </Field>
  );
}

export function Check({ children, ...props }: ComponentProps<"input">) {
  return (
    <label className="flex items-start gap-2.5 text-sm">
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-ink" {...props} />
      <span>{children}</span>
    </label>
  );
}

export const Grid = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn("grid gap-3 sm:grid-cols-2", className)}>{children}</div>
);

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm [&_td]:border-t [&_td]:border-border [&_td]:py-2.5 [&_td]:pr-4 [&_td]:align-top [&_th]:pb-2 [&_th]:pr-4">
        <thead className="text-xs text-ink-soft">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">{children}</tbody>
      </table>
    </div>
  );
}

export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="min-w-0 break-words">{value || "-"}</dd>
        </div>
      ))}
    </dl>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-ink-soft">{children}</p>;

export const Tag = (props: ComponentProps<typeof Badge>) => (
  <Badge {...props} className={cn("whitespace-nowrap normal-case tracking-normal", props.className)} />
);

export const TextLink = ({ className, ...props }: ComponentProps<typeof Link>) => (
  <Link className={cn("font-medium underline decoration-border-strong underline-offset-4 hover:decoration-ink", className)} {...props} />
);

export function More({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="border-t border-border pt-3 text-sm [td_&]:border-0 [td_&]:pt-0">
      <summary className="cursor-pointer font-medium text-ink-soft hover:text-ink">{title}</summary>
      <div className="pt-3">{children}</div>
    </details>
  );
}
