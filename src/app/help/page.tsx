import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { WHATSAPP_HELP_URL } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Help Center",
  description: "Answers to common questions about designing, pricing and ordering on MOCKERZ.",
};

const FAQS = [
  {
    q: "How do I design my own apparel?",
    a: "Pick a product from the catalog, then click \"Design This Product\" (or go to /design and choose a product). You can upload your own image, add text, and position it on the front, back, or sleeves.",
  },
  {
    q: "How is the price calculated?",
    a: "Price = base garment price + printing cost per position you use, minus any quantity discount for your order size. The total updates live as you design and change quantity — never estimated, always calculated by the server.",
  },
  {
    q: "What printing methods are available?",
    a: "DTF, screen printing, embroidery and sublimation — availability and minimum quantity depend on the product and are shown when you pick a method in the designer.",
  },
  {
    q: "What image formats can I upload?",
    a: "PNG, JPG and SVG, up to 15MB. If an image looks like it will print blurry at its current size, the designer will warn you before you order.",
  },
  {
    q: "Can I order for my school, company, or community?",
    a: "Yes — bulk and corporate orders get volume-based pricing. Reach out via WhatsApp for a dedicated quote.",
  },
];

export default function HelpPage() {
  return (
    <Container className="flex flex-col gap-8 py-12 sm:py-16">
      <SectionHeading eyebrow="Help Center" title="Frequently asked questions" />
      <div className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-paper-raised">
        {FAQS.map((item) => (
          <div key={item.q} className="flex flex-col gap-2 p-6">
            <h2 className="font-display text-base font-semibold text-ink">{item.q}</h2>
            <p className="text-sm text-ink-soft">{item.a}</p>
          </div>
        ))}
      </div>
      <p className="text-sm text-ink-muted">
        Still stuck?{" "}
        <a href={WHATSAPP_HELP_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-4">
          Chat with Mockerz on WhatsApp
        </a>
        .
      </p>
    </Container>
  );
}
