# Archimedes Analysis Feature Documentation

## 1. Overview

Archimedes is a Next.js-based research assistant experience that helps a user:

- enter a set of research keywords,
- optionally upload their own research context,
- search relevant papers from arXiv and OpenAlex,
- analyze each paper with an LLM through OpenRouter,
- synthesize the results into a structured literature review,
- export the final report as a print-ready PDF.

The implementation is contained primarily in:

- `app/analyze/page.tsx` for the interactive client experience
- `app/api/analyze/route.ts` for paper retrieval, AI analysis, streaming progress, and report assembly
- `app/page.tsx` plus landing components for the public marketing site entry point

This feature does not depend on a separate Python backend. The full workflow runs inside the Next.js application.

## 2. Tech Stack

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- OpenRouter Chat Completions API
- arXiv Atom API
- OpenAlex Works API
- Server-Sent Events (SSE) for progress streaming

## 3. Primary User Flow

1. The user opens `/analyze`.
2. The user enters comma-separated keywords.
3. The user optionally uploads a file containing their research context.
4. The user selects one or both paper sources:
   - arXiv
   - OpenAlex
5. The user selects how many papers to analyze.
6. The client submits a `FormData` payload to `POST /api/analyze`.
7. The API route streams progress updates back to the browser as SSE messages.
8. The API:
   - reads research context,
   - searches paper sources,
   - deduplicates and combines papers,
   - analyzes papers sequentially with OpenRouter,
   - generates a literature survey,
   - builds a final structured report object.
9. The client renders:
   - summary insights,
   - grouped paper cards by relevance,
   - final suggestions,
   - a synthesized literature survey.
10. The user can filter results and export the visible report to PDF.

## 4. Frontend Architecture

### Analyze Page

`app/analyze/page.tsx` is a client component that manages the full UI state machine.

Main app states:

- `form`
- `progress`
- `results`

Core frontend responsibilities:

- collect user inputs,
- validate selected sources and keyword presence,
- upload an optional context file,
- open a streaming `fetch()` request,
- parse SSE messages incrementally from the response body,
- append progress logs live,
- surface API or quota failures,
- render final results,
- generate a printable HTML report for PDF export.

### Important Local Types

The page defines strong frontend types for:

- `Paper`
- `LiteratureSurvey`
- `FinalSuggestions`
- `AnalysisResults`

These mirror the server response shape and keep the rendering predictable.

### UI Features

The analysis screen includes:

- keyword input
- source toggles for arXiv and OpenAlex
- optional file upload for `.pdf`, `.docx`, `.txt`, `.md`
- max paper slider from 5 to 50
- progress log console
- searchable/filterable result set
- expandable paper cards
- literature survey panel
- final suggestions panel
- PDF export button

### File Handling Behavior

The UI accepts:

- `.txt`
- `.md`
- `.pdf`
- `.docx`

Important implementation detail:

- Text and Markdown files contribute actual extracted context.
- PDF and DOCX uploads are accepted by the UI, but the backend currently falls back to a placeholder note instead of true content extraction.
- As a result, TXT and MD produce the strongest relevance matching today.

### PDF Export

The results page includes an `exportPDF()` function that:

- builds a print-friendly HTML document,
- includes summary insights, literature survey, final suggestions, paper analyses, and references,
- injects the HTML into a hidden iframe,
- calls `print()` on that iframe,
- relies on the browser print dialog for final PDF generation.

The PDF output is styled in a two-column academic-report layout with an IEEE-inspired structure.

## 5. Backend Architecture

### Route Entry Point

`app/api/analyze/route.ts` exports:

- `dynamic = "force-dynamic"`
- `POST(req: NextRequest)`

The route is intentionally dynamic because it performs live network requests and streams results.

### High-Level Backend Pipeline

The route performs five major steps:

1. Load research context
2. Search external paper sources
3. Analyze each paper with the LLM
4. Generate a cross-paper literature survey
5. Build and stream the final report

### Streaming Strategy

The route creates a `ReadableStream` and sends SSE events in the format:

```text
data: {"type":"progress","message":"..."}
```

Event types used:

- `progress`
- `error`
- `complete`

This gives the UI live status updates without waiting for the full workflow to finish.

## 6. External Source Integration

### arXiv Search

The `searchArxiv()` function:

- converts keywords into an `all:"keyword"` AND query,
- calls `https://export.arxiv.org/api/query`,
- sorts by relevance descending,
- retries up to 3 times,
- uses a 45 second timeout,
- parses the Atom XML manually with regex-based extraction.

Parsed fields include:

- paper id
- title
- abstract
- authors
- categories
- published date

The source is normalized to:

- `source: "arxiv"`
- `source_label: "arXiv"`

### OpenAlex Search

The `searchOpenAlex()` function:

- searches joined keywords as a free-text query,
- limits results to papers from the last 2 years,
- requires `cited_by_count > 0`,
- sorts by citation count descending,
- limits per-page results to a maximum of 10,
- optionally uses `OPENALEX_API_KEY` if provided.

Returned OpenAlex works are normalized into the same internal `ResearchPaper` shape.

Extra OpenAlex-specific enrichment includes:

- citation count
- source label from the primary location
- reconstructed abstract from `abstract_inverted_index`

### Multi-Source Balancing

When both sources are selected:

- `allocateSourceTargets()` splits the requested paper count roughly in half,
- the code slightly over-fetches from each source,
- `combinePapersWithTargets()` fills the result set while respecting the total maximum,
- leftovers from either source are used to backfill the final list.

### Deduplication

`dedupePapers()` removes duplicates using:

- lowercase trimmed title
- publication date

This helps merge overlapping results across arXiv and OpenAlex without requiring exact shared IDs.

## 7. AI Analysis Layer

### OpenRouter Configuration

The route sends prompts to:

- `https://openrouter.ai/api/v1/chat/completions`

Current model list:

- `openrouter/hunter-alpha`

The LLM client:

- retries transient failures,
- handles 429, 502, and 503 responses,
- supports model fallback if more models are later added to `MODELS`,
- strips `<think>` and `<reasoning>` tags from provider output,
- uses a low temperature for structured responses.

### Per-Paper Analysis

`analyzePaper()` builds a structured prompt using:

- user research context,
- search keywords,
- normalized paper metadata,
- truncated abstract content.

The model is instructed to return valid JSON containing:

- relevance score
- relevance explanation
- paper summary
- research problem
- core contribution
- technical approach
- experimental setup
- key findings
- concepts
- methodologies
- data sources
- strengths
- limitations
- relation to prior work
- applicability to the user’s research
- potential gaps
- recommendations

The result is normalized into `AnalysisResult`.

### Failure Handling

If analysis fails for a paper, the system:

- logs the failure on the server,
- returns a fallback `AnalysisResult`,
- preserves the paper metadata,
- sets `relevance_score` to `0`,
- includes a human-readable `error` message.

This design allows the overall run to complete even when some papers fail.

### Error Normalization

`normalizeAnalysisError()` converts raw provider failures into clearer categories such as:

- invalid response format
- malformed JSON
- rate limit reached
- insufficient balance or exhausted quota
- timeout
- general OpenRouter failure

These messages are later shown in the UI and used to detect quota exhaustion.

## 8. Literature Survey Generation

After individual paper analysis, `generateLiteratureSurvey()`:

- takes up to 12 successful analyses,
- builds a compact corpus summary from their structured fields,
- prompts the LLM to synthesize the corpus in formal academic style,
- expects a JSON response.

Generated sections:

- `overview`
- `thematic_synthesis`
- `methodological_landscape`
- `comparative_analysis`
- `research_gaps`
- `future_directions`
- `literature_survey`

If this step fails, the application continues gracefully with `null` for the literature survey.

## 9. Final Report Assembly

The `buildReport()` function organizes the complete run into a frontend-ready object.

It groups papers into:

- high relevance: score `>= 70`
- medium relevance: score `40-69`
- low relevance: score `< 40`
- failed analyses: papers with `error`

It also computes:

- summary insights
- top recommendations
- research gaps to explore
- methodologies to adopt
- papers to read first
- source distribution between arXiv and OpenAlex

This final object is streamed to the client as the `complete` event payload.

## 10. API Contract

### Request

`POST /api/analyze`

Expected `FormData` fields:

- `keywords`: comma-separated string
- `max_papers`: stringified integer
- `sources`: repeated values of `arxiv` and/or `openalex`
- `research_file`: optional uploaded file

### Streamed Response Events

#### Progress Event

```json
{
  "type": "progress",
  "message": "Searching arXiv for: diffusion, talking face…",
  "step": 2,
  "total": 5
}
```

#### Error Event

```json
{
  "type": "error",
  "message": "Please provide at least one keyword."
}
```

#### Complete Event

```json
{
  "type": "complete",
  "results": {
    "search_keywords": ["..."],
    "current_research_file": "...",
    "total_papers": 10,
    "successful_analyses": 8,
    "analysis_date": "...",
    "high_relevance_papers": [],
    "medium_relevance_papers": [],
    "low_relevance_papers": [],
    "failed_analyses": [],
    "summary_insights": [],
    "final_suggestions": {},
    "literature_survey": {}
  }
}
```

## 11. Data Models

### `ResearchPaper`

Normalized paper record used before LLM analysis.

Fields:

- `id`
- `title`
- `abstract`
- `authors`
- `categories`
- `published`
- `source`
- `citation_count?`
- `source_label?`

### `AnalysisResult`

Structured AI-enriched analysis for one paper.

Includes raw metadata plus:

- relevance score and level
- prose summaries
- methods and findings
- strengths and limitations
- applicability and recommendations
- optional `error`

### `LiteratureSurvey`

Corpus-level academic synthesis generated after paper analysis.

### Final Report Shape

The final report returned to the frontend contains:

- metadata about the run
- grouped paper arrays
- summary insights
- synthesized suggestions
- optional literature survey

## 12. Environment Variables

Currently used by the implementation:

- `OPENROUTER_API_KEY`
- `OPENALEX_API_KEY` optional
- `GOOGLE_SHEETS_PAYING_USERS_WEBHOOK_URL` optional
- `GOOGLE_SHEETS_FEEDBACK_WEBHOOK_URL` optional

Documented example file:

- `.env.local.example`

Minimum local setup:

```bash
OPENROUTER_API_KEY=your_openrouter_api_key_here
OPENALEX_API_KEY=your_openalex_api_key_here
GOOGLE_SHEETS_PAYING_USERS_WEBHOOK_URL=https://script.google.com/macros/s/your-paying-users-webhook/exec
GOOGLE_SHEETS_FEEDBACK_WEBHOOK_URL=https://script.google.com/macros/s/your-feedback-webhook/exec
```

Notes:

- `OPENROUTER_API_KEY` is required.
- `OPENALEX_API_KEY` is optional because OpenAlex can still be queried without it, subject to service behavior and limits.
- The Google Sheets webhook URLs are optional. If set, `subscribe` submissions are posted to the paying-users sheet webhook and `feedback` submissions are posted to the feedback sheet webhook.
- The app still appends every submission to `data/launch-interest.jsonl` as a local backup.

## 13. Setup and Local Development

Install dependencies:

```bash
npm install
```

Run the app:

```bash
npm run dev
```

Open:

- `/` for the landing page
- `/analyze` for the research assistant workflow

## 14. Known Implementation Characteristics

### Strengths

- no separate backend service is required
- live progress updates improve perceived responsiveness
- source normalization keeps downstream analysis simple
- failures are isolated per paper instead of killing the whole run
- report output is rich enough for research review and export

### Current Limitations

- PDF and DOCX uploads are not deeply parsed server-side
- arXiv XML parsing is regex-based rather than using a formal XML parser
- paper analysis is sequential, which increases total runtime for larger batches
- only one OpenRouter model is currently enabled in `MODELS`
- OpenAlex fetches are capped more tightly than the UI max paper slider
- the frontend expects SSE-like lines over `fetch()`, not an `EventSource`

### Operational Considerations

- large runs can take time because each paper is analyzed individually
- provider quota exhaustion can partially fail a run
- malformed model JSON is handled, but still reduces successful analysis count
- literature survey generation depends on enough successful paper analyses

## 15. Suggested Future Improvements

1. Add real PDF and DOCX text extraction on the server.
2. Replace regex XML parsing with a safer parser.
3. Add concurrency controls for paper analysis instead of fully sequential execution.
4. Expand the model fallback list and make it configurable.
5. Persist analyses for repeatability and caching.
6. Add tests for:
   - SSE event generation
   - arXiv parsing
   - OpenAlex normalization
   - error normalization
   - report assembly
7. Add a downloadable JSON export alongside PDF export.
8. Improve reference formatting with stable source URLs and citation metadata.

## 16. File Map

Key files in this work:

- `app/page.tsx`: landing page composition
- `app/analyze/page.tsx`: analysis workflow UI, streaming client, PDF export
- `app/api/analyze/route.ts`: source retrieval, AI analysis, literature survey generation, SSE output
- `.env.local.example`: environment variable example
- `package.json`: scripts and dependencies

## 17. Summary

This implementation turns Archimedes into a full-stack AI-assisted literature analysis workflow inside a single Next.js application. The frontend focuses on an approachable researcher-facing experience, while the backend handles source retrieval, normalization, LLM-based reasoning, progressive streaming, and final report synthesis. The result is a practical research workflow that can search, rank, explain, summarize, and export related academic work from a simple keyword-driven interface.
