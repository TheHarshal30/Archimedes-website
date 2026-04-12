"use client";

import { FormEvent, Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, IndianRupee, KeyRound, Mail, MessageSquareText, ShieldCheck } from "lucide-react";
import { BYOK_STORAGE_KEY, normalizeBaseUrl, StoredByokConfig } from "@/lib/byok";

type CheckoutIntent = "subscribe" | "feedback" | "byok";

function isIntent(value: string | null): value is CheckoutIntent {
  return value === "subscribe" || value === "feedback" || value === "byok";
}

function CheckoutPageInner() {
  const searchParams = useSearchParams();
  const requestedIntent = searchParams.get("intent");
  const initialIntent: CheckoutIntent = isIntent(requestedIntent) ? requestedIntent : "subscribe";
  const source = searchParams.get("source") ?? "unknown";

  const [intent, setIntent] = useState<CheckoutIntent>(initialIntent);
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [customApiKey, setCustomApiKey] = useState("");
  const [customBaseUrl, setCustomBaseUrl] = useState("https://openrouter.ai/api/v1");
  const [customModel, setCustomModel] = useState("openai/gpt-4o-mini");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      if (intent === "byok") {
        const response = await fetch("/api/verify-llm-key", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            apiKey: customApiKey,
            baseUrl: normalizeBaseUrl(customBaseUrl),
            model: customModel,
          }),
        });

        const data = (await response.json()) as { message?: string; error?: string };

        if (!response.ok) {
          throw new Error(data.error ?? "We could not verify your API key.");
        }

        const config: StoredByokConfig = {
          apiKey: customApiKey,
          baseUrl: normalizeBaseUrl(customBaseUrl),
          model: customModel.trim(),
          verifiedAt: new Date().toISOString(),
        };
        window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(config));
        setSuccessMessage(data.message ?? "Key verified. Archimedes is unlocked.");
        setCustomApiKey("");
        return;
      }

      const response = await fetch("/api/launch-interest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          intent,
          reason: intent === "feedback" ? reason : undefined,
          source,
        }),
      });

      const data = (await response.json()) as { message?: string; error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "We could not save your response.");
      }

      setSuccessMessage(data.message ?? "Thanks. We will be in touch soon.");
      if (intent === "feedback") setReason("");
      setEmail("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "We could not save your response.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(34,197,94,0.12),transparent_28%),linear-gradient(180deg,#050506_0%,#09090b_100%)] px-4 py-8 text-zinc-100 md:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 transition-colors hover:text-zinc-200">
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </Link>
          <div className="rounded-full border border-zinc-800 px-3 py-1 text-xs font-mono uppercase tracking-[0.18em] text-zinc-500">
            Razorpay Checkout Preview
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="overflow-hidden rounded-[2rem] border border-zinc-800 bg-zinc-950/80 shadow-[0_30px_80px_rgba(0,0,0,0.35)]">
            <div className="border-b border-zinc-800/80 px-6 py-6 md:px-8">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-mono uppercase tracking-[0.18em] text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Launch Checkout
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-zinc-50 md:text-4xl">
                {intent === "subscribe" ? "Thanks for considering Archimedes." : "Help us understand what is holding you back."}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-zinc-300 md:text-[15px]">
                {intent === "subscribe"
                  ? "We are not accepting live payments yet. Leave your email and we will reach out as soon as the ₹100/month rollout is ready."
                  : "If you are not ready to pay right now, tell us why and leave your email. That feedback helps us shape pricing and launch timing."}
              </p>
            </div>

            <div className="space-y-6 px-6 py-6 md:px-8 md:py-8">
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setIntent("subscribe");
                    setSuccessMessage(null);
                    setErrorMessage(null);
                  }}
                  className={`rounded-2xl border px-4 py-4 text-left transition-colors ${
                    intent === "subscribe"
                      ? "border-emerald-500/50 bg-emerald-500/10 text-zinc-50"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <IndianRupee className="h-4 w-4" />
                    Monthly subscription
                  </div>
                  <p className="mt-2 text-sm leading-6 text-inherit">Show me the launch payment path and add me to the rollout list.</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIntent("feedback");
                    setSuccessMessage(null);
                    setErrorMessage(null);
                  }}
                  className={`rounded-2xl border px-4 py-4 text-left transition-colors ${
                    intent === "feedback"
                      ? "border-amber-500/40 bg-amber-500/10 text-zinc-50"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <MessageSquareText className="h-4 w-4" />
                    Not paying today
                  </div>
                  <p className="mt-2 text-sm leading-6 text-inherit">Tell us why the current offer is not a fit, and we will follow up.</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIntent("byok");
                    setSuccessMessage(null);
                    setErrorMessage(null);
                  }}
                  className={`rounded-2xl border px-4 py-4 text-left transition-colors ${
                    intent === "byok"
                      ? "border-blue-500/40 bg-blue-500/10 text-zinc-50"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <KeyRound className="h-4 w-4" />
                    Add your own API key
                  </div>
                  <p className="mt-2 text-sm leading-6 text-inherit">Use an OpenAI-compatible provider and unlock the product while your key stays valid.</p>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4 rounded-[1.6rem] border border-zinc-800 bg-zinc-950/70 p-5">
                {intent === "subscribe" && (
                  <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4">
                    <p className="text-xs font-mono uppercase tracking-[0.18em] text-emerald-300">Razorpay message</p>
                    <p className="mt-2 text-sm leading-7 text-zinc-200">
                      Thanks for considering our solution. We will reach out to you soon when we roll out.
                    </p>
                  </div>
                )}

                {intent !== "byok" && (
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-zinc-200">Email address</span>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="you@example.com"
                        required
                        className="w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-10 py-3 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition-colors focus:border-emerald-500/60"
                      />
                    </div>
                  </label>
                )}

                {intent === "byok" && (
                  <>
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-zinc-200">OpenAI-compatible base URL</span>
                      <input
                        type="url"
                        value={customBaseUrl}
                        onChange={(event) => setCustomBaseUrl(event.target.value)}
                        placeholder="https://openrouter.ai/api/v1"
                        required
                        className="w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition-colors focus:border-blue-500/60"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-zinc-200">Model ID</span>
                      <input
                        type="text"
                        value={customModel}
                        onChange={(event) => setCustomModel(event.target.value)}
                        placeholder="openai/gpt-4o-mini"
                        required
                        className="w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition-colors focus:border-blue-500/60"
                      />
                    </label>

                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-zinc-200">API key</span>
                      <input
                        type="password"
                        value={customApiKey}
                        onChange={(event) => setCustomApiKey(event.target.value)}
                        placeholder="sk-..."
                        required
                        className="w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition-colors focus:border-blue-500/60"
                      />
                    </label>

                    <div className="rounded-2xl border border-blue-500/20 bg-blue-500/[0.06] p-4">
                      <p className="text-xs font-mono uppercase tracking-[0.18em] text-blue-200">Unlock rule</p>
                      <p className="mt-2 text-sm leading-7 text-zinc-200">
                        Once this key is verified, Archimedes unlocks for this browser and keeps working while the key stays valid and has quota remaining.
                      </p>
                    </div>
                  </>
                )}

                {intent === "feedback" && (
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-zinc-200">What is stopping you from paying?</span>
                    <textarea
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Price, timing, trust, missing features, budget approval..."
                      required
                      rows={5}
                      className="w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition-colors focus:border-amber-500/60"
                    />
                  </label>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                    intent === "subscribe"
                      ? "bg-emerald-500 text-black hover:bg-emerald-400"
                      : "bg-amber-400 text-black hover:bg-amber-300"
                  }`}
                >
                  {isSubmitting
                    ? "Submitting..."
                    : intent === "subscribe"
                      ? "Join rollout list"
                      : intent === "feedback"
                        ? "Send feedback"
                        : "Verify key and unlock"}
                  <ArrowRight className="h-4 w-4" />
                </button>

                {successMessage && (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm leading-6 text-emerald-200">
                    {successMessage}
                  </div>
                )}

                {errorMessage && (
                  <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-200">
                    {errorMessage}
                  </div>
                )}
              </form>
            </div>
          </section>

          <aside className="space-y-6">
            <section className="rounded-[2rem] border border-zinc-800 bg-[linear-gradient(135deg,rgba(34,197,94,0.1),rgba(9,9,11,0.96))] p-6">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-emerald-300">Plan Summary</p>
              <h2 className="mt-3 text-2xl font-semibold text-zinc-50">Archimedes Launch Access</h2>
              <div className="mt-5 flex items-end gap-2">
                <div className="flex items-center gap-1 text-5xl font-semibold text-zinc-50">
                  <IndianRupee className="h-8 w-8" />
                  100
                </div>
                <p className="pb-2 text-sm text-zinc-400">per month</p>
              </div>
              <ul className="mt-6 space-y-3 text-sm leading-6 text-zinc-300">
                <li>Full Archimedes workflow sits behind this gateway.</li>
                <li>No free tier is available at launch.</li>
                <li>We are collecting early access interest before enabling live charges.</li>
                <li>You can also unlock with your own OpenAI-compatible API key.</li>
              </ul>
            </section>

            <section className="rounded-[2rem] border border-zinc-800 bg-zinc-950/70 p-6">
              <p className="text-xs font-mono uppercase tracking-[0.2em] text-zinc-500">What happens next</p>
              <div className="mt-4 space-y-4 text-sm leading-7 text-zinc-300">
                <p>If you choose the subscription path, we save your email and contact you when the live Razorpay payment flow is ready.</p>
                <p>If you choose not to pay, we save your feedback and email so we can understand the hesitation and follow up thoughtfully.</p>
                <p>The analysis experience remains locked until the launch payment flow is rolled out.</p>
              </div>
              <Link
                href="/analyze"
                className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-zinc-100 transition-colors hover:text-emerald-300"
              >
                View locked analysis experience
                <ArrowRight className="h-4 w-4" />
              </Link>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(34,197,94,0.12),transparent_28%),linear-gradient(180deg,#050506_0%,#09090b_100%)] px-4 py-16 text-zinc-100 md:px-6">
          <div className="mx-auto max-w-3xl rounded-[2rem] border border-zinc-800 bg-zinc-950/80 p-8 text-center shadow-[0_30px_80px_rgba(0,0,0,0.35)]">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-zinc-500">Archimedes Checkout</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-50">Loading checkout options...</h1>
            <p className="mt-3 text-sm leading-7 text-zinc-400">
              Preparing subscription, feedback, and API-key unlock paths.
            </p>
          </div>
        </main>
      }
    >
      <CheckoutPageInner />
    </Suspense>
  );
}
