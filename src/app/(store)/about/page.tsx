import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";

export const metadata: Metadata = {
  title: "About Mockerz",
  description: "MOCKERZ is a self-serve custom apparel platform — design, preview and order online.",
};

const VALUES = [
  {
    title: "Design it yourself",
    copy: "No back-and-forth with an admin just to see a price or a mockup. Pick a product, design it, and see exactly what you'll get and pay before you order.",
  },
  {
    title: "Built for every order size",
    copy: "From a single custom tee to a 500-piece corporate uniform run, pricing scales automatically with quantity and customer type.",
  },
  {
    title: "Real production behind it",
    copy: "Every order carries the exact design file, printing method and position through to production — no lost-in-translation briefs.",
  },
];

export default function AboutPage() {
  return (
    <Container className="flex flex-col gap-12 py-12 sm:py-16">
      <SectionHeading
        eyebrow="About"
        title="Custom apparel, made self-serve."
        description="MOCKERZ is an online platform for designing and ordering custom apparel — T-shirts, hoodies, polos, jackets and more — without needing to talk to anyone first."
      />
      <div className="grid gap-6 sm:grid-cols-3">
        {VALUES.map((v) => (
          <div key={v.title} className="flex flex-col gap-2 rounded-2xl border border-border bg-paper-raised p-6">
            <span className="font-display text-lg font-semibold text-ink">{v.title}</span>
            <p className="text-sm text-ink-soft">{v.copy}</p>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-border bg-paper-raised p-8">
        <h2 className="font-display text-xl font-semibold text-ink">Who it&apos;s for</h2>
        <p className="mt-2 max-w-2xl text-ink-soft">
          MOCKERZ serves retail customers ordering a handful of pieces, communities and schools
          organizing group orders, corporate teams needing uniforms, and resellers ordering in
          bulk — each with pricing that reflects the order type and volume.
        </p>
      </div>
    </Container>
  );
}
