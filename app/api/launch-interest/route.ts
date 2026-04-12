import { mkdir, appendFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { sendLaunchInterestToGoogleSheets } from "@/lib/google-sheets";

const payloadSchema = z.object({
  email: z.string().email(),
  intent: z.enum(["subscribe", "feedback"]),
  reason: z.string().trim().optional(),
  source: z.string().trim().optional(),
});

export async function POST(request: Request) {
  try {
    const body = payloadSchema.parse(await request.json());

    if (body.intent === "feedback" && !body.reason) {
      return NextResponse.json(
        { error: "Please tell us why you are not ready to pay yet." },
        { status: 400 }
      );
    }

    const dataDir = path.join(process.cwd(), "data");
    const filePath = path.join(dataDir, "launch-interest.jsonl");
    const record = {
      email: body.email,
      intent: body.intent,
      reason: body.reason ?? null,
      source: body.source ?? "unknown",
      createdAt: new Date().toISOString(),
    };

    await mkdir(dataDir, { recursive: true });
    await appendFile(
      filePath,
      `${JSON.stringify(record)}\n`,
      "utf8"
    );
    await sendLaunchInterestToGoogleSheets(record);

    return NextResponse.json({
      success: true,
      message:
        body.intent === "subscribe"
          ? "Thanks for considering our solution. We will reach out to you as soon as rollout opens."
          : "Thanks for the honest feedback. We will review it and follow up using your email.",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? "Invalid request payload." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? `We could not save your response right now. ${error.message}`
            : "We could not save your response right now. Please try again.",
      },
      { status: 500 }
    );
  }
}
