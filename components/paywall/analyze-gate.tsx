"use client";

import Link from "next/link";
import { ArrowRight, IndianRupee, KeyRound, LockKeyhole, MessageSquareText } from "lucide-react";

export function AnalyzeGate() {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center rounded-3xl bg-[#050506]/82 p-5 backdrop-blur-md">
      <div className="w-full max-w-2xl overflow-hidden rounded-[2rem] border border-amber-500/20 bg-[linear-gradient(135deg,rgba(20,20,24,0.98),rgba(9,9,11,0.94))] shadow-[0_30px_80px_rgba(0,0,0,0.45)]">
        <div className="border-b border-zinc-800/80 px-6 py-5 md:px-8">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-amber-500/10 px-3 py-1 text-xs font-mono uppercase tracking-[0.18em] text-amber-200">
            <LockKeyhole className="h-3.5 w-3.5" />
            Locked Preview
          </div>
          <h2 className="text-3xl font-semibold tracking-tight text-zinc-50 md:text-4xl">
            Archimedes is launching with one simple plan.
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-7 text-zinc-300 md:text-[15px]">
            The full research workflow is currently gated while we prepare rollout. Choose the monthly plan to enter the Razorpay checkout preview, or tell us what is stopping you from paying.
          </p>
        </div>

        <div className="grid gap-4 p-6 md:grid-cols-3 md:p-8">
          <div className="rounded-[1.6rem] border border-emerald-500/20 bg-emerald-500/[0.06] p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono uppercase tracking-[0.22em] text-emerald-300">Subscription</p>
                <h3 className="mt-2 text-2xl font-semibold text-zinc-50">Archimedes Launch Access</h3>
                <p className="mt-2 text-sm leading-6 text-zinc-300">
                  One monthly subscription. No free tier, no hidden steps.
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-400/25 bg-black/20 px-4 py-3 text-right">
                <div className="flex items-center justify-end gap-1 text-3xl font-semibold text-zinc-50">
                  <IndianRupee className="h-6 w-6" />
                  100
                </div>
                <p className="text-xs font-mono uppercase tracking-[0.18em] text-emerald-300">per month</p>
              </div>
            </div>

            <Link
              href="/checkout?intent=subscribe&source=analyze"
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-semibold text-black transition-colors hover:bg-emerald-400"
            >
              Continue to Razorpay
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="rounded-[1.6rem] border border-zinc-800 bg-zinc-950/70 p-5">
            <div className="mb-3 inline-flex rounded-full border border-zinc-700 px-2.5 py-1 text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400">
              Not Ready Yet
            </div>
            <p className="text-sm leading-7 text-zinc-300">
              If the price or timing does not work for you, tell us why and leave your email. We will use that feedback to shape the rollout.
            </p>
            <Link
              href="/checkout?intent=feedback&source=analyze"
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-700 px-5 py-3.5 text-sm font-medium text-zinc-100 transition-colors hover:border-zinc-500 hover:bg-zinc-900"
            >
              <MessageSquareText className="h-4 w-4" />
              Share Feedback
            </Link>
          </div>

          <div className="rounded-[1.6rem] border border-blue-500/20 bg-blue-500/[0.05] p-5">
            <div className="mb-3 inline-flex rounded-full border border-blue-500/30 px-2.5 py-1 text-[11px] font-mono uppercase tracking-[0.18em] text-blue-200">
              Bring Your Own Key
            </div>
            <p className="text-sm leading-7 text-zinc-300">
              Add your own OpenAI-compatible API key, verify it, and unlock Archimedes while that key remains valid and funded.
            </p>
            <Link
              href="/checkout?intent=byok&source=analyze"
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-500/30 px-5 py-3.5 text-sm font-medium text-blue-100 transition-colors hover:bg-blue-500/10"
            >
              <KeyRound className="h-4 w-4" />
              Add Your API Key
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
