import type { Metadata } from "next";
import { MessageCircle, Mail } from "lucide-react";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { Card } from "@/components/ui/card";
import { WHATSAPP_HELP_URL } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Contact Mockerz",
  description: "Reach the Mockerz team for bulk quotes, order support, or general questions.",
};

export default function ContactPage() {
  return (
    <Container className="flex flex-col gap-10 py-12 sm:py-16">
      <SectionHeading
        eyebrow="Contact"
        title="Need a hand?"
        description="Most of the buying process — browsing, designing, pricing and ordering — works without contacting us. For bulk quotes, production questions or anything else, reach out directly."
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Card className="flex flex-col gap-3 p-6">
          <MessageCircle size={22} className="text-accent" />
          <h2 className="font-display text-lg font-semibold text-ink">WhatsApp</h2>
          <p className="text-sm text-ink-soft">
            Fastest way to reach us — for bulk/corporate quotes, order status, or design questions.
          </p>
          <a
            href={WHATSAPP_HELP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-auto inline-flex w-fit items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent/90"
          >
            Chat on WhatsApp
          </a>
        </Card>
        <Card className="flex flex-col gap-3 p-6">
          <Mail size={22} className="text-accent" />
          <h2 className="font-display text-lg font-semibold text-ink">Email</h2>
          <p className="text-sm text-ink-soft">
            For detailed briefs, corporate procurement, or anything better suited to written detail.
          </p>
          <a
            href="mailto:hello@mockerz.example"
            className="mt-auto inline-flex w-fit items-center gap-2 rounded-full border border-ink px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-ink/5"
          >
            hello@mockerz.example
          </a>
        </Card>
      </div>
    </Container>
  );
}
