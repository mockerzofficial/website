import Link from "next/link";
import { Container } from "@/components/ui/container";
import { CartIndicator } from "./cart-indicator";

const NAV_LINKS = [
  { href: "/produk", label: "Shop" },
  { href: "/design", label: "Design" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-paper/90 backdrop-blur">
      <Container className="flex h-16 items-center justify-between gap-6">
        <Link href="/" className="font-display text-xl font-bold tracking-tight text-ink">
          MOCKERZ
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-ink-soft transition-colors hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/design"
            className="hidden rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent/90 sm:inline-flex"
          >
            Start Designing
          </Link>
          <CartIndicator />
        </div>
      </Container>
    </header>
  );
}
