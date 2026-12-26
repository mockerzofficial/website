"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function Nav({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Menu ERP" className="flex gap-1 overflow-x-auto lg:flex-col">
      {links.map(({ href, label }) => {
        const active = href === "/erp" ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn("rounded-lg px-3 py-2 text-sm whitespace-nowrap", active ? "bg-ink font-medium text-paper" : "text-ink-soft hover:bg-ink/5 hover:text-ink")}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
