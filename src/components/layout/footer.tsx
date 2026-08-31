import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Container } from "@/components/ui/container";
import { WHATSAPP_HELP_URL } from "@/lib/constants";

const COLUMNS = [
  {
    title: "Shop",
    links: [
      { href: "/produk/t-shirt", label: "T-Shirt" },
      { href: "/produk/oversize", label: "Oversize" },
      { href: "/produk/polo", label: "Polo" },
      { href: "/produk/hoodie", label: "Hoodie" },
      { href: "/produk/jacket", label: "Jacket" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About Mockerz" },
      { href: "/contact", label: "Contact" },
      { href: "/help", label: "Help Center" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="mt-24 border-t border-border bg-ink text-paper">
      <Container className="grid gap-12 py-16 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <span className="font-display text-2xl font-bold tracking-tight">MOCKERZ</span>
          <p className="max-w-sm text-sm text-paper/60">
            Design your own apparel online — choose a product, create your design, preview it
            instantly, and order without ever needing to call an admin.
          </p>
          <a
            href={WHATSAPP_HELP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-2 rounded-full border border-paper/20 px-4 py-2 text-sm font-medium transition-colors hover:border-paper/50"
          >
            <MessageCircle size={16} /> Need help? Chat with Mockerz
          </a>
        </div>

        {COLUMNS.map((col) => (
          <div key={col.title} className="flex flex-col gap-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-paper/40">
              {col.title}
            </span>
            {col.links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="text-sm text-paper/75 transition-colors hover:text-paper"
              >
                {link.label}
              </Link>
            ))}
          </div>
        ))}
      </Container>
      <Container className="flex flex-col gap-2 border-t border-paper/10 py-6 text-xs text-paper/40 sm:flex-row sm:justify-between">
        <span>© {new Date().getFullYear()} Mockerz. All rights reserved.</span>
        <span>Custom apparel, designed online, made real.</span>
      </Container>
    </footer>
  );
}
