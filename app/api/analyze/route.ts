/**
 * Archimedes — Next.js API Route
 * Handles arXiv search + OpenRouter analysis + SSE streaming.
 * No separate Python server required.
 *
 * Environment variables required (in .env.local):
 *   OPENROUTER_API_KEY=your_key_here
 */

import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ArxivPaper {
    id: string;
    title: string;
    abstract: string;
    authors: string[];
    categories: string[];
    published: string;
}

interface AnalysisResult {
    paper_id: string;
    title: string;
    authors: string[];
    abstract: string;
    published: string;
    relevance_score: number;
    relevance_explanation: string;
    paper_summary: string;
    key_concepts: string[];
    methodologies: string[];
    data_sources: string[];
    potential_gaps: string[];
    recommendations: string[];
    relevance_level: "high" | "medium" | "low";
    error?: string;
}

// ─── arXiv Search ─────────────────────────────────────────────────────────────

async function searchArxiv(
    keywords: string[],
    maxResults: number
): Promise<ArxivPaper[]> {
    // Match Python logic: all:"keyword" AND all:"keyword2"
    const query = keywords.map((k) => `all:"${k}"`).join(" AND ");
    const params = new URLSearchParams({
        search_query: query,
        start: "0",
        max_results: String(maxResults),
        sortBy: "relevance",
        sortOrder: "descending",
    });

    const url = `https://export.arxiv.org/api/query?${params.toString()}`;
    const res = await fetch(url, {
        headers: { "User-Agent": "Archimedes-Research-Assistant/1.0" },
        signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) throw new Error(`arXiv API error: ${res.status} ${res.statusText}`);
    const xml = await res.text();
    return parseArxivAtom(xml);
}

function parseArxivAtom(xml: string): ArxivPaper[] {
    const papers: ArxivPaper[] = [];
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];

    for (const entry of entries) {
        const rawId =
            entry.match(/<id>\s*https?:\/\/arxiv\.org\/abs\/([^\s<]+)\s*<\/id>/)?.[1] ?? "";
        const id = rawId.replace(/v\d+$/, "").trim();
        if (!id) continue;

        const title = clean(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "");
        const abstract = clean(entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? "");
        const authorMatches = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)];
        const authors = authorMatches.map((m) => m[1].trim()).filter(Boolean);
        const categoryMatches = [...entry.matchAll(/term="([^"]+)"/g)];
        const categories = categoryMatches.map((m) => m[1]);
        const published = entry.match(/<published>(.*?)<\/published>/)?.[1]?.slice(0, 10) ?? "";

        papers.push({ id, title, abstract, authors, categories, published });
    }

    return papers;
}

function clean(text: string): string {
    return text.replace(/\s+/g, " ").replace(/<[^>]+>/g, "").trim();
}

function toStringArray(val: unknown): string[] {
    if (!Array.isArray(val)) return [];
    return val.filter((x) => typeof x === "string");
}

// ─── OpenRouter / LLM ─────────────────────────────────────────────────────────

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

// Ordered list of free models — we fall through on 429 / 404.
const MODELS = [
    "google/gemma-3-12b-it:free",
    "meta-llama/llama-3.3-70b-instruct:free",
    "mistralai/mistral-small-3.1-24b-instruct:free",
    "google/gemma-3-27b-it:free",
    "nousresearch/hermes-3-llama-3.1-405b:free",
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Call OpenRouter with automatic model fallback on 429/404. */
async function callLLM(prompt: string, apiKey: string): Promise<string> {
    let lastErr: Error = new Error("No models available");

    for (const model of MODELS) {
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                const res = await fetch(OPENROUTER_URL, {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${apiKey}`,
                        "Content-Type": "application/json",
                        "HTTP-Referer": "https://archimedes-ai.app",
                        "X-Title": "Archimedes AI Research Assistant",
                    },
                    body: JSON.stringify({
                        model,
                        messages: [{ role: "user", content: prompt }],
                        temperature: 0.2,
                        max_tokens: 1200,
                    }),
                    signal: AbortSignal.timeout(60_000),
                });

                if (res.status === 429 || res.status === 502 || res.status === 503) {
                    // Rate-limited — wait and try next model
                    await sleep(res.status === 429 ? 3000 * (attempt + 1) : 1000);
                    break;
                }

                if (!res.ok) {
                    const body = await res.text().catch(() => "");
                    if (res.status === 404 || res.status === 400) break; // model unavailable
                    throw new Error(`OpenRouter ${res.status}: ${body.slice(0, 150)}`);
                }

                const data = await res.json();
                const content: string = data.choices?.[0]?.message?.content ?? "";
                // Strip chain-of-thought tags (DeepSeek / some Llama variants)
                return content
                    .replace(/<think>[\s\S]*?<\/think>/g, "")
                    .replace(/<reasoning>[\s\S]*?<\/reasoning>/g, "")
                    .trim();
            } catch (err) {
                lastErr = err instanceof Error ? err : new Error(String(err));
                if (attempt === 0) await sleep(1000);
            }
        }
    }

    throw lastErr;
}

// ─── Per-paper Analysis ───────────────────────────────────────────────────────

async function analyzePaper(
    paper: ArxivPaper,
    researchContext: string,
    keywords: string[],
    apiKey: string
): Promise<AnalysisResult> {
    const prompt = `You are a research assistant analyzing arXiv papers for relevance to ongoing research.

CURRENT RESEARCH CONTEXT:
${researchContext.slice(0, 4000)}

SEARCH KEYWORDS:
${keywords.join(", ")}

PAPER TO ANALYZE:
Title: ${paper.title}
Authors: ${paper.authors.slice(0, 5).join(", ")}${paper.authors.length > 5 ? " et al." : ""}
Published: ${paper.published}
Categories: ${paper.categories.slice(0, 4).join(", ")}
ArXiv ID: ${paper.id}

Abstract:
${paper.abstract.slice(0, 2000)}

Please analyze this paper and respond ONLY with valid JSON (no markdown, no explanation):
{
  "relevance_score": <integer 0-100>,
  "relevance_explanation": "<2-3 sentences explaining specifically why this paper is or isn't relevant to the research context and keywords>",
  "paper_summary": "<2-3 sentences summarising this paper's core contribution and approach in plain language>",
  "key_concepts": ["concept1", "concept2", "concept3"],
  "methodologies": ["method1", "method2"],
  "data_sources": ["dataset or resource mentioned"],
  "potential_gaps": ["gap in current research this paper could fill"],
  "recommendations": ["specific actionable way to use insights from this paper in your work"]
}

Scoring: 90-100=directly addresses research, 70-89=highly relevant, 40-69=moderately relevant, 10-39=tangential, 0-9=not relevant.`;

    try {
        const raw = await callLLM(prompt, apiKey);

        // Extract JSON — handle models that wrap it in markdown code fences
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error("No JSON object in model response");

        const parsed = JSON.parse(jsonMatch[0]);
        const score = Math.max(0, Math.min(100, Math.round(Number(parsed.relevance_score) || 0)));

        return {
            paper_id: paper.id,
            title: paper.title,
            authors: paper.authors,
            abstract: paper.abstract,
            published: paper.published,
            relevance_score: score,
            relevance_explanation: typeof parsed.relevance_explanation === "string" ? parsed.relevance_explanation : "",
            paper_summary: typeof parsed.paper_summary === "string" ? parsed.paper_summary : "",
            key_concepts: toStringArray(parsed.key_concepts),
            methodologies: toStringArray(parsed.methodologies),
            data_sources: toStringArray(parsed.data_sources),
            potential_gaps: toStringArray(parsed.potential_gaps),
            recommendations: toStringArray(parsed.recommendations),
            relevance_level: score >= 70 ? "high" : score >= 40 ? "medium" : "low",
        };
    } catch (err) {
        return {
            paper_id: paper.id,
            title: paper.title,
            authors: paper.authors,
            abstract: paper.abstract,
            published: paper.published,
            relevance_score: 0,
            relevance_explanation: "",
            paper_summary: "",
            key_concepts: [],
            methodologies: [],
            data_sources: [],
            potential_gaps: [],
            recommendations: [],
            relevance_level: "low",
            error: err instanceof Error ? err.message : "Unknown error",
        };
    }
}

// ─── File Parsing ─────────────────────────────────────────────────────────────

async function extractFileContext(file: File): Promise<string> {
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext === "txt" || ext === "md") {
        const text = await file.text();
        return text.slice(0, 5000).trim();
    }
    return `Research context from "${file.name}" (${ext?.toUpperCase()} — plain text extraction not available in browser mode). Analysis will use keyword-based relevance scoring.`;
}

// ─── Report Builder ───────────────────────────────────────────────────────────

function buildReport(keywords: string[], results: AnalysisResult[], fileName: string) {
    const high = results.filter((r) => !r.error && r.relevance_score >= 70);
    const medium = results.filter((r) => !r.error && r.relevance_score >= 40 && r.relevance_score < 70);
    const low = results.filter((r) => !r.error && r.relevance_score < 40);
    const failed = results.filter((r) => !!r.error);

    const allConcepts = [...high, ...medium].flatMap((r) => r.key_concepts);
    const conceptCounts: Record<string, number> = {};
    for (const c of allConcepts) conceptCounts[c] = (conceptCounts[c] ?? 0) + 1;
    const topConcepts = Object.entries(conceptCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([c]) => c);

    const topPaperRecs = high.slice(0, 5).flatMap((r) => r.recommendations).filter(Boolean);
    const topGaps = high.concat(medium.slice(0, 3)).flatMap((r) => r.potential_gaps).filter(Boolean);
    const topMethodologies = [...new Set([...high, ...medium].flatMap((r) => r.methodologies))].slice(0, 6);

    const finalSuggestions = {
        top_recommendations: [...new Set(topPaperRecs)].slice(0, 6),
        research_gaps_to_explore: [...new Set(topGaps)].slice(0, 5),
        methodologies_to_adopt: topMethodologies,
        papers_to_read_first: high
            .sort((a, b) => b.relevance_score - a.relevance_score)
            .slice(0, 5)
            .map((p) => ({ id: p.paper_id, title: p.title, score: p.relevance_score })),
    };

    const insights: string[] = [
        `${((high.length / Math.max(results.length, 1)) * 100).toFixed(1)}% of papers are highly relevant to your research`,
        `Searched for keywords: ${keywords.join(", ")}`,
        topConcepts.length > 0 ? `Most common concepts: ${topConcepts.join(", ")}` : null,
        high.length > 0 ? `Generated ${high.flatMap((r) => r.recommendations).length} specific integration recommendations` : null,
        failed.length > 0 ? `${failed.length} papers could not be analyzed due to API errors` : null,
    ].filter(Boolean) as string[];

    return {
        search_keywords: keywords,
        current_research_file: fileName,
        total_papers: results.length,
        successful_analyses: results.length - failed.length,
        analysis_date: new Date().toISOString(),
        high_relevance_papers: high,
        medium_relevance_papers: medium,
        low_relevance_papers: low,
        failed_analyses: failed,
        summary_insights: insights,
        final_suggestions: finalSuggestions,
    };
}

// ─── Route Handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
    const encoder = new TextEncoder();

    function makeStream(fn: (send: (d: object) => void) => Promise<void>): Response {
        const stream = new ReadableStream({
            async start(controller) {
                const send = (data: object) => {
                    try {
                        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
                    } catch { /* stream already closed */ }
                };
                try {
                    await fn(send);
                } finally {
                    controller.close();
                }
            },
        });
        return new Response(stream, {
            headers: {
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-cache, no-transform",
                Connection: "keep-alive",
                "X-Accel-Buffering": "no",
            },
        });
    }

    return makeStream(async (send) => {
        const apiKey = process.env.OPENROUTER_API_KEY ?? "";
        if (!apiKey) {
            send({ type: "error", message: "OPENROUTER_API_KEY is not set. Add it to .env.local and restart the server." });
            return;
        }

        let formData: FormData;
        try {
            formData = await req.formData();
        } catch {
            send({ type: "error", message: "Invalid form data in request" });
            return;
        }

        const rawKeywords = (formData.get("keywords") as string) ?? "";
        const maxPapers = Math.min(50, Math.max(1, parseInt((formData.get("max_papers") as string) ?? "20")));
        const researchFile = formData.get("research_file") as File | null;

        const keywords = rawKeywords.split(",").map((k) => k.trim()).filter(Boolean);

        if (!keywords.length) {
            send({ type: "error", message: "Please provide at least one keyword." });
            return;
        }

        // Step 1: Load research context
        send({ type: "progress", message: "Loading research context…", step: 1, total: 5 });
        let researchContext = "No specific research context provided. Analyze papers for general research interest and technical contribution.";
        if (researchFile && researchFile.size > 0) {
            try {
                researchContext = await extractFileContext(researchFile);
                send({ type: "progress", message: `Loaded context from "${researchFile.name}"`, step: 1, total: 5 });
            } catch {
                send({ type: "progress", message: "Could not read file — proceeding without context.", step: 1, total: 5 });
            }
        }

        // Step 2: Search arXiv
        send({ type: "progress", message: `Searching arXiv for: ${keywords.join(", ")}…`, step: 2, total: 5 });
        let papers: ArxivPaper[];
        try {
            papers = await searchArxiv(keywords, maxPapers);
        } catch (err) {
            send({ type: "error", message: `arXiv search failed: ${err instanceof Error ? err.message : String(err)}` });
            return;
        }

        if (!papers.length) {
            send({ type: "error", message: `No papers found for "${keywords.join(", ")}". Try different or broader keywords.` });
            return;
        }

        send({ type: "progress", message: `Found ${papers.length} papers. Starting AI analysis…`, step: 3, total: 5 });

        // Step 3: Sequential analysis with delay to respect rate limits
        const results: AnalysisResult[] = [];
        for (let i = 0; i < papers.length; i++) {
            const paper = papers[i];
            send({ type: "progress", message: `Analyzing [${i + 1}/${papers.length}]: ${paper.title.slice(0, 60)}…`, step: 3, total: 5 });
            const result = await analyzePaper(paper, researchContext, keywords, apiKey);
            results.push(result);
            // Small delay between calls to avoid hitting rate limits
            if (i < papers.length - 1) await sleep(500);
        }

        // Step 4: Build report
        send({ type: "progress", message: "Generating analysis report…", step: 4, total: 5 });
        const report = buildReport(keywords, results, researchFile?.name ?? "");

        send({ type: "progress", message: "Analysis complete!", step: 5, total: 5 });
        send({ type: "complete", results: report });
    });
}
