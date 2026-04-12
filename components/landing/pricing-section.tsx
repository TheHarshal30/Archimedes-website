"use client";

import Link from "next/link";
import { ArrowRight, Check, IndianRupee, MessageSquareText } from "lucide-react";

export function PricingSection() {
  return (
    <section id="pricing" className="relative py-32 lg:py-40 border-t border-foreground/10">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        {/* Header */}
        <div className="max-w-3xl mb-20">
          <span className="font-mono text-xs tracking-widest text-muted-foreground uppercase block mb-6">
            Pricing
          </span>
          <h2 className="font-display text-5xl md:text-6xl lg:text-7xl tracking-tight text-foreground mb-6">
            Simple, transparent
            <br />
            <span className="text-stroke">pricing</span>
          </h2>
          <p className="text-lg text-muted-foreground max-w-xl">
            One plan, one clear price. Archimedes launches as a paid research workflow from day one.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="relative overflow-hidden border border-foreground/10 bg-background p-8 lg:p-12">
            <span className="absolute right-8 top-8 px-3 py-1 bg-foreground text-primary-foreground text-xs font-mono uppercase tracking-widest">
              Launch plan
            </span>

            <div className="mb-8">
              <span className="font-mono text-xs text-muted-foreground">01</span>
              <h3 className="font-display text-3xl lg:text-4xl text-foreground mt-2">Archimedes Access</h3>
              <p className="text-sm text-muted-foreground mt-2 max-w-lg">
                A single monthly subscription for researchers who want the full literature analysis workflow.
              </p>
            </div>

            <div className="mb-8 pb-8 border-b border-foreground/10">
              <div className="flex items-end gap-3">
                <span className="font-display text-5xl lg:text-6xl text-foreground inline-flex items-center gap-1">
                  <IndianRupee className="w-9 h-9 lg:w-11 lg:h-11" />
                  100
                </span>
                <span className="text-muted-foreground pb-2">/month</span>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">No free tier. The entire product stays behind this gateway until launch is rolled out.</p>
            </div>

            <ul className="space-y-4 mb-10">
              {[
                "Query-aware multi-paper analysis",
                "Structured evidence extraction and synthesis",
                "Locked launch access with Razorpay checkout preview",
                "Email-based rollout follow-up",
              ].map((feature) => (
                <li key={feature} className="flex items-start gap-3">
                  <Check className="w-4 h-4 text-foreground mt-0.5 shrink-0" />
                  <span className="text-sm text-muted-foreground">{feature}</span>
                </li>
              ))}
            </ul>

            <Link
              href="/checkout?intent=subscribe&source=pricing"
              className="w-full sm:w-auto px-6 py-4 inline-flex items-center justify-center gap-2 text-sm font-medium transition-all group bg-foreground text-primary-foreground hover:bg-foreground/90"
            >
              Continue to Razorpay
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          <div className="border border-foreground/10 bg-background p-8 lg:p-12">
            <span className="font-mono text-xs text-muted-foreground">02</span>
            <h3 className="font-display text-3xl text-foreground mt-2">Not ready to pay?</h3>
            <p className="text-sm text-muted-foreground mt-3 leading-relaxed">
              Tell us what is stopping you and leave your email. We will use the feedback to shape pricing, positioning, and rollout.
            </p>

            <div className="mt-8 space-y-4 text-sm text-muted-foreground">
              <p>Share whether the blocker is budget, trust, missing features, or timing.</p>
              <p>We will follow up personally once we are ready to open the gates.</p>
            </div>

            <Link
              href="/checkout?intent=feedback&source=pricing"
              className="mt-10 inline-flex w-full items-center justify-center gap-2 border border-foreground/20 px-6 py-4 text-sm font-medium text-foreground transition-colors hover:border-foreground hover:bg-foreground/5"
            >
              <MessageSquareText className="w-4 h-4" />
              Share feedback instead
            </Link>
          </div>
        </div>

        <p className="mt-12 text-center text-sm text-muted-foreground">
          Every path now leads through the same launch gateway, whether the visitor wants to subscribe or explain why they are not ready yet.
        </p>
      </div>
    </section>
  );
}
