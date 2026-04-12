# Archimedes

Archimedes is a Next.js research assistant that helps a user search academic papers, analyze them with an LLM, synthesize evidence into a structured answer, and export the result as a PDF.

The app also includes a launch-gated commercial flow:

- a paid subscription path,
- a "not ready to pay" feedback path,
- a bring-your-own-key unlock path for OpenAI-compatible providers,
- lead capture for launch interest,
- optional Google Sheets forwarding for collected leads.

## What The Product Does

Archimedes is built for literature review and research discovery workflows. A user can:

- enter research keywords,
- ask a research question,
- optionally upload a supporting file,
- search arXiv and OpenAlex,
- analyze papers with an LLM,
- aggregate findings across papers,
- review paper-level evidence,
- download the final analysis as a print-ready PDF.

## Main User Flows

### 1. Research Analysis

The analysis flow lives at `/analyze`.

The user:

1. enters keywords,
2. enters a research question,
3. optionally uploads a context file,
4. chooses paper sources,
5. sets the paper count,
6. starts analysis.

The backend:

1. reads the request,
2. searches arXiv and OpenAlex,
3. normalizes and deduplicates papers,
4. analyzes each paper with the configured LLM,
5. aggregates structured results,
6. synthesizes a direct answer,
7. streams progress back to the UI,
8. returns a final structured report.

### 2. Launch Checkout / Paywall

The app includes a gated launch-access flow via `/checkout`.

Users can choose between:

- `Pay Subscription`
- `Not Paying Yet`
- `Use Your Own Key`

The subscription path behaves like a realistic payment gateway UI:

- order summary,
- payment method selection,
- final pay step,
- interest capture instead of a real charge.

At the final payment step, the user provides an email address and is redirected to a success page. No real payment is processed yet.

### 3. BYOK Unlock

Users can provide an OpenAI-compatible:

- base URL,
- model ID,
- API key.

The app verifies the credentials and stores them locally in the browser. If valid, Archimedes unlocks for that user while the key remains usable and funded.

### 4. Feedback Capture

Users who do not want to pay can leave:

- their email,
- the reason they are holding off.

This feedback is stored locally and can also be forwarded to Google Sheets.

### 5. Demo Access

The marketing navbar includes a `Demo` path that unlocks the product for showcase purposes through:

- `/analyze?demo=1`

## Tech Stack

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- OpenRouter Chat Completions API
- arXiv Atom API
- OpenAlex Works API
- Vercel deployment target

## Architecture Overview

### Frontend

Primary frontend entry points:

- `app/page.tsx`
- `app/analyze/page.tsx`
- `app/checkout/page.tsx`
- `app/checkout/success/page.tsx`

Frontend responsibilities:

- landing page presentation,
- paywall and checkout UI,
- analysis form and progress UI,
- results rendering,
- PDF export,
- client-side BYOK state,
- demo-mode unlocking.

### Backend

Primary backend routes:

- `app/api/analyze/route.ts`
- `app/api/launch-interest/route.ts`
- `app/api/verify-llm-key/route.ts`

Backend responsibilities:

- paper retrieval,
- LLM analysis,
- SSE streaming,
- answer synthesis,
- launch-interest storage,
- Google Sheets forwarding,
- BYOK verification.

## Research Pipeline Details

### Sources

Archimedes currently searches:

- arXiv
- OpenAlex

### Analysis Strategy

Each paper is analyzed individually with a query-aware extraction prompt. The system then:

- scores relevance,
- extracts structured technical signals,
- aggregates repeated patterns,
- builds a synthesized answer from relevant evidence.

### Output

The result set includes:

- direct answer,
- grouped patterns,
- dominant representations,
- paper-level evidence,
- failed-analysis reporting,
- final PDF export.

## Payment And Access Model

The current launch model is:

- no free tier,
- `Rs 100 / month` launch access,
- no live payment backend yet,
- realistic checkout preview in the UI,
- final interest capture instead of charging.

The checkout flow is intentionally product-facing, but not transaction-settling yet.

## Lead Capture And Storage

Launch interest is stored in two ways:

1. local append-only JSONL backup:
   - `data/launch-interest.jsonl`
2. optional Google Sheets webhook forwarding

Submit types:

- `subscribe`
- `feedback`

## Environment Variables

### Required

```bash
OPENROUTER_API_KEY=your_openrouter_api_key_here
```

### Optional

```bash
OPENALEX_API_KEY=your_openalex_api_key_here
GOOGLE_SHEETS_PAYING_USERS_WEBHOOK_URL=https://script.google.com/macros/s/your-paying-users-webhook/exec
GOOGLE_SHEETS_FEEDBACK_WEBHOOK_URL=https://script.google.com/macros/s/your-feedback-webhook/exec
```

Notes:

- `OPENROUTER_API_KEY` is required unless the user supplies a BYOK config.
- `OPENALEX_API_KEY` is optional.
- Google Sheets webhooks are optional.
- lead capture is still stored locally even if Google Sheets is not configured.

## Local Development

Install dependencies:

```bash
npm install
```

Run the dev server:

```bash
npm run dev
```

Open:

- `/` for the marketing site
- `/analyze` for the research workflow
- `/checkout` for the launch-access flow

## Deployment

The app is designed to deploy cleanly to Vercel.

Typical deployment flow:

```bash
git push origin main
vercel --prod
```

To set an env var in Vercel production:

```bash
vercel env add OPENROUTER_API_KEY production
```

To update an existing one:

```bash
vercel env rm OPENROUTER_API_KEY production
vercel env add OPENROUTER_API_KEY production
```

## Key Files

- `app/page.tsx`: landing page composition
- `app/analyze/page.tsx`: analysis UI, SSE client, PDF export
- `app/api/analyze/route.ts`: paper retrieval, LLM pipeline, SSE output
- `app/checkout/page.tsx`: launch checkout and access flows
- `app/checkout/success/page.tsx`: post-interest success page
- `app/api/launch-interest/route.ts`: email + feedback capture
- `app/api/verify-llm-key/route.ts`: BYOK verification
- `components/paywall/analyze-gate.tsx`: analysis gate UI
- `lib/byok.ts`: client-side BYOK storage helpers
- `lib/google-sheets.ts`: Google Sheets webhook forwarding
- `.env.local.example`: environment variable example
- `docs/archimedes-analysis-documentation.md`: deeper feature documentation

## Known Limitations

- PDF and DOCX uploads are not deeply parsed server-side.
- arXiv XML parsing is regex-based.
- paper analysis is sequential, which increases runtime.
- launch checkout is visually complete but does not settle live payments.
- BYOK access is browser-local rather than account-based.

## Future Improvements

- real payment backend integration,
- server-side PDF and DOCX text extraction,
- caching and persistence for analysis runs,
- concurrency controls for paper analysis,
- downloadable JSON export,
- formal tests for parsing, streaming, and report assembly,
- stronger account/session management for paid users.

## Repository Notes

This README describes the current product direction across:

- research analysis,
- launch gating,
- BYOK unlock,
- lead capture,
- deployment setup.

For implementation detail beyond this overview, see:

- `docs/archimedes-analysis-documentation.md`
