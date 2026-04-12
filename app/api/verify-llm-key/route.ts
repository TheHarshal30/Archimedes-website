import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { normalizeBaseUrl } from "@/lib/byok";

const payloadSchema = z.object({
  apiKey: z.string().min(1, "API key is required."),
  baseUrl: z.string().url("Enter a valid OpenAI-compatible base URL."),
  model: z.string().min(1, "Model is required."),
});

export async function POST(req: NextRequest) {
  try {
    const body = payloadSchema.parse(await req.json());
    const baseUrl = normalizeBaseUrl(body.baseUrl);

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${body.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: body.model,
        messages: [
          {
            role: "user",
            content: 'Reply with exactly: {"status":"ok"}',
          },
        ],
        temperature: 0,
        max_tokens: 20,
      }),
      signal: AbortSignal.timeout(25_000),
    });

    const rawBody = await response.text();

    if (!response.ok) {
      const normalized = rawBody.toLowerCase();

      if (response.status === 401 || response.status === 403) {
        return NextResponse.json(
          { error: "That API key was rejected. Please check the key and provider." },
          { status: 400 }
        );
      }

      if (
        response.status === 402 ||
        response.status === 429 ||
        normalized.includes("quota") ||
        normalized.includes("insufficient") ||
        normalized.includes("exhausted") ||
        normalized.includes("rate limit")
      ) {
        return NextResponse.json(
          { error: "The key is recognized, but it appears to have no quota remaining right now." },
          { status: 400 }
        );
      }

      return NextResponse.json(
        { error: `The provider rejected the request (${response.status}). Check the base URL, model, and key.` },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Key verified. Archimedes is unlocked while this key remains valid.",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? "Invalid verification request." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "We could not verify that API key right now. Please check the provider details and try again." },
      { status: 500 }
    );
  }
}
