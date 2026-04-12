interface LaunchInterestRecord {
  email: string;
  intent: "subscribe" | "feedback";
  reason: string | null;
  source: string;
  createdAt: string;
}

function getWebhookUrl(intent: LaunchInterestRecord["intent"]) {
  if (intent === "subscribe") {
    return process.env.GOOGLE_SHEETS_PAYING_USERS_WEBHOOK_URL?.trim() ?? "";
  }

  return process.env.GOOGLE_SHEETS_FEEDBACK_WEBHOOK_URL?.trim() ?? "";
}

export async function sendLaunchInterestToGoogleSheets(record: LaunchInterestRecord) {
  const webhookUrl = getWebhookUrl(record.intent);
  if (!webhookUrl) return;

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(record),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Google Sheets webhook failed (${response.status})${body ? `: ${body.slice(0, 160)}` : ""}`
    );
  }
}
