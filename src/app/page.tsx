import Link from "next/link";
import Image from "next/image";
import { ArrowRight, MessageCircle, Palette, ShoppingBag, Eye, Package } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { LinkButton } from "@/components/ui/button";
import { ProductCard } from "@/components/product/product-card";
import { getCategories, getFeaturedProducts } from "@/lib/catalog";
import { WHATSAPP_HELP_URL } from "@/lib/constants";

const HOW_IT_WORKS = [
  { icon: ShoppingBag, title: "Choose Product", copy: "Pick a garment, color and size from the catalog." },
  { icon: Palette, title: "Create Your Design", copy: "Upload art, add text, position it on the canvas." },
  { icon: Eye, title: "Preview", copy: "See an instant mockup and the final price update live." },
  { icon: Package, title: "Order", copy: "Add to cart and check out — no back-and-forth needed." },
];

export default async function HomePage() {
  const [categories, featured] = await Promise.all([
    getCategories(),
    getFeaturedProducts(4),
  ]);

  return (
    <>
      {/* Hero */}
      <section className="border-b border-border bg-paper">
        <Container className="grid gap-10 py-16 sm:py-24 lg:grid-cols-2 lg:items-center lg:gap-16">
          <div className="flex flex-col gap-6">
            <span className="w-fit rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold uppercase tracking-wide text-accent">
              Custom Apparel, Made Online
            </span>
            <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight text-ink sm:text-6xl">
              Design Your Own Apparel.
            </h1>
            <p className="max-w-md text-lg text-ink-soft">
              Create your own T-shirt, hoodie, polo and more. Design online, see the preview, and
              order instantly.
            </p>
            <div className="flex flex-wrap gap-3">
              <LinkButton href="/design" variant="accent" size="lg">
                Start Designing <ArrowRight size={18} />
              </LinkButton>
              <LinkButton href="/produk" variant="outline" size="lg">
                Shop Products
              </LinkButton>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {featured.slice(0, 4).map((p) => (
              <div
                key={p.id}
                className="relative aspect-square overflow-hidden rounded-2xl border border-border bg-paper-raised"
              >
                {p.thumbnailUrl && (
                  <Image src={p.thumbnailUrl} alt={p.name} fill className="object-cover" />
                )}
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Categories */}
      <section className="py-16 sm:py-20">
        <Container className="flex flex-col gap-8">
          <SectionHeading eyebrow="Catalog" title="Shop by category" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/produk/${cat.slug}`}
                className="group flex flex-col gap-3 rounded-2xl border border-border bg-paper-raised p-5 transition-colors hover:border-ink/30"
              >
                <span className="font-display text-lg font-semibold text-ink">{cat.name}</span>
                <span className="text-xs text-ink-muted">
                  {cat._count.products > 0
                    ? `${cat._count.products} product${cat._count.products > 1 ? "s" : ""}`
                    : "Coming soon"}
                </span>
                <ArrowRight
                  size={16}
                  className="text-ink-muted transition-transform group-hover:translate-x-1 group-hover:text-ink"
                />
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* How it works */}
      <section className="bg-ink py-16 text-paper sm:py-20">
        <Container className="flex flex-col gap-10">
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              Process
            </span>
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              How it works
            </h2>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((step, i) => (
              <div key={step.title} className="flex flex-col gap-3 rounded-2xl border border-paper/10 p-6">
                <span className="font-display text-3xl font-bold text-accent">0{i + 1}</span>
                <step.icon size={22} className="text-paper/70" />
                <span className="font-display text-lg font-semibold">{step.title}</span>
                <p className="text-sm text-paper/60">{step.copy}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Featured products */}
      <section className="py-16 sm:py-20">
        <Container className="flex flex-col gap-8">
          <SectionHeading
            eyebrow="Featured"
            title="Popular starting points"
            description="Best-fit garments for custom printing and embroidery."
            action={
              <Link href="/produk" className="text-sm font-semibold text-ink underline underline-offset-4">
                View all products
              </Link>
            }
          />
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </Container>
      </section>

      {/* Custom design CTA */}
      <section className="py-16 sm:py-20">
        <Container>
          <div className="flex flex-col items-start gap-6 overflow-hidden rounded-3xl bg-accent p-10 text-accent-foreground sm:p-16">
            <span className="text-xs font-semibold uppercase tracking-wide opacity-80">
              Your Design Studio
            </span>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">
              Your Idea. Your Design. Your Apparel.
            </h2>
            <LinkButton href="/design" variant="primary" size="lg">
              Start Designing <ArrowRight size={18} />
            </LinkButton>
          </div>
        </Container>
      </section>

      {/* Bulk / corporate CTA */}
      <section className="pb-20">
        <Container>
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-border bg-paper-raised p-10 sm:flex-row sm:items-center sm:p-12">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Community · Corporate · Reseller
              </span>
              <h3 className="font-display text-2xl font-semibold text-ink">
                Ordering for a team, school or company?
              </h3>
              <p className="max-w-md text-ink-soft">
                Get volume pricing and dedicated support for bulk custom apparel orders.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                href={WHATSAPP_HELP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-paper transition-colors hover:bg-ink/90"
              >
                <MessageCircle size={16} /> Request Bulk Quote
              </a>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
